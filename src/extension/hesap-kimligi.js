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
    indirme: 'Başka bir UYAP hesabıyla giriş yaptınız, ancak önceki hesabın evrak indirmesi sürüyor. İndirme bitince ya da durdurulunca bu hesaba geçilecek; o zamana dek güncelleme başlamaz.',
    bayat: 'Legaluga başka bir pencerede daha yeni girilen UYAP hesabının dosyalarını gösteriyor. Bu sekmede güncelleme başlamaz; bu hesabın dosyalarına dönmek için “Bu hesaba geç”e basın.',
    eski: 'Bu sekme, başka bir sekmede girilen UYAP hesabına göre güncel görünmüyor. Sayfayı yenileyin; bu sekmedeki hesap doğruysa “Bu hesaba geç”e basın.',
    gecis: 'Yerel kayıtların güncellenmesi tamamlanmadığı için hesaba geçilemedi; kısa süre sonra yeniden denenecek.'
  };
  // Ad bu kadar ardışık turda aynı okunursa hesap doğrulanır (UYAP üst çubuğu geç ve parça parça çizilir).
  const KARARLI_TUR = 2;
  // Ad bu kadar turda okunamazsa (üst çubuk değişmiş olabilir) eski davranışa dönülür: etkin hesapla devam edilir.
  const ADSIZ_TUR = 15;
  // Geçici retler ('indirme', 'gecis') bu süre sonra yeniden denenir; 'bayat' ve 'eski' kullanıcının kararını bekler.
  const YENIDEN_MS = 60000;
  const GECICI = new Set(['indirme', 'gecis']), ELLE = new Set(['bayat', 'eski']);

  // kayit: { oku(): { ad, at } | null, yaz(deger), sil() } girişin pencere profilinde ortak kaydı (söz de dönebilir; okuma
  // hatası “kayıt yok” sayılmaz, tur atlanır); cikista(): oturum kapalı ya da
  // giriş sayfası. dogrulaninca: hesap bu girişte doğrulanınca (değişmese de) bir kez çağrılır; beklemiş ilk tarama o zaman ilerler.
  function izle({ adOku, oturumda, revizyon, depo, kayit, cikista, simdi = Date.now, bildir, dogrulaninca, uyar }) {
    let rev = null, girisAt = 0, sonAd = '', ayni = 0, adsiz = 0, hazir = false, hesap = null, bekliyor = false, engel = null, engelAt = 0, zorla = false;
    let silindi = false;   // çıkışta kayıt bir kez silinir; oturum kapalıyken her turda yeniden istenmez
    // undefined: kayıt okunamadı (ör. SW yanıt vermedi). “Yok” sayılıp yazılırsa öteki sekmenin daha yeni girişi ezilebilir.
    const kayitOku = async () => {
      if (!kayit) return null;
      try { const k = await kayit.oku(); return k && typeof k.ad === 'string' && Number.isSafeInteger(k.at) ? k : null; } catch { return undefined; }
    };
    const kayitYaz = async deger => { silindi = false; try { await kayit?.yaz(deger); } catch { /* yazılamazsa giriş anı sekmenin gözlemidir */ } };
    function sifirla() { sonAd = ''; ayni = 0; adsiz = 0; hazir = false; hesap = null; engel = null; zorla = false; }
    // Oturum revizyonu değişince (yeni giriş ya da çıkış) ya da hesap başka sekmede değişince doğrulama baştan başlar.
    function durumuIzle() {
      const r = revizyon();
      if (r !== rev) { rev = r; girisAt = simdi(); sifirla(); }
      if (hazir && depo?.hesapEtkin && !depo.hesapEtkin()) sifirla();
      return r;
    }
    // Ad iki turda aynı okunduysa döner; okunamazsa boş döner ve uzun süre okunamazsa etkin hesapla devam edilir.
    function kararliAd() {
      const ad = String(adOku() || '');
      if (!ad) {
        if (++adsiz >= ADSIZ_TUR) { hazir = true; uyar?.('UYAP hesap adı okunamadı; etkin hesapla devam ediliyor.'); dogrulaninca?.(null); }
        return '';
      }
      ayni = ad === sonAd ? ayni + 1 : 1;
      sonAd = ad;
      return ayni >= KARARLI_TUR ? ad : '';
    }
    // Girişin anı: kayıttaki ad bu adsa kayıttaki an; kayıt yoksa ya da kullanıcı bu hesabı seçtiyse yazılır (seçimde şimdi).
    // Kayıt başka adı gösteriyorsa null: sekme eski görünümdedir. Kayıt okunamadıysa undefined: tur atlanır.
    async function girisAni(ad) {
      const k = await kayitOku();
      if (k === undefined) return undefined;
      if (!zorla && k) return k.ad === ad ? k.at : null;
      const at = zorla ? Math.max(simdi(), (k?.at || 0) + 1) : girisAt;
      await kayitYaz({ ad, at });
      zorla = false;
      return at;
    }
    function engelle(neden) {
      const ilk = engel !== neden;
      engel = neden; engelAt = simdi();
      if (ilk) bildir?.(ILETI[neden] || ILETI.gecis, neden, ELLE.has(neden) ? { label: 'Bu hesaba geç', fn: buHesabaGec } : null);
      return false;
    }
    function sonucIsle(sonuc) {
      if (sonuc?.ok === false) return engelle(sonuc.neden);
      engel = null; hazir = true;
      hesap = typeof sonuc?.hesap === 'string' ? sonuc.hesap : null;
      if (sonuc?.degisti) bildir?.(sonuc.yeni ? ILETI.yeni : ILETI.degisti, 'degisti', null);
      dogrulaninca?.(sonuc);
      return true;
    }
    const bekle = () => engel && !zorla && (!GECICI.has(engel) || simdi() - engelAt < YENIDEN_MS);
    // Çıkışta (tur oturum kapalıyken de çağrılır) kayıt bir kez silinir: aynı pencerede sonra başka hesapla girilince eski ad
    // kalmaz. Silinemezse sonraki turda yeniden denenir.
    async function cikistaSil() {
      if (silindi) return;
      silindi = true;
      try { await kayit?.sil(); } catch { silindi = false; }
    }
    async function tur() {
      const acik = oturumda(), r = durumuIzle();
      if (!acik && cikista?.()) await cikistaSil();
      if (!depo?.hesapDegistir) hazir = true;   // hesap ayrımını bilmeyen depo: eski davranış
      if (!acik || hazir || bekliyor || bekle()) return hazir;
      const ad = kararliAd();
      if (!ad) return hazir;
      bekliyor = true;
      try {
        const an = await girisAni(ad);
        if (revizyon() !== r || !oturumda()) return false;
        if (an === undefined) return hazir;   // kayıt okunamadı: sonraki turda yeniden denenir
        if (an == null) return engelle('eski');
        const sonuc = await depo.hesapDegistir(ad, an);
        // Yanıt beklenirken oturum değişti: sonuç bu girişin değildir, sonraki tur yeniden doğrular.
        return revizyon() === r && oturumda() ? sonucIsle(sonuc) : false;
      } catch {
        return false;   // depo geçici olarak yanıt vermedi: sonraki turda yeniden denenir
      } finally { bekliyor = false; }
    }
    // Kullanıcı bu sekmedeki hesabı seçti: giriş anı şimdiye çekilir, sonraki tur hesabı bu sekmenin adıyla bildirir.
    function buHesabaGec() { zorla = true; engel = null; }
    return { tur, hazir: () => hazir && revizyon() === rev, hesap: () => (hazir && revizyon() === rev ? hesap : null), engel: () => engel, buHesabaGec };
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
