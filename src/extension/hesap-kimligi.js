'use strict';
// UYAP hesabı ayrımı (içerik betiği): başka e-imzayla girilince o hesabın dosyaları öncekinin üzerine yazılmasın diye sekme,
// UYAP üst çubuğundaki adla girişin hesabını depo aracısına bildirir (UHDStorage.hesapDegistir). Aracı hesaba bağlı verileri
// hesabın yuvasına ayırır (storage.js). Hesap bu girişte doğrulanana dek tarama, sürdürme, indirme ve bekleyen dosya açma
// beklemelidir (hazir). Kendiliğinden başlayan iş ayrıca otomatikHazir'a bakar: ad okunamadıysa kullanıcının onayını bekler.
// Bağımlılıklar parametreyle gelir; content.js bağlar.
//
// Giriş anı sekmenin yüklendiği an değil, girişin kendisidir: girişi ilk gören sekme adı ve anı eklentinin oturum deposuna
// (kayit; normal ve gizli pencere için ayrı) yazar; aynı pencere profilindeki öteki sekmeler ve sayfa geçişleri aynı anı
// kullanır, çıkışta ya da giriş sayfasında kayıt silinir. Önceden açık kalmış giriş sayfasından girilirse kayıt o an bir kez daha
// silinir: arada başka sekmede başkası girmiş, çıkış yapmadan sekmesini kapatmış olabilir. Böylece iki pencerede (ör. gizli
// pencere) iki hesap açıkken yalnız daha yeni giriş hesabı alır, sayfa geçişi hesabı geri almaz. Kayıttaki ad sekmenin üst
// çubuğundakinden farklıysa sekme eski görünümü gösteriyordur (başka sekmede başka hesapla girilmiş): sayfa yenilenene ya da
// kullanıcı "Bu hesaba geç" diyene dek hesap bildirilmez. Kayıt yoksa sekmenin önceki girişte okuduğu ad da kanıt
// değildir: çıkış ve giriş başka sekmede yapılmış, üst çubuk yenilenmemiş olabilir. Ortak kayıt aynı adı gösterene ya da sekme
// giriş sayfasından geçene dek ad okunamamış sayılır.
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
    tek: 'UYAP üst çubuğundaki adınız okunamadı. Otomatik güncelleme ve yarıda kalan işler onayınızı bekliyor. Panelde kendi dosyalarınız görünüyorsa “Bu hesapla devam et”e basın. Güncelle düğmesi her zamanki gibi çalışır.',
    gecis: 'Yerel kayıtların güncellenmesi tamamlanmadığı için hesaba geçilemedi; kısa süre sonra yeniden denenecek.'
  };
  // Ad bu kadar ardışık turda aynı okunursa hesap doğrulanır (UYAP üst çubuğu geç ve parça parça çizilir).
  const KARARLI_TUR = 2;
  // Ad bu kadar turda okunamazsa (üst çubuk değişmiş olabilir) etkin hesapla devam edilir. Depoda birden çok hesabın kaydı
  // varsa (ortak bilgisayar) giren başkası olabilir: kullanıcı onaylamadan sürülmez. Tek hesabın kaydı varsa yalnız kendiliğinden
  // başlayan iş onay bekler (tekHesapSorusu). Ad sonraki turlarda da aranır: yalnız geç çizildiyse hesap o zaman doğrulanır.
  const ADSIZ_TUR = 15;
  // Geçici retler ('indirme', 'gecis') bu süre sonra yeniden denenir; 'bayat', 'eski' ve 'adsiz' kullanıcının kararını bekler.
  const YENIDEN_MS = 60000;
  const GECICI = new Set(['indirme', 'gecis']), ELLE = new Set(['bayat', 'eski', 'adsiz']), ESKI_AD = 'eski-ad';

  // Üst çubuktaki adın turlar arasında izlenmesi. oku: { ad, kararli, eski } ya da ad okunamadıysa null. eski: ad önceki girişte
  // doğrulanandır ve sekme o zamandan beri giriş sayfasından geçmedi; okunamayan ad gibi süresi sayılır.
  function adIzleyici(adOku) {
    let sonAd = '', ayni = 0, bos = 0, girisAdi = '', eskiAd = '';
    return {
      sifirla() { sonAd = ''; ayni = 0; bos = 0; },
      yeniGiris() { eskiAd = girisAdi || eskiAd; girisAdi = ''; },
      // Ad bu girişindir. '': sekme giriş sayfasında, üst çubuk girişten sonra yeniden çizilir.
      buGirisin(ad) { girisAdi = ad; eskiAd = ''; },
      suresiDoldu: () => bos >= ADSIZ_TUR,
      // Tek hesap sorusunu önce girilen sekme göstersin: yenilenmemiş sekme iki kat bekler.
      soruSirasi: () => !eskiAd || bos >= 2 * ADSIZ_TUR,
      oku() {
        const ad = String(adOku() || ''), eski = !!ad && ad === eskiAd;
        if (!ad || eski) bos++;
        if (!ad) return null;
        ayni = ad === sonAd ? ayni + 1 : 1;
        sonAd = ad;
        return { ad, eski, kararli: ayni >= KARARLI_TUR };
      }
    };
  }

  // Girişin pencere profilinde ortak kaydına (izle'nin kayit bağımlılığı) erişim.
  function ortakKayit(kayit) {
    // Çıkışta kayıt bir kez silinir ('cikis'), giriş sayfasında ayrıca ('giris'); oturum kapalıyken her turda yeniden istenmez.
    let silindi = '', bildirildi = false;
    return {
      // undefined: kayıt okunamadı (ör. SW yanıt vermedi). “Yok” sayılıp yazılırsa öteki sekmenin daha yeni girişi ezilebilir.
      async oku() {
        if (!kayit) return null;
        try { const k = await kayit.oku(); return k && typeof k.ad === 'string' && Number.isSafeInteger(k.at) ? k : null; } catch { return undefined; }
      },
      async yaz(deger) { silindi = ''; try { await kayit?.yaz(deger); } catch { /* yazılamazsa giriş anı sekmenin gözlemidir */ } },
      // Çıkışta (tur oturum kapalıyken de çağrılır) kayıt bir kez silinir: aynı pencerede sonra başka hesapla girilince eski ad
      // kalmaz. Silinemezse sonraki turda yeniden denenir. giriste: sekme giriş sayfasında; depo sekmeyi işaretler (girildi).
      async cikistaSil(giriste) {
        const onceki = silindi;
        if (onceki === 'giris' || (onceki && !giriste)) return;
        silindi = giriste ? 'giris' : 'cikis'; bildirildi = false;
        try { await kayit?.sil(giriste); } catch { silindi = onceki; }
      },
      // Oturum açık: sonraki çıkışta kayıt yeniden silinir, bu sekme değil öteki sekme yazmış olsa da. Her sayfa bir kez bildirir:
      // sekme giriş sayfasından geliyorsa depo önceki girişten kalan kaydı siler.
      async girildi() {
        silindi = '';
        if (bildirildi) return;
        bildirildi = true;
        try { await kayit?.girildi?.(); } catch { bildirildi = false; }
      },
      sifirla() { silindi = ''; bildirildi = false; },
      // Tek hesap sorusu: { hesap, onay, bekler, soruldu, indirmeler } ya da null. undefined: okunamadı; sorulup sorulmadığı bilinmez.
      async soruOku() { try { return await kayit?.soruOku?.() ?? null; } catch { return undefined; } },
      async soruYaz(deger) { try { await kayit?.soruYaz?.(deger); } catch { /* yazılamazsa sonraki sayfa yeniden sorar */ } },
      async soruKapat() { try { await kayit?.soruKapat?.(); } catch { /* popup ve Ayarlar onay beklendiğini göstermeyi sürdürür */ } }
    };
  }

  // Tek hesabın kaydı var, girenin adı okunamadı: kaydı henüz olmayan başka bir avukat olabilir. Kendiliğinden başlayan iş onay
  // bekler; elle başlatılan beklemez, güncellemeyi elle başlatmak onay sayılır. Soru girişte bir kez, sekme görünürken gösterilir.
  // Bu girişte başlatılan parçalı indirme (indirmeler: iş kimlikleri) sayfa geçince de sürer, ama güncellemenin onayı sayılmaz.
  // Hepsi hesabıyla ortak kayda yazılır: sayfa geçişi ve öteki sekmeler aynı girişte yeniden sormaz.
  function tekHesapSorusu({ ortak, hesapNo, gorunur, simdi, goster }) {
    let bekler = false, soruldu = false, onayli = false, yazildi = true, bakildi = 0;
    const indirmeler = new Set();
    // Sekme hesaba daha bağlanmadıysa bağlanınca (isle) yazılır.
    function yaz() {
      if (yazildi || !hesapNo()) return;
      yazildi = true;
      void ortak.soruYaz({ hesap: hesapNo(), onay: onayli, bekler, soruldu, indirmeler: [...indirmeler].slice(-50) });
    }
    return {
      bekler: () => bekler,
      sifirla() { bekler = soruldu = onayli = false; yazildi = true; bakildi = 0; indirmeler.clear(); },
      // Hesap doğrulandı ya da başka nedenle bekliyor: soru ortak kayıtta da kapanır (popup ve Ayarlar oradan okur).
      bitir() { bekler = false; void ortak.soruKapat(); },
      // Ortak kayda soru gösterilmeden önce ve sonra dakikada bir (öteki sekmede verilen onay için) bakılır; her turda değil.
      bakilacak: () => (!soruldu && gorunur()) || simdi() - bakildi >= YENIDEN_MS,
      async oku() {
        bakildi = simdi();
        const k = await ortak.soruOku();
        return k && k.hesap !== hesapNo() ? null : k;
      },
      // k: ortak kayıt (oku). Onay varsa beklenmez (true); kayıt okunamadıysa onay yok sayılır.
      isle(k) {
        bekler = !(onayli || k?.onay);
        soruldu ||= !!k?.soruldu;
        for (const id of k?.indirmeler || []) indirmeler.add(id);
        yaz();
        return !bekler;
      },
      // Sorulmayacaksa (sekme arka planda ya da bu girişte soruldu) yalnız beklendiği yazılır: popup ve Ayarlar durumu bu kayıttan
      // okur. Sorduktan sonra silinen kayıt (başka sekmede yeni giriş) yeniden açılmaz.
      sor(k) {
        if (!bekler || k === undefined) return;
        const sorulacak = !soruldu && gorunur();
        if (!sorulacak && (k ? k.bekler : soruldu)) return;
        soruldu ||= sorulacak; yazildi = false;
        yaz();
        if (sorulacak) goster();
      },
      // Yanıt bekleyen soru vardıysa true.
      onayla() {
        const beklerdi = bekler;
        bekler = false;
        if (!onayli) { onayli = true; yazildi = false; }
        yaz();
        return beklerdi;
      },
      indirmeOnayli: id => indirmeler.has(id),
      indirmeOnayla(id) {
        if (indirmeler.has(id)) return;
        indirmeler.add(id); yazildi = false;
        yaz();
      }
    };
  }

  // Engelin bildirimi ve seçim düğmesi. yine: aynı engelin bildirimi yeniden gösteriliyor, durum değişmedi.
  function engelBildirici(bildir, adsizOnayla, buHesabaGec) {
    const devam = { label: 'Bu hesapla devam et', fn: adsizOnayla }, gec = { label: 'Bu hesaba geç', fn: buHesabaGec };
    const secim = { adsiz: devam, tek: devam, bayat: gec, eski: gec };
    function goster(engel, yine = false) { bildir?.(ILETI[engel] || ILETI.gecis, engel, secim[engel] || null, yine); }
    // Hesap doğrulanmadığı için reddedilen elle başlatmanın iletisi. İleti düğmeye basılmasını söylüyorsa bildirim yeniden
    // gösterilir: kullanıcı onu kapatmış olabilir, seçimi başka yerden yapamaz.
    function bekleIletisi(engel) {
      if (!engel) return ILETI.bekle;
      if (ELLE.has(engel)) goster(engel, true);
      return ILETI[engel] || ILETI.gecis;
    }
    return { goster, bekleIletisi };
  }

  // Üst çubuktaki adı okunamayan giriş. d: izle'nin durumu; guncel(): bu girişte miyiz; etkin(): sekmenin hesabı hâlâ etkin mi.
  function adsizGiris({ d, ustCubuk, depo, soru, revizyon, guncel, etkin, simdi, engelle, kapat, uyar, dogrulaninca }) {
    let onay = false;   // birden çok hesapta bu girişte kullanıcı onayladı
    let erkenSuren = false, kayitBakildi = 0;   // erkenSuren: eski ad, süre dolmadı; yalnız elle başlatılan iş beklemiyor
    function sur() {
      d.hazir = d.adsizSuren = true; d.engel = null;
      uyar?.('UYAP hesap adı okunamadı; etkin hesapla devam ediliyor.');
      dogrulaninca?.(null);
      return true;
    }
    async function soruTuru() {
      d.hazir = d.adsizSuren = true;   // bir an görünüp kaybolan ad soruyu ve elle başlatmayı düşürmez
      if (!soru.bakilacak()) return true;
      const r = d.rev, k = await soru.oku();
      if (!guncel(r) || !soru.bekler()) return d.hazir;
      if (soru.isle(k)) sur(); else soru.sor(k);   // sur: öteki sekmede onaylandı, bu sekmenin bildirimi de kapanır (dogrulaninca)
      return true;
    }
    return {
      sifirla() { d.adsizSuren = onay = erkenSuren = false; },
      // Eski adlı sekme ortak giriş kaydına süre dolana dek her turda, sonra dakikada bir ve soru gösterilecekken bakar.
      kayitBakilacak() {
        const surenDurum = (d.adsizSuren || d.engel === 'adsiz') && !erkenSuren && !(soru.bekler() && soru.bakilacak());
        if (surenDurum && simdi() - kayitBakildi < YENIDEN_MS) return false;
        kayitBakildi = simdi();
        return true;
      },
      // Süre dolunca etkin hesapla sürülür; birden çok hesabın kaydı varsa önce kullanıcıya sorulur, tek hesapta yalnız
      // kendiliğinden başlayan iş sorunun yanıtını bekler. eskiAd: ad önceki girişten kalma; tek hesapta elle başlatılan iş
      // sürenin dolmasını beklemez (girilen sekme adı az sonra kaydedebilir, soru o zaman gerekmez).
      async tur(eskiAd = false) {
        const erken = !ustCubuk.suresiDoldu();
        if (d.engel === 'adsiz' || (erken && (d.hazir || !eskiAd))) return d.hazir;
        if (!erkenSuren && soru.bekler()) return soruTuru();
        if (!erkenSuren && d.adsizSuren) return d.hazir;
        const r = d.rev, sayi = onay ? 0 : await depo.hesapSayisi?.(), k = sayi === 1 ? await soru.oku() : null;
        if (!guncel(r)) return false;
        erkenSuren = erken && sayi === 1;
        if (sayi === 1) soru.isle(k);
        if (erken) { d.hazir = d.adsizSuren = erkenSuren; return erkenSuren; }
        if (sayi > 1) return engelle('adsiz');
        sur();
        soru.sor(k);
        return true;
      },
      // Bildirimdeki “Bu hesapla devam et”: beklemiş işler dogrulaninca ile uyanır.
      onayla() {
        if (revizyon() !== d.rev || !etkin()) return;
        if (d.engel === 'adsiz') { onay = true; sur(); }
        else if (soru.bekler()) { soru.onayla(); if (d.adsizSuren) sur(); }
      },
      // Kullanıcının başlattığı güncelleme başlıyor: bu girişin onayıdır; başlattığı iş sayfa geçince de sorulmadan sürer. Reddedilen
      // basış onay değildir. onceden: istek kabul edildi, iş hesap doğrulanınca başlayacak (ilk tarama). Birden çok hesapta onay
      // sayılmaz, engel sürer. Hesap hazırsa true.
      elleOnayla(onceden = false) {
        if (revizyon() !== d.rev) return false;
        if ((d.hazir || onceden) && etkin() && soru.onayla()) kapat?.();
        return d.hazir;
      }
    };
  }

  // kayit: { oku(): { ad, at } | null, yaz(deger), sil(giriste), girildi() } girişin pencere profilinde ortak kaydı (söz de
  // dönebilir; okuma hatası “kayıt yok” sayılmaz, tur atlanır); soruOku(), soruYaz({ hesap, onay, bekler, soruldu, indirmeler })
  // tek hesap sorusunun ortak kaydı, yazılan öteki sekmelerinkiyle birleşir; soruKapat() bekler'i kapatır. cikista(): oturum
  // kapalıysa true, giriş sayfasında 'giris'. gorunur(): sekme ekranda mı. kapat: yanıtlanan ya da geçersizleşen onay sorusunun
  // bildirimini kapatır. dogrulaninca: hesap bu girişte doğrulanınca (değişmese de) bir kez çağrılır; beklemiş ilk tarama o zaman
  // ilerler. hesapDustu: doğrulanmış hesap başka sekmede değişti; o hesabın yarım işi durakladı, yeniden doğrulanınca uyandırılmalıdır.
  function izle({ adOku, oturumda, revizyon, depo, kayit, cikista, simdi = Date.now, gorunur = () => true, bildir, kapat, dogrulaninca, hesapDustu, uyar }) {
    // adsizSuren: ad okunamadan etkin hesapla sürülüyor (hazir, ama hesap bilinmiyor)
    const d = { rev: null, hazir: false, engel: null, adsizSuren: false };
    let girisAt = 0, hesap = null, bekliyor = false, engelAt = 0, zorla = false;
    const guncel = r => revizyon() === r && oturumda(), etkin = () => !depo?.hesapEtkin || depo.hesapEtkin();
    const ustCubuk = adIzleyici(adOku), ortak = ortakKayit(kayit), bildirici = engelBildirici(bildir, () => adsiz.onayla(), buHesabaGec);
    const soru = tekHesapSorusu({ ortak, hesapNo: () => depo?.bagliHesap?.() || '', gorunur: () => gorunur() && ustCubuk.soruSirasi(), simdi, goster: () => bildirici.goster('tek', true) });
    const adsiz = adsizGiris({ d, ustCubuk, depo, soru, revizyon, guncel, etkin, simdi, engelle, kapat, uyar, dogrulaninca });
    function sifirla() {
      if (d.engel === 'adsiz' || soru.bekler()) kapat?.();
      soru.sifirla(); ustCubuk.sifirla(); adsiz.sifirla(); d.hazir = zorla = false; hesap = d.engel = null;
    }
    // Oturum revizyonu değişince (yeni giriş ya da çıkış) ya da hesap başka sekmede değişince doğrulama baştan başlar. Adı
    // okunamayan sekmede onay (ve yanıt bekleyen soru) o an etkin olan hesap içindir: hesap değişince o da düşer.
    function durumuIzle() {
      const r = revizyon();
      if (r !== d.rev) { d.rev = r; girisAt = simdi(); ustCubuk.yeniGiris(); sifirla(); }
      if ((d.hazir || d.engel === 'adsiz') && !etkin()) { sifirla(); hesapDustu?.(); }
    }
    async function adliTur({ ad, eski }) {
      if (eski && !zorla && !adsiz.kayitBakilacak()) return d.hazir;
      const r = d.rev, an = await girisAni(ad, eski);
      if (!guncel(r)) return false;
      if (an === undefined) return d.hazir;   // kayıt okunamadı: sonraki turda yeniden denenir
      if (an === ESKI_AD) return adsiz.tur(true);
      if (an == null) return engelle('eski');
      const sonuc = await depo.hesapDegistir(ad, an);
      // Yanıt beklenirken oturum değişti: sonuç bu girişin değildir, sonraki tur yeniden doğrular.
      return guncel(r) ? sonucIsle(sonuc) : false;
    }
    // Girişin anı: kayıttaki ad bu adsa kayıttaki an; kayıt yoksa ya da kullanıcı bu hesabı seçtiyse yazılır (seçimde şimdi).
    // Kayıt başka adı gösteriyorsa null: sekme eski görünümdedir. Kayıt okunamadıysa undefined: tur atlanır. Kayıt yok, ad ise
    // önceki girişten kalmaysa ESKI_AD: yazılmaz, yoksa önceki avukat yeni girenin oturumunda doğrulanırdı.
    async function girisAni(ad, eski) {
      const r = d.rev, k = await ortak.oku();
      if (k === undefined || !guncel(r)) return undefined;   // okurken çıkıldıysa eski ad yeni girişe yazılmaz
      if (!zorla && (k ? k.ad !== ad : eski)) return k ? null : ESKI_AD;
      ustCubuk.buGirisin(ad);
      const at = zorla ? Math.max(simdi(), (k?.at || 0) + 1) : k ? k.at : girisAt;
      if (zorla || !k) await ortak.yaz({ ad, at });
      zorla = false;
      return at;
    }
    function engelle(neden) {
      const ilk = d.engel !== neden;
      soru.bitir();
      d.engel = neden; engelAt = simdi(); d.hazir = d.adsizSuren = false;
      if (ilk) bildirici.goster(neden);
      return false;
    }
    function sonucIsle(sonuc) {
      if (sonuc?.ok === false) return engelle(sonuc.neden);
      d.engel = null; d.hazir = true; d.adsizSuren = false; soru.bitir();
      hesap = typeof sonuc?.hesap === 'string' ? sonuc.hesap : null;
      if (sonuc?.degisti) bildir?.(sonuc.yeni ? ILETI.yeni : ILETI.degisti, 'degisti', null);
      dogrulaninca?.(sonuc);
      return true;
    }
    const bekle = () => d.engel && d.engel !== 'adsiz' && !zorla && (!GECICI.has(d.engel) || simdi() - engelAt < YENIDEN_MS);
    async function tur() {
      const acik = oturumda();
      durumuIzle();
      const cikis = !acik && cikista?.();
      if (cikis === 'giris') ustCubuk.buGirisin('');
      if (acik) void ortak.girildi(); else if (cikis) await ortak.cikistaSil(cikis === 'giris');
      if (!depo?.hesapDegistir) d.hazir = true;   // hesap ayrımını bilmeyen depo: eski davranış
      if (!acik || (d.hazir && !d.adsizSuren) || bekliyor || bekle()) return d.hazir;
      const okunan = ustCubuk.oku();
      if (okunan && !okunan.eski && d.adsizSuren) d.hazir = d.adsizSuren = false;   // ad sonradan geldi: giren başkası olabilir, doğrulanana dek otomatik iş başlamaz
      if (okunan && !okunan.kararli) return d.hazir;
      bekliyor = true;
      try {
        return await (okunan ? adliTur(okunan) : adsiz.tur());
      } catch {
        return false;   // depo geçici olarak yanıt vermedi: sonraki turda yeniden denenir
      } finally { bekliyor = false; }
    }
    // Kullanıcı bu sekmedeki hesabı seçti: giriş anı şimdiye çekilir, sonraki tur hesabı bu sekmenin adıyla bildirir.
    function buHesabaGec() { zorla = true; d.engel = null; }
    const hazir = () => d.hazir && revizyon() === d.rev;
    // hazir: elle başlatılan iş ve hatırlatmalar; otomatikHazir: kendiliğinden başlayan iş; indirmeHazir: parçalı indirmenin
    // kendiliğinden devamı; onayBekler: tek hesap sorusu yanıtsız.
    return { tur, hazir, otomatikHazir: () => hazir() && !soru.bekler(), elleOnayla: adsiz.elleOnayla, onayBekler: () => soru.bekler() && revizyon() === d.rev,
      indirmeHazir: id => hazir() && (!soru.bekler() || soru.indirmeOnayli(id)),
      indirmeOnayla(id) { durumuIzle(); if (oturumda() && etkin()) soru.indirmeOnayla(id); },   // indirme bu girişte kuyruğa girdi (sekme daha yoklamadıysa da)
      hesap: () => (hazir() ? hesap : null), engel: () => d.engel, buHesabaGec,
      geriGeldi() { d.rev = null; ortak.sifirla(); },   // sayfa geri/ileri önbellekten döndü: arada başkası girmiş olabilir, doğrulama baştan başlar
      bekleIletisi: () => bildirici.bekleIletisi(revizyon() === d.rev ? d.engel : null),
      elleBekler: () => ELLE.has(d.engel) && revizyon() === d.rev };   // doğrulama kendiliğinden sürmüyor, kullanıcının seçimi bekleniyor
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
    return { oku: () => iste('oku'), yaz: deger => iste('yaz', deger).then(() => {}), sil: giriste => iste(giriste ? 'giris' : 'sil').then(() => {}),
      girildi: () => iste('girildi').then(() => {}), soruOku: () => iste('soruOku'), soruYaz: deger => iste('soruYaz', deger).then(() => {}), soruKapat: () => iste('soruKapat').then(() => {}) };
  }

  globalThis.UHDHesap = Object.freeze({ ILETI, KARARLI_TUR, ADSIZ_TUR, YENIDEN_MS, izle, oturumKaydi });
})();
