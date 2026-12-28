'use strict';
// UYAP hesabı ayrımı (içerik betiği): başka e-imzayla girilince o hesabın dosyaları öncekinin üzerine yazılmasın diye sekme,
// UYAP üst çubuğundaki adla girişin hesabını depo aracısına bildirir (UHDStorage.hesapDegistir). Aracı hesaba bağlı verileri
// hesabın yuvasına ayırır (storage.js). Hesap bu girişte doğrulanana dek tarama, sürdürme, indirme ve bekleyen dosya açma
// beklemelidir (hazir). Bağımlılıklar parametreyle gelir; content.js bağlar.
//
// Giriş anı sekmenin yüklendiği an değil, girişin kendisidir: girişi ilk gören sekme adı ve anı eklentinin oturum deposuna
// (kayit; normal ve gizli pencere için ayrı) yazar; aynı pencere profilindeki öteki sekmeler ve sayfa geçişleri aynı anı
// kullanır, çıkışta ya da giriş sayfasında kayıt silinir. Böylece iki pencerede (ör. gizli pencere) iki hesap açıkken yalnız daha yeni giriş hesabı alır, sayfa geçişi
// hesabı geri almaz. Kayıttaki ad sekmenin üst çubuğundakinden farklıysa sekme eski görünümü gösteriyordur (başka sekmede
// başka hesapla girilmiş): sayfa yenilenene ya da kullanıcı "Bu hesaba geç" diyene dek hesap bildirilmez.
(() => {
  if (globalThis.UHDHesap) return;
  const ILETI = {
    bekle: 'UYAP hesabınız doğrulanıyor. Birkaç saniye sonra yeniden deneyin.',
    degisti: 'Başka bir UYAP hesabıyla giriş yaptınız. Bu hesabın dosyaları gösteriliyor; önceki hesabın kayıtları ayrı saklanıyor.',
    yeni: 'Bu UYAP hesabıyla ilk kez giriş yaptınız. Önceki hesabın kayıtları ayrı saklanıyor; bu hesabın dosyaları ilk taramayla gelecek.',
    indirme: 'Başka bir UYAP hesabıyla giriş yaptınız, ancak önceki hesabın evrak indirmesi sürüyor. İndirme bitince ya da durdurulunca bu hesaba geçilecek; o zamana dek güncelleme başlamaz, bekleyen dosya açılmaz.',
    bayat: 'Legaluga başka bir pencerede daha yeni girilen UYAP hesabının dosyalarını gösteriyor. Bu sekmede güncelleme ve parçalı indirme başlamaz, bekleyen dosya açılmaz; bu hesabın dosyalarına dönmek için “Bu hesaba geç”e basın.',
    eski: 'Bu sekme, başka bir sekmede girilen UYAP hesabına göre güncel görünmüyor. Sayfayı yenileyin; bu sekmedeki hesap doğruysa “Bu hesaba geç”e basın.',
    adsiz: 'UYAP üst çubuğundaki adınız okunamadı ve bu bilgisayarda birden çok UYAP hesabının kaydı var. Kayıtlar karışmasın diye siz onaylayana dek güncelleme ve parçalı indirme başlamaz, bekleyen dosya açılmaz. Panelde kendi dosyalarınız görünüyorsa “Bu hesapla devam et”e basın.',
    gecis: 'Yerel kayıtların güncellenmesi tamamlanmadığı için hesaba geçilemedi; kısa süre sonra yeniden denenecek.'
  };
  // Ad bu kadar ardışık turda aynı okunursa hesap doğrulanır (UYAP üst çubuğu geç ve parça parça çizilir).
  const KARARLI_TUR = 2;
  // Ad bu kadar turda okunamazsa (üst çubuk değişmiş olabilir) etkin hesapla devam edilir. Depoda birden çok hesabın kaydı
  // varsa (ortak bilgisayar) giren başkası olabilir: kullanıcı onaylamadan sürülmez. Ad sonraki turlarda da aranır: yalnız geç
  // çizildiyse hesap o zaman doğrulanır.
  const ADSIZ_TUR = 15;
  // Geçici retler ('indirme', 'gecis') bu süre sonra yeniden denenir; 'bayat', 'eski' ve 'adsiz' kullanıcının kararını bekler.
  const YENIDEN_MS = 60000;
  const GECICI = new Set(['indirme', 'gecis']), ELLE = new Set(['bayat', 'eski', 'adsiz']);

  // Üst çubuktaki adın turlar arasında izlenmesi. oku: { ad, kararli } ya da ad okunamadıysa null.
  function adIzleyici(adOku) {
    let sonAd = '', ayni = 0, bos = 0;
    return {
      sifirla() { sonAd = ''; ayni = 0; bos = 0; },
      suresiDoldu: () => bos >= ADSIZ_TUR,
      oku() {
        const ad = String(adOku() || '');
        if (!ad) { bos++; return null; }
        ayni = ad === sonAd ? ayni + 1 : 1;
        sonAd = ad;
        return { ad, kararli: ayni >= KARARLI_TUR };
      }
    };
  }

  // Girişin pencere profilinde ortak kaydına (izle'nin kayit bağımlılığı) erişim.
  function ortakKayit(kayit) {
    let silindi = false;   // çıkışta kayıt bir kez silinir; oturum kapalıyken her turda yeniden istenmez
    return {
      // undefined: kayıt okunamadı (ör. SW yanıt vermedi). “Yok” sayılıp yazılırsa öteki sekmenin daha yeni girişi ezilebilir.
      async oku() {
        if (!kayit) return null;
        try { const k = await kayit.oku(); return k && typeof k.ad === 'string' && Number.isSafeInteger(k.at) ? k : null; } catch { return undefined; }
      },
      async yaz(deger) { silindi = false; try { await kayit?.yaz(deger); } catch { /* yazılamazsa giriş anı sekmenin gözlemidir */ } },
      // Çıkışta (tur oturum kapalıyken de çağrılır) kayıt bir kez silinir: aynı pencerede sonra başka hesapla girilince eski ad
      // kalmaz. Silinemezse sonraki turda yeniden denenir.
      async cikistaSil() {
        if (silindi) return;
        silindi = true;
        try { await kayit?.sil(); } catch { silindi = false; }
      }
    };
  }

  // Engelin bildirimi ve seçim düğmesi. yine: aynı engelin bildirimi yeniden gösteriliyor, durum değişmedi.
  function engelBildirici(bildir, adsizOnayla, buHesabaGec) {
    function goster(engel, yine = false) {
      const secim = engel === 'adsiz' ? { label: 'Bu hesapla devam et', fn: adsizOnayla } : { label: 'Bu hesaba geç', fn: buHesabaGec };
      bildir?.(ILETI[engel] || ILETI.gecis, engel, ELLE.has(engel) ? secim : null, yine);
    }
    // Hesap doğrulanmadığı için reddedilen elle başlatmanın iletisi. İleti düğmeye basılmasını söylüyorsa bildirim yeniden
    // gösterilir: kullanıcı onu kapatmış olabilir, seçimi başka yerden yapamaz.
    function bekleIletisi(engel) {
      if (!engel) return ILETI.bekle;
      if (ELLE.has(engel)) goster(engel, true);
      return ILETI[engel] || ILETI.gecis;
    }
    return { goster, bekleIletisi };
  }

  // kayit: { oku(): { ad, at } | null, yaz(deger), sil() } girişin pencere profilinde ortak kaydı (söz de dönebilir; okuma
  // hatası “kayıt yok” sayılmaz, tur atlanır); cikista(): oturum kapalı ya da
  // giriş sayfası. dogrulaninca: hesap bu girişte doğrulanınca (değişmese de) bir kez çağrılır; beklemiş ilk tarama o zaman ilerler.
  function izle({ adOku, oturumda, revizyon, depo, kayit, cikista, simdi = Date.now, bildir, dogrulaninca, uyar }) {
    const ustCubuk = adIzleyici(adOku), ortak = ortakKayit(kayit), bildirici = engelBildirici(bildir, adsizOnayla, buHesabaGec);
    let rev = null, girisAt = 0, hazir = false, hesap = null, bekliyor = false, engel = null, engelAt = 0, zorla = false;
    let adsizSuren = false, adsizOnay = false;   // ad okunamadan etkin hesapla sürülüyor (hazir, ama hesap bilinmiyor); bu girişte kullanıcı onayladı
    function sifirla() { ustCubuk.sifirla(); hazir = zorla = adsizSuren = adsizOnay = false; hesap = engel = null; }
    // Oturum revizyonu değişince (yeni giriş ya da çıkış) ya da hesap başka sekmede değişince doğrulama baştan başlar.
    function durumuIzle() {
      const r = revizyon();
      if (r !== rev) { rev = r; girisAt = simdi(); sifirla(); }
      if (hazir && depo?.hesapEtkin && !depo.hesapEtkin()) sifirla();
    }
    function adsizSur() {
      hazir = adsizSuren = true; engel = null;
      uyar?.('UYAP hesap adı okunamadı; etkin hesapla devam ediliyor.');
      dogrulaninca?.(null);
      return true;
    }
    function adsizOnayla() { if (engel === 'adsiz' && revizyon() === rev) { adsizOnay = true; adsizSur(); } }
    // Ad okunamadı: süre dolunca etkin hesapla sürülür; birden çok hesabın kaydı varsa önce kullanıcıya sorulur.
    async function adsizTur() {
      if (adsizSuren || engel === 'adsiz' || !ustCubuk.suresiDoldu()) return hazir;
      const r = rev, sayi = adsizOnay ? 0 : await depo.hesapSayisi?.();
      if (revizyon() !== r || !oturumda()) return false;
      return sayi > 1 ? engelle('adsiz') : adsizSur();
    }
    async function adliTur(ad) {
      const r = rev, an = await girisAni(ad);
      if (revizyon() !== r || !oturumda()) return false;
      if (an === undefined) return hazir;   // kayıt okunamadı: sonraki turda yeniden denenir
      if (an == null) return engelle('eski');
      const sonuc = await depo.hesapDegistir(ad, an);
      // Yanıt beklenirken oturum değişti: sonuç bu girişin değildir, sonraki tur yeniden doğrular.
      return revizyon() === r && oturumda() ? sonucIsle(sonuc) : false;
    }
    // Girişin anı: kayıttaki ad bu adsa kayıttaki an; kayıt yoksa ya da kullanıcı bu hesabı seçtiyse yazılır (seçimde şimdi).
    // Kayıt başka adı gösteriyorsa null: sekme eski görünümdedir. Kayıt okunamadıysa undefined: tur atlanır.
    async function girisAni(ad) {
      const k = await ortak.oku();
      if (k === undefined) return undefined;
      if (!zorla && k) return k.ad === ad ? k.at : null;
      const at = zorla ? Math.max(simdi(), (k?.at || 0) + 1) : girisAt;
      await ortak.yaz({ ad, at });
      zorla = false;
      return at;
    }
    function engelle(neden) {
      const ilk = engel !== neden;
      engel = neden; engelAt = simdi(); hazir = adsizSuren = false;
      if (ilk) bildirici.goster(neden);
      return false;
    }
    function sonucIsle(sonuc) {
      if (sonuc?.ok === false) return engelle(sonuc.neden);
      engel = null; hazir = true; adsizSuren = false;
      hesap = typeof sonuc?.hesap === 'string' ? sonuc.hesap : null;
      if (sonuc?.degisti) bildir?.(sonuc.yeni ? ILETI.yeni : ILETI.degisti, 'degisti', null);
      dogrulaninca?.(sonuc);
      return true;
    }
    const bekle = () => engel && engel !== 'adsiz' && !zorla && (!GECICI.has(engel) || simdi() - engelAt < YENIDEN_MS);
    async function tur() {
      const acik = oturumda();
      durumuIzle();
      if (!acik && cikista?.()) await ortak.cikistaSil();
      if (!depo?.hesapDegistir) hazir = true;   // hesap ayrımını bilmeyen depo: eski davranış
      if (!acik || (hazir && !adsizSuren) || bekliyor || bekle()) return hazir;
      const okunan = ustCubuk.oku();
      if (okunan && adsizSuren) hazir = adsizSuren = false;   // ad sonradan geldi: giren başkası olabilir, doğrulanana dek otomatik iş başlamaz
      if (okunan && !okunan.kararli) return hazir;
      bekliyor = true;
      try {
        return await (okunan ? adliTur(okunan.ad) : adsizTur());
      } catch {
        return false;   // depo geçici olarak yanıt vermedi: sonraki turda yeniden denenir
      } finally { bekliyor = false; }
    }
    // Kullanıcı bu sekmedeki hesabı seçti: giriş anı şimdiye çekilir, sonraki tur hesabı bu sekmenin adıyla bildirir.
    function buHesabaGec() { zorla = true; engel = null; }
    return { tur, hazir: () => hazir && revizyon() === rev, hesap: () => (hazir && revizyon() === rev ? hesap : null), engel: () => engel, buHesabaGec,
      bekleIletisi: () => bildirici.bekleIletisi(revizyon() === rev ? engel : null),
      elleBekler: () => ELLE.has(engel) && revizyon() === rev };   // doğrulama kendiliğinden sürmüyor, kullanıcının seçimi bekleniyor
  }

  // Girişin adı ve anı eklentinin oturum deposunda (chrome.storage.session) tutulur: içerik betiği SW'ye iletiyle okur ve
  // yazar; SW normal ve gizli pencerenin kaydını ayırır. Tarayıcı kapanınca silinir; UYAP'ın sayfa deposuna yazılmaz.
  // Önceki sürümler kaydı UYAP'ın sayfa deposunda bu adla tutuyordu; kayıt kurulurken bir kez silinir.
  const ESKI_SAYFA_KAYDI = 'legalugaHesapGirisi';
  // gonder: iletiyi SW'ye götüren işlev (chrome.runtime.sendMessage); eskiDepo: eski kaydın silineceği sayfa deposunu verir.
  function oturumKaydi(gonder, eskiDepo) {
    try { eskiDepo?.()?.removeItem(ESKI_SAYFA_KAYDI); } catch { /* sayfa deposu yok */ }
    const iste = async (islem, deger) => {
      const yanit = await gonder({ type: 'uhd-hesap-girisi', islem, ...(deger ? { deger } : {}) });
      if (!yanit?.ok) throw new Error('Giriş kaydı oturum deposunda işlenemedi.');
      return yanit.kayit ?? null;
    };
    return { oku: () => iste('oku'), yaz: deger => iste('yaz', deger).then(() => {}), sil: () => iste('sil').then(() => {}) };
  }

  globalThis.UHDHesap = Object.freeze({ ILETI, KARARLI_TUR, ADSIZ_TUR, YENIDEN_MS, izle, oturumKaydi });
})();
