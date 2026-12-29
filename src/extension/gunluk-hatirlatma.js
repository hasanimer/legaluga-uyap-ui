'use strict';
/* global module */
// UYAP kapalıyken günlük hatırlatma: Ayarlar'dan açılırsa Chrome açıkken her UYAP hesabı için günde en çok bir bilgisayar bildirimi
// gösterir. Metinde yalnız sayılar ve duruşma listesinin yaşı vardır; ad, dosya numarası, birim ve not metni yazılmaz. Sayılar
// cihazdaki kayıtlardan panelin kurallarıyla çıkar (common.js); denetim ağ isteği göndermez, sekme açmaz. Bildirimin gelmemesi
// duruşma olmadığı anlamına gelmez, metin de bunu söylemez. Yalnız service worker yükler; ayar kutusu ui.js'tedir.
(() => {
  if (globalThis.UHDGunlukHatirlatma) return;
  // AYAR'ı ({ acik }) yalnız Ayarlar, DURUM'u ({ gun, gorunum }) yalnız service worker yazar: gösterim, kullanıcının o anda
  // kapattığı ayarı geri açamaz.
  const AYAR = 'uhdHatirlatmaAyar', DURUM = 'uhdHatirlatmaDurum', KIMLIK = 'uhd-gunluk', DENEME = KIMLIK + '-deneme';
  const IZIN_ILETISI = 'uhd-hatirlatma-izin', BASLIK = 'Legaluga günlük hatırlatma', UYAP = 'https://avukat.uyap.gov.tr/';
  // ESIK_GUN panelin güncelleme eşiğiyle aynıdır (ui.js REMIND_DAYS). Bildirim yerel saatle BASLANGIC_SAATI'nden önce gösterilmez.
  const ESIK_GUN = 7, BASLANGIC_SAATI = 8, CUMA = 5, ALARM = { delayInMinutes: 1, periodInMinutes: 60 };
  const KAYITLAR = ['uhdPrefs', 'uhdNotes', 'uhdDurusmalar', 'uhdMasaustuDurusma', 'uhdGizli'];
  const nesne = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const acikMi = ayar => ayar?.acik === true;

  // Günü gelen notlar; keys verilmezse bütün notlarda aranır (dosya listesini okumaya değer mi).
  const gelenNot = (veri, bugun, keys = null) => (nesne(veri.uhdPrefs).notHatirlatma === false ? 0
    : globalThis.UHD.noteRemindDue(nesne(veri.uhdNotes), bugun, keys));
  const gorunenDosyalar = veri => {
    const gizli = nesne(veri.uhdGizli), kayitlar = veri.uhdIndex?.records;
    return (Array.isArray(kayitlar) ? kayitlar : []).filter(r => r && !gizli[r.key]).map(r => r.key);
  };
  // Listenin alındığı günden bugüne geçen takvim günü; zaman yoksa, bozuksa ya da gelecekteyse null (bilinmiyor).
  function listeninYasi(at, simdi) {
    const { todayIso, daysLeft } = globalThis.UHD;
    return Number.isFinite(at) && at > 0 && at <= simdi.getTime() ? daysLeft(todayIso(simdi), todayIso(new Date(at))) : null;
  }
  // Yarının duruşmaları sayılır; çoğu büro hafta sonu kapalı olduğundan cuma günü pazartesininkiler de (pazartesi, öteki günlerde null).
  // yapilmaz: o günün ertelenen ve iptal edilen duruşmaları; sayıya girmez ama kayıtlı listede durur.
  function ozet(veri, simdi) {
    const { todayIso, daysLeft, durusmaBirlestir, durusmaYapilmaz } = globalThis.UHD;
    const bugun = todayIso(simdi), durusmaAcik = nesne(veri.uhdPrefs).durusmaBildirim !== false;
    const birlesik = durusmaBirlestir(veri.uhdDurusmalar, veri.uhdMasaustuDurusma);
    const liste = durusmaAcik && Array.isArray(birlesik?.list) ? birlesik.list : [];
    const say = n => {
      const gunun = liste.filter(d => d && daysLeft(d.tarih, bugun) === n), yapilmaz = gunun.filter(durusmaYapilmaz).length;
      return { gun: todayIso(new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate() + n)), sayi: gunun.length - yapilmaz, yapilmaz };
    };
    return { yarin: say(1), pazartesi: simdi.getDay() === CUMA ? say(3) : null, not: gelenNot(veri, bugun, gorunenDosyalar(veri)),
      durusmaAcik, listeYasi: listeninYasi(birlesik?.at, simdi) };
  }
  const durusmaVar = o => o.yarin.sayi > 0 || o.pazartesi?.sayi > 0;
  const listedeVar = o => durusmaVar(o) || o.yarin.yapilmaz > 0 || o.pazartesi?.yapilmaz > 0;
  const listeEski = o => o.listeYasi === null || o.listeYasi >= ESIK_GUN;
  function listeCumleleri(o) {
    const yas = o.listeYasi, cumleler = [];
    if (o.not && !listedeVar(o) && yas !== null) cumleler.push(`Kayıtlı listede yarın ${o.pazartesi ? 've pazartesi ' : ''}için duruşma görünmüyor.`);
    cumleler.push(yas === null ? 'Duruşma listesinin ne zaman güncellendiği bilinmiyor.'
      : `Duruşma listesi ${yas === 0 ? 'bugün' : yas === 1 ? 'dün' : `${globalThis.UHD.fmtNum(yas)} gün önce`} güncellendi.`);
    if (listeEski(o)) cumleler.push('Güncel liste için UYAP’ta Güncelle’ye basın.');
    return cumleler;
  }
  function metin(o, hesapSayisi) {
    const { fmtNum, durusmaGunu } = globalThis.UHD, cumleler = [];
    if (o.yarin.sayi) cumleler.push(`Yarın (${durusmaGunu(o.yarin.gun)}) ${fmtNum(o.yarin.sayi)} duruşma var.`);
    if (o.pazartesi?.sayi) cumleler.push(`Pazartesi (${durusmaGunu(o.pazartesi.gun).split(' ')[0]}) ${fmtNum(o.pazartesi.sayi)} duruşma var.`);
    if (o.not) cumleler.push(`${fmtNum(o.not)} dosya notunun hatırlatma günü geldi.`);
    if (o.durusmaAcik) cumleler.push(...listeCumleleri(o));
    if (hesapSayisi > 1) cumleler.push('Sayılar son girilen UYAP hesabına aittir.');
    return cumleler.join(' ');
  }
  // Sayılacak bir şey varsa her gün. Yoksa yalnız eski liste, en çok ESIK_GUN günde bir: eski liste “duruşma yok” sanılmasın.
  // gun: son gösterilen gün; yoksa, bozuksa ya da gelecekteyse (saati düzeltilen bilgisayar) engel sayılmaz.
  function gosterilsin(o, gun, bugun) {
    if (o.not || durusmaVar(o)) return true;
    if (!o.durusmaAcik || !listeEski(o)) return false;
    const fark = globalThis.UHD.daysLeft(gun, bugun);
    return fark === null || fark > 0 || fark <= -ESIK_GUN;
  }
  // Bildirime tıklayınca açılacak görünüm. notes-hatirlatma: sayılan notları gizleyen filtre o oturumluk kalkar (ui.js showView).
  const gorunumu = o => (o.not && !durusmaVar(o) ? 'notes-hatirlatma' : 'hearings');

  // İzin isteğini yalnız eklentinin kendi sayfası ya da UYAP sekmesinin üst çerçevesi yapabilir.
  function gonderenUygun(chrome, sender) {
    const adres = String(sender.url || ''), etkin = !sender.documentLifecycle || sender.documentLifecycle === 'active';
    return sender.id === chrome.runtime.id && etkin &&
      (adres.startsWith(chrome.runtime.getURL('')) || (!!sender.tab && sender.frameId === 0 && adres.startsWith(UYAP)));
  }

  // Tıklama: açık UYAP sekmesinde görünüm iletiyle açılır. Sekme sure içinde yanıt vermezse istek uhdPending olarak bırakılır, sayfa
  // yenilenmez (açık form kaybolmasın). Sekme yoksa istek bırakılıp ana adres açılır; giriş adresinde istek silinirdi.
  function tiklamaIsi({ chrome, storage, simdi, sure }) {
    const birak = async view => {
      const at = simdi().getTime();
      await storage.local.set({ uhdPending: { type: 'view', view, at } });
      return at;
    };
    const birakilaniSil = async at => { if ((await storage.local.get(['uhdPending'])).uhdPending?.at === at) await storage.local.remove('uhdPending'); };
    async function sekmedeAc(sekme, view) {
      const yanit = chrome.tabs.sendMessage(sekme.id, { type: 'uhd-panel', action: 'view', view }, { frameId: 0 }).then(r => r?.ok === true, () => false);
      const bekle = new Promise(resolve => { setTimeout(() => resolve(false), sure); });
      if (!(await Promise.race([yanit, bekle]))) {
        const at = await birak(view);
        // Donmuş sekme öne gelince ilk iletiyi yanıtlayabilir: görünüm sonraki sayfada ikinci kez açılmaz.
        yanit.then(ok => (ok ? birakilaniSil(at) : null)).catch(() => {});
      }
      await chrome.tabs.update(sekme.id, { active: true });
      if (Number.isInteger(sekme.windowId)) await chrome.windows.update(sekme.windowId, { focused: true });
    }
    async function yeniSekmedeAc(view) {
      await birak(view);
      // Açık Chrome penceresi yoksa (ör. Mac) sekme açılamaz.
      try { await chrome.tabs.create({ url: UYAP }); } catch { await chrome.windows.create({ url: UYAP }); }
    }
    return async kimlik => {
      await chrome.notifications.clear(kimlik);
      if (kimlik !== KIMLIK) return;
      const durum = await storage.local.get([DURUM]).catch(() => ({}));
      const view = durum[DURUM]?.gorunum === 'notes-hatirlatma' ? 'notes-hatirlatma' : 'hearings';
      const [sekme] = (await chrome.tabs.query({ url: UYAP + '*' }))
        .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
      await (sekme ? sekmedeAc(sekme, view) : yeniSekmedeAc(view));
    };
  }

  // Günlük denetim. Hesap baştan ve okumadan sonra sorulur: arada değiştiyse başka hesabın sayısı gösterilmez. Gün, bildirim
  // gösterildikten sonra yazılır; arada kapanan service worker aynı kimlikle yeniden gösterir, bildirim kaybolmaz.
  async function denetim({ chrome, storage, simdi, bildir }) {
    const an = simdi(), bugun = globalThis.UHD.todayIso(an);
    if (!chrome.notifications?.create || an.getHours() < BASLANGIC_SAATI) return;
    const { hesap } = await storage.masaustu.hesap(), ilk = await storage.local.get([AYAR, DURUM]);
    if (!acikMi(ilk[AYAR]) || ilk[DURUM]?.gun === bugun) return;
    const veri = await storage.local.get([AYAR, ...KAYITLAR]);
    if (gelenNot(veri, bugun)) Object.assign(veri, await storage.local.get(['uhdIndex']));
    if (!acikMi(veri[AYAR]) || (await storage.masaustu.hesap()).hesap !== hesap) return;
    const o = ozet(veri, an);
    if (!gosterilsin(o, ilk[DURUM]?.gun, bugun)) return;
    await bildir(KIMLIK, metin(o, await storage.hesapSayisi()));
    await storage.masaustu.yaz({ [DURUM]: { gun: bugun, gorunum: gorunumu(o) } }, hesap);
  }

  // Service worker tarafı. Dinleyiciler eşzamanlı kurulur; işler tek kuyrukta sırayla yürür. chrome.notifications izin verilene dek
  // tanımsızdır: her kullanımda bakılır, tıklama dinleyicisi izin gelince bir kez eklenir.
  function kur({ chrome, storage, simdi = () => new Date(), sure = 1000 }) {
    const raporla = hata => { globalThis.UHDReporter?.report(hata, 'scheduled'); };
    let kuyruk = Promise.resolve(), tiklamaDinleniyor = false;
    const sirala = is => { kuyruk = kuyruk.then(is).catch(raporla); return kuyruk; };
    const bildir = (kimlik, message) => chrome.notifications?.create(kimlik, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon-128.png'), title: BASLIK, message });
    const bildirimleriKaldir = async () => { for (const kimlik of [KIMLIK, DENEME]) await chrome.notifications?.clear(kimlik); };
    const tiklandi = tiklamaIsi({ chrome, storage, simdi, sure });
    function tiklamayiDinle() {
      if (tiklamaDinleniyor || !chrome.notifications?.onClicked) return;
      tiklamaDinleniyor = true;
      chrome.notifications.onClicked.addListener(kimlik => { tiklandi(kimlik).catch(raporla); });
    }
    // Alarm yalnız eksikse kurulur (yeniden kurmak bir dakikalık gecikmeyi başa sarar); kalıcılığı güvenilir olmadığından her açılışta bakılır.
    // Bir periyottan uzaktaki alarm, bilgisayarın saati ileriyken kurulmuştur: saat düzelince o tarihe dek susmasın diye yenilenir.
    const alarmGecerli = alarm => !!alarm && !(alarm.scheduledTime > simdi().getTime() + ALARM.periodInMinutes * 60_000);
    async function alarmiDuzelt() {
      const acik = acikMi((await storage.local.get([AYAR]))[AYAR]);
      if (!acik) await chrome.alarms.clear(KIMLIK);
      else if (!alarmGecerli(await chrome.alarms.get(KIMLIK))) await chrome.alarms.create(KIMLIK, ALARM);
    }
    async function ayarDegisti(acik) {
      await alarmiDuzelt();
      if (acik) await bildir(DENEME, 'Günlük hatırlatma açıldı. Bu bir deneme bildirimidir.');
      else await bildirimleriKaldir();
    }
    async function izinIste() {
      // İzin penceresi yalnız tıklamanın sürdüğü anda açılabilir: istek, hiçbir bekleme olmadan ilk iş olarak yapılır.
      const izin = await chrome.permissions.request({ permissions: ['notifications'] });
      tiklamayiDinle();
      return izin === true;
    }
    const uygula = () => sirala(alarmiDuzelt), denetle = () => sirala(() => denetim({ chrome, storage, simdi, bildir }));
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg?.type !== IZIN_ILETISI) return undefined;
      if (!gonderenUygun(chrome, sender)) { reply({ ok: false }); return undefined; }
      izinIste().then(ok => reply({ ok }), () => reply({ ok: false }));
      return true;
    });
    chrome.storage.onChanged.addListener((degisen, alan) => {
      if (alan !== 'local' || !degisen) return;
      // Hesap değişince (ya da veriler silinince) yeni hesabın bütün değerleri duyuruyla aynı nesnede gelir; ayar açılmış sayılmaz.
      if (Object.hasOwn(degisen, 'uhdHesapDuyuru')) sirala(async () => { await bildirimleriKaldir(); await alarmiDuzelt(); });
      else if (Object.hasOwn(degisen, AYAR)) sirala(() => ayarDegisti(acikMi(degisen[AYAR].newValue)));
    });
    chrome.alarms.onAlarm.addListener(alarm => { if (alarm?.name === KIMLIK) denetle(); });
    chrome.runtime.onStartup.addListener(() => { uygula(); });
    tiklamayiDinle();
    uygula();
    return { denetle, uygula };
  }

  // storage.masaustu yalnız service worker'daki aracıda doludur; sayfada yüklense de kurulmaz.
  if (globalThis.UHDStorage?.masaustu && globalThis.chrome?.alarms?.onAlarm) kur({ chrome: globalThis.chrome, storage: globalThis.UHDStorage });
  const api = Object.freeze({ AYAR, DURUM, KIMLIK, ESIK_GUN, ozet, metin, gosterilsin, kur });
  globalThis.UHDGunlukHatirlatma = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
