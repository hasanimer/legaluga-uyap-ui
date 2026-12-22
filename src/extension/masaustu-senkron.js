'use strict';
/* global module */
// Legaluga Masaüstü eşitlemesi (isteğe bağlı, varsayılan kapalı). Eklenti verisi şifreli depoda durduğu için masaüstü
// uygulaması onu okuyamaz; kullanıcı açarsa dosya künyeleri, duruşma tarihleri ve eşitleme klasörüne inen arşivlerin yolları
// İndirilenler/Legaluga-Senkron/legaluga-senkron.json dosyasına ŞİFRESİZ yazılır, klasör düzenindeki arşivler de aynı klasörün
// arsivler/ alt klasörüne iner. Yeni izin gerekmez (yalnız "downloads").
// Dosyaya yalnız aşağıdaki beyaz listedeki alanlar girer: taraf, müvekkil ve vekil adı, kimlik numarası, hesap ve oturum bilgisi
// yazılmaz (duruşma takvimi çıktısıyla aynı ilke). Dosyayı yalnız service worker yazar (chrome.downloads yalnız oradadır);
// içerik betiği ve ayarlar sayfası ileti gönderir. Kapatmak yeni yazıyı durdurur, klasördeki dosyaları silmez.
(() => {
  'use strict';
  if (globalThis.UHDMasaustuSenkron) return;
  const BICIM = 'legaluga-senkron', SURUM = 1;
  const KLASOR = 'Legaluga-Senkron', DOSYA = `${KLASOR}/legaluga-senkron.json`, ARSIV = 'arsivler';
  // Hesaba bağlı depo anahtarları: ayar ({ acik, giriste, at }), arşiv kaydı ({ v, dosyalar: { dosyaAnahtarı: [göreli yol] },
  // bekleyen: { indirmeKimliği: { key, at } } }) ve son yazının özeti ({ at, dosya, durusma, arsiv, bayt, ozet, hata }).
  const AYAR = 'uhdSenkronAyar', KAYIT = 'uhdSenkronArsiv', DURUM = 'uhdSenkronDurum';
  const AZAMI_BAYT = 6_000_000, AZAMI_SATIR = 5000, YOL_AZAMI = 180, KLASOR_ASGARI = 16, KLASOR_AZAMI = 100, DOSYA_BASI_ARSIV = 200;
  const BEKLEYEN_OMUR = 24 * 60 * 60 * 1000, ANAHTAR_AZAMI = 200;
  const UYARI = 'Dosya künyeleri, duruşma tarihleri ve indirdiğiniz arşivler İndirilenler/Legaluga-Senkron klasörüne şifresiz kopyalanır.';
  const BLOB = /^blob:https:\/\/avukat\.uyap\.gov\.tr\/[0-9a-f-]{36}$/i, UYAP = 'https://avukat.uyap.gov.tr/';
  const GUN = /^\d{4}-\d{2}-\d{2}$/, SAAT = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

  const nesne = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const metin = (value, azami) => [...String(value == null ? '' : value).normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, azami).join('');
  const anahtarMi = value => typeof value === 'string' && value.length > 0 && value.length <= ANAHTAR_AZAMI && !/[\p{Cc}\p{Cf}]/u.test(value);
  const bayt = text => new TextEncoder().encode(text).length;
  const an = ms => Number.isFinite(ms) && ms > 0 && ms < 8.64e15 ? new Date(ms).toISOString() : null;
  // Dizin açılış tarihini gg.aa.yyyy tutar; masaüstü yyyy-aa-gg bekler.
  function acilisGunu(kayit) {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(kayit.acilis || ''));
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return an(kayit.acilisTs)?.slice(0, 10) || '';
  }

  // Göreli arşiv yolu: arsivler/ ile başlar, üst klasöre çıkmaz, .zip ile biter.
  const goreliMi = yol => typeof yol === 'string' && yol.length <= 400 && yol.startsWith(ARSIV + '/') && /\.zip$/i.test(yol) &&
    !yol.includes('\\') && !/[\p{Cc}\p{Cf}]/u.test(yol) && yol.split('/').every(p => p && p !== '.' && p !== '..');
  // Chrome'un indirme kaydındaki tam yoldan (Windows'ta ters bölü) eşitleme klasörüne göre yol; klasörün dışındaysa null.
  function goreliYol(tamYol) {
    const yol = String(tamYol || '').replace(/\\/g, '/').normalize('NFC'), isaret = `${KLASOR}/${ARSIV}/`;
    const at = yol.startsWith(isaret) ? 0 : yol.lastIndexOf('/' + isaret) + 1;
    if (!yol.startsWith(isaret) && at === 0) return null;
    const goreli = yol.slice(at + KLASOR.length + 1);
    return goreliMi(goreli) ? goreli : null;
  }
  // Klasör ve dosya adı parçası: Chrome'un indirme yolunda kabul etmediği karakterler ve baştaki/sondaki nokta, boşluk ayıklanır.
  function parca(value, yedek, azami) {
    let sonuc = String(value == null ? '' : value).normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[\\/:*?"<>|~]/g, '-')
      .replace(/\.{2,}/g, '-').replace(/\s+/g, ' ').trim();
    sonuc = [...sonuc].slice(0, azami).join('').replace(/^[ .]+|[ .]+$/g, '');
    if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:[ .]|$)/i.test(sonuc)) sonuc = '_' + sonuc;
    return sonuc || yedek;
  }
  // Dosyanın arşiv klasörü: "<birim adı> <dosya no>" (klasör düzeninin mahkeme ve esas no alanlarından).
  const arsivKlasoru = (duzen, azami = KLASOR_AZAMI) => parca(`${duzen?.mahkeme || ''} ${duzen?.esasNo || ''}`, 'Dosya', azami);
  // İndirilenler'e göre yol: Legaluga-Senkron/arsivler/<birim adı dosya no>/<arşiv adı>.zip. Ad güvenli değilse ya da klasör
  // düzeni yoksa null döner; çağıran arşivi eskisi gibi indirir.
  function arsivYolu(duzen, ad) {
    if (!nesne(duzen) || typeof duzen.mahkeme !== 'string' || typeof duzen.esasNo !== 'string') return null;
    if (typeof ad !== 'string' || !/\.zip$/i.test(ad) || [...ad].length > 200 || parca(ad, '', 200) !== ad) return null;
    const oda = YOL_AZAMI - KLASOR.length - ARSIV.length - [...ad].length - 3;
    return `${KLASOR}/${ARSIV}/${arsivKlasoru(duzen, Math.max(KLASOR_ASGARI, Math.min(KLASOR_AZAMI, oda)))}/${ad}`;
  }

  // Eşitleme dosyasının içeriği (sözleşme sürüm 1). Yalnız buradaki alanlar yazılır.
  const dizi = value => (Array.isArray(value) ? value : []);
  const dosyaKaydi = (k, yollar) => ({ key: k.key, dosyaNo: metin(k.dosyaNo, 60), birimAdi: metin(k.birimAdi, 200), dosyaTur: metin(k.dosyaTur, 100),
    durum: metin(k.durum, 60), yargiTuruAdi: metin(k.yargiTuruAdi, 100), acilis: acilisGunu(k),
    arsivler: [...new Set(dizi(Object.hasOwn(yollar, k.key) ? yollar[k.key] : null).filter(goreliMi))].slice(-DOSYA_BASI_ARSIV) });
  function durusmaKaydi(d) {
    // UYAP saat vermediğinde ayrıştırıcı 00:00 yazar; masaüstü boş saati "saat yok" sayar.
    const saat = SAAT.test(String(d.saat || '')) && d.saat !== '00:00' ? d.saat : '';
    return { id: metin(d.id, ANAHTAR_AZAMI), key: anahtarMi(d.key) ? d.key : '', dosyaNo: metin(d.dosyaNo, 60), birimAdi: metin(d.birimAdi, 200),
      dosyaTur: metin(d.dosyaTur, 100), tarih: d.tarih, saat, islem: metin(d.islem, 120) || 'Duruşma', sonuc: metin(d.sonuc, 300) };
  }
  function olustur({ index = null, durusmalar = null, arsivler = null, now = Date.now() } = {}) {
    const yollar = nesne(arsivler?.dosyalar) ? arsivler.dosyalar : {}, dosyalar = [], gorulen = new Set();
    for (const k of dizi(index?.records)) {
      if (!nesne(k) || !anahtarMi(k.key) || gorulen.has(k.key)) continue;
      gorulen.add(k.key);
      dosyalar.push(dosyaKaydi(k, yollar));
    }
    const durusmaListesi = dizi(durusmalar?.list).filter(d => nesne(d) && GUN.test(String(d.tarih || ''))).map(durusmaKaydi);
    return { bicim: BICIM, surum: SURUM, olusturuldu: an(now) || new Date().toISOString(), dosyalar, durusmalar: durusmaListesi,
      durusmaGuncellendi: an(durusmalar?.at), dosyaGuncellendi: an(index?.updatedAt) };
  }
  // 6 MB sınırı: aşılırsa önce arşivi ya da duruşması olmayan kapalı, sonra açık dosyalar çıkarılır; yetmezse en uzak
  // duruşmalar. Çıkarılan sayılar ek "kisaltildi" alanına yazılır (sınır aşılmadıkça bu alan bulunmaz).
  function sigdir(veri, azami = AZAMI_BAYT) {
    const tam = JSON.stringify(veri);
    if (veri.dosyalar.length <= AZAMI_SATIR && veri.durusmalar.length <= AZAMI_SATIR && bayt(tam) <= azami) return { json: tam, veri };
    const durusmali = new Set(veri.durusmalar.map(d => d.key));
    const oncelik = d => d.arsivler.length || durusmali.has(d.key) ? 0 : /kapal/i.test(d.durum) ? 2 : 1;
    const sec = (ogeler, sira, butce) => {
      const tutulan = new Set();
      for (const { oge, boy } of ogeler.map((x, i) => ({ oge: x, i, boy: bayt(JSON.stringify(x)) + 1 })).sort(sira)) {
        if (tutulan.size >= AZAMI_SATIR || boy > butce) break;
        butce -= boy; tutulan.add(oge);
      }
      return ogeler.filter(oge => tutulan.has(oge));
    };
    const bos = { ...veri, dosyalar: [], durusmalar: [], kisaltildi: { dosya: veri.dosyalar.length, durusma: veri.durusmalar.length } };
    let butce = azami - bayt(JSON.stringify(bos)) - 64;
    const durusmalar = sec(veri.durusmalar, (a, b) => a.oge.tarih.localeCompare(b.oge.tarih) || a.i - b.i, butce);
    butce -= durusmalar.reduce((n, d) => n + bayt(JSON.stringify(d)) + 1, 0);
    const dosyalar = sec(veri.dosyalar, (a, b) => oncelik(a.oge) - oncelik(b.oge) || a.i - b.i, butce);
    const kisa = { ...veri, dosyalar, durusmalar,
      kisaltildi: { dosya: veri.dosyalar.length - dosyalar.length, durusma: veri.durusmalar.length - durusmalar.length } };
    return { json: JSON.stringify(kisa), veri: kisa };
  }
  // Service worker'da URL.createObjectURL yoktur; dosya data: adresiyle indirilir.
  function veriAdresi(json) {
    const kaynak = new TextEncoder().encode(json), parcalar = [];
    for (let i = 0; i < kaynak.length; i += 0x8000) parcalar.push(String.fromCharCode(...kaynak.subarray(i, i + 0x8000)));
    return 'data:application/json;base64,' + btoa(parcalar.join(''));
  }
  // İçerik değişmediyse dosya yeniden yazılmaz (Chrome her indirmeyi indirme balonunda gösterir). Yazım anı özete girmez.
  async function ozetle(veri) {
    const ham = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ ...veri, olusturuldu: '' })));
    return [...new Uint8Array(ham)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // Service worker: eşitleme klasörüne inen arşivlerin kaydı. storage: UHDStorage (aracı; mantıksal anahtar adlarıyla okur, yazar).
  function arsivKaydi({ chrome, storage, simdi }) {
    let kuyruk = Promise.resolve(), yuklenen = null;
    const bekleyenler = new Map();
    const ogeAl = async id => (await chrome.downloads.search({ id }).catch(() => [])).find(oge => oge.id === id) || null;
    // Kayıt tek kuyrukta okunup yazılır.
    const guncelle = degistir => {
      const sonraki = kuyruk.then(async () => {
        const mevcut = (await storage.local.get(KAYIT))[KAYIT];
        const kayit = { v: 1, dosyalar: { ...(nesne(mevcut?.dosyalar) ? mevcut.dosyalar : {}) }, bekleyen: { ...(nesne(mevcut?.bekleyen) ? mevcut.bekleyen : {}) } };
        degistir(kayit);
        await storage.local.set({ [KAYIT]: kayit });
      });
      kuyruk = sonraki.catch(() => {});
      return sonraki;
    };
    const yolEkle = (kayit, key, yol) => {
      const liste = Array.isArray(kayit.dosyalar[key]) ? kayit.dosyalar[key].filter(x => x !== yol) : [];
      kayit.dosyalar[key] = [...liste, yol].slice(-DOSYA_BASI_ARSIV);
    };
    // Bekleyen arşiv indirmeleri worker yeniden başlayınca depodan yüklenir (ilk gerektiğinde, bir kez).
    const yukle = () => yuklenen || (yuklenen = (async () => {
      const kayit = (await storage.local.get(KAYIT))[KAYIT];
      for (const [id, b] of Object.entries(nesne(kayit?.bekleyen) ? kayit.bekleyen : {})) {
        if (/^\d+$/.test(id) && nesne(b) && anahtarMi(b.key) && !bekleyenler.has(Number(id))) bekleyenler.set(Number(id), { key: b.key, at: b.at });
      }
    })().catch(() => { yuklenen = null; }));
    // Bir arşiv diske indiğinde yolu dosyanın kaydına eklenir; depo yazısı eşitleme dosyasının yeniden yazılmasını tetikler.
    async function bitti(fileKey, tamYol) {
      const yol = goreliYol(tamYol);
      if (!yol || !anahtarMi(fileKey)) return false;
      await guncelle(kayit => yolEkle(kayit, fileKey, yol));
      return true;
    }
    // Tek ZIP'in indirmesi bittiyse ya da kesildiyse bekleyen kaydı kapanır; biten arşivin yolu kayda girer.
    async function denetle(id) {
      await yukle();
      const bekleyen = bekleyenler.get(id);
      if (!bekleyen) return;
      const oge = await ogeAl(id);
      if (oge?.state === 'in_progress' && simdi() - (bekleyen.at || 0) < BEKLEYEN_OMUR) return;
      bekleyenler.delete(id);
      const yol = oge?.state === 'complete' ? goreliYol(oge.filename) : null;
      await guncelle(kayit => { delete kayit.bekleyen[id]; if (yol) yolEkle(kayit, bekleyen.key, yol); });
    }
    async function bekleyenEkle(id, key) {
      await yukle();
      const bekleyen = { key, at: simdi() };
      bekleyenler.set(id, bekleyen);
      await guncelle(kayit => { kayit.bekleyen[id] = bekleyen; });
      void denetle(id).catch(() => {});
    }
    // Eşitleme dosyası yazılmadan önce: bu arada biten indirmeler kayda işlenir.
    async function tazele() {
      await yukle();
      for (const id of [...bekleyenler.keys()]) await denetle(id).catch(() => {});
      await kuyruk;
    }
    return { ogeAl, bitti, denetle, bekleyenEkle, tazele, bosta: () => kuyruk };
  }
  // Service worker: "Şimdi eşitle" ve tek ZIP iletileri.
  function iletileriDinle({ chrome, acikMi, arsiv, esitle }) {
    const etkin = sender => !sender.documentLifecycle || sender.documentLifecycle === 'active';
    const uyapSekmesi = sender => !!sender.tab && sender.frameId === 0 && String(sender.url || '').startsWith(UYAP);
    const eklentiSayfasi = sender => String(sender.url || '').startsWith(chrome.runtime.getURL(''));
    // Tek ZIP: içerik betiği blob adresini gönderir, arşiv eşitleme klasörüne indirilir. Yanıt ok değilse içerik betiği
    // arşivi eskisi gibi kendi indirir (eşitleme kapalı, klasör düzeni yok ya da Chrome yolu kabul etmedi).
    async function zipIstegi(msg, sender) {
      if (!uyapSekmesi(sender) || !etkin(sender) || !anahtarMi(msg.fileKey) || typeof msg.url !== 'string' || !BLOB.test(msg.url)) return { ok: false };
      const yol = arsivYolu(msg.layout, msg.name);
      if (!yol || !(await acikMi())) return { ok: false };
      if (!String((await chrome.tabs.get(sender.tab.id)).url || '').startsWith(UYAP)) return { ok: false };
      // Aynı adlı arşiv yeniden indirilince eskisinin yerini alır: klasörde aynı arşivin kopyaları birikmez.
      const id = await chrome.downloads.download({ url: msg.url, filename: yol, saveAs: false, conflictAction: 'overwrite' });
      await arsiv.bekleyenEkle(id, msg.fileKey);
      return { ok: true };
    }
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg?.type !== 'uhd-senkron-simdi' && msg?.type !== 'uhd-senkron-zip') return undefined;
      if (sender.id !== chrome.runtime.id) { reply({ ok: false }); return undefined; }
      const is = msg.type === 'uhd-senkron-zip' ? zipIstegi(msg, sender)
        : etkin(sender) && (eklentiSayfasi(sender) || uyapSekmesi(sender)) ? esitle() : Promise.resolve({ ok: false });
      is.then(reply, () => reply({ ok: false }));
      return true;
    });
  }
  const YAZILAMADI = 'Eşitleme dosyası İndirilenler klasörüne yazılamadı.';
  const AD_HATASI = 'Eşitleme dosyası beklenen adla kaydedilemedi. Chrome indirme ayarlarını ve indirme adını değiştiren eklentileri denetleyin.';
  // Hesap doğrulaması ve yarım işlerin geri yüklenmesi tamamlanınca bir kez çalışır.
  // Oturumun kendisi ve tarama motoru içerik betiğinde kalır.
  function girisIzleyici({ hazir, mesgul, isVar, korumada, kurulumGerekli, canli, baslat, planla }) {
    const acik = ayar => ayar?.acik === true && ayar.giriste === true;
    const yeni = (meta, ilerleme) => {
      // Yalnız evrak taraması dosya listesini ve duruşmaları yenilemez; güncelleme sayılmaz.
      const son = Math.max(meta?.updatedAt || 0, !ilerleme?.yalnizEvrak && ilerleme?.endedAt || 0);
      return son > 0 && Date.now() - son < 15 * 60000;
    };
    let etkin = null, deneme = null;
    chrome.storage.onChanged.addListener((degisen, alan) => {
      if (alan === 'local' && degisen[AYAR] && !deneme?.basladi) deneme = null;
    });
    async function dene(d) {
      if (d !== deneme || d.basladi) return;
      const depo = chrome.storage.local;
      if (!acik((await depo.get(AYAR))[AYAR]) || await korumada()) return;
      const meta = (await globalThis.UHDStorage.indexMeta())?.meta;
      /** @type {Record<string, any>} */
      const v = await depo.get(['uhdPrefs', AYAR, 'uhdJob', 'uhdProgress', 'uhdUyapKoruma']);
      if (d !== deneme || !acik(v[AYAR]) || v.uhdUyapKoruma?.durdu || kurulumGerekli(v.uhdPrefs, meta)) return;
      if (v.uhdJob || canli(v.uhdProgress) || yeni(meta, v.uhdProgress)) return;
      const uygun = () => hazir(d.epoch, d.hesap) && !mesgul();
      if (!uygun() || isVar()) { deneme = null; return; }
      // Son depo okuması sırasında sekme gizlenirse görünür olduğunda yeniden yokla.
      // İzin doğrulanana kadar zamanlayıcı da geçici depo hatasını bir kez deneyebilir.
      await baslat(son => {
        if (d !== deneme || !acik(son[AYAR]) || son.uhdUyapKoruma?.durdu || yeni(son.uhdIndex, son.uhdProgress)) return false;
        if (!uygun()) { deneme = null; return false; }
        d.basladi = true;
        return true;
      });
      d.basladi = true;
    }
    return {
      uyandir(epoch) { etkin = epoch; },
      yokla(epoch, hesap) {
        if (!hesap || etkin !== epoch || (deneme?.epoch === epoch && deneme.hesap === hesap)) return;
        if (!hazir(epoch, hesap) || mesgul() || isVar()) return;
        const d = { epoch, hesap, basladi: false };
        deneme = d;
        planla(() => dene(d));
      }
    };
  }
  // Durum satırı dosya veya kişi bilgisi içerebilir. Yalnız bu sabit işaretler dışarı çıkar.
  function taramaDurumu(is, ilerleme) {
    if (is?.paused || is?.stop || ilerleme?.paused || ilerleme?.error) return 'durdu';
    if (is || ilerleme?.running) return 'suruyor';
    if (!ilerleme?.final || ilerleme.cbsScope || ilerleme.yalnizEvrak) return '';
    return ilerleme.warn ? 'eksik' : 'bitti';
  }
  function durumDinle(chrome, storage, tetikle) {
    // Depo her ilerleme adımında yalnız yeni değeri yayınlayabilir. Başlangıç ve duruş bir kez yazılır.
    let sonAdim = '';
    function adimDegisti(p) {
      if (!p) return false;
      const durum = taramaDurumu(null, p), degisti = sonAdim !== durum;
      sonAdim = durum;
      return degisti && (durum === 'suruyor' || durum === 'durdu' || (!durum && p.running === false && !!p.endedAt));
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes) return;
      // Hesaplar aynı hedefi kullanır. Önceki özet yeni hesabın diskte olduğunu göstermez.
      if (Object.hasOwn(changes, 'uhdHesapDuyuru')) { sonAdim = ''; tetikle(false, true); return; }
      const p = changes.uhdProgress?.newValue, adim = adimDegisti(p);
      if ((p?.final === true && p.running === false) || Object.hasOwn(changes, 'uhdDurusmalar') ||
        Object.hasOwn(changes, KAYIT) || changes[AYAR]?.newValue?.acik) tetikle(false);
      else if (adim) void storage.local.get(AYAR).then(d => {
        if (d[AYAR]?.acik && d[AYAR]?.giriste) tetikle(false);
      }).catch(() => {});
      else if (Object.hasOwn(changes, 'uhdIndexRev')) tetikle(true);
    });
  }
  // Service worker tarafı: eşitleme dosyasını yazar, tetikleyicileri ve iletileri dinler.
  function kur({ chrome, storage, bekle = 2000, sure = 30000, simdi = Date.now }) {
    const arsiv = arsivKaydi({ chrome, storage, simdi }), izlenen = new Map();
    let zamanlayici = null, yalnizDizin = true, kuyruk = Promise.resolve();
    const sirala = is => { const sonraki = kuyruk.then(() => is()); kuyruk = sonraki.catch(() => {}); return sonraki; };
    const acikMi = async () => (await storage.local.get(AYAR))[AYAR]?.acik === true;
    const indirmeSonu = id => new Promise(resolve => {
      const bitir = durum => { if (izlenen.delete(id)) { clearTimeout(zaman); resolve(durum); } };
      const zaman = setTimeout(() => bitir('zaman'), sure);
      izlenen.set(id, bitir);
      void arsiv.ogeAl(id).then(oge => { if (oge && oge.state !== 'in_progress') bitir(oge.state); });
    });
    // Dosyayı İndirilenler'e yazar; hata metnini (başarılıysa boş) döndürür.
    async function indir(json) {
      try {
        const id = await chrome.downloads.download({ url: veriAdresi(json), filename: DOSYA, saveAs: false, conflictAction: 'overwrite' });
        const son = await indirmeSonu(id), oge = await arsiv.ogeAl(id);
        // Dosya diskte kalır; yalnız Chrome'un indirme listesindeki satır kaldırılır (liste her yazımda uzamasın).
        if (son !== 'zaman') await chrome.downloads.erase({ id }).catch(() => {});
        if (son !== 'complete') return YAZILAMADI;
        return String(oge?.filename || '').replace(/\\/g, '/').normalize('NFC').endsWith('/' + DOSYA) ? '' : AD_HATASI;
      } catch { return YAZILAMADI; }
    }
    async function yaz(zorla) {
      if (!(await acikMi())) return { ok: false, kapali: true };
      await arsiv.tazele();
      const d = await storage.local.get(['uhdIndex', 'uhdDurusmalar', 'uhdProgress', 'uhdJob', AYAR, KAYIT, DURUM]);
      if (d[AYAR]?.acik !== true) return { ok: false, kapali: true };
      const liste = olustur({ index: d.uhdIndex, durusmalar: d.uhdDurusmalar, arsivler: d[KAYIT], now: simdi() });
      const { json, veri } = sigdir({ ...liste, giriste: d[AYAR].giriste === true, tarama: taramaDurumu(d.uhdJob, d.uhdProgress) });
      const ozet = await ozetle(veri), onceki = d[DURUM];
      if (!zorla && nesne(onceki) && !onceki.hata && onceki.ozet === ozet) return { ok: true, ayni: true, durum: onceki };
      const hata = await indir(json);
      const durum = { at: simdi(), dosya: veri.dosyalar.length, durusma: veri.durusmalar.length,
        arsiv: veri.dosyalar.reduce((n, x) => n + x.arsivler.length, 0), bayt: bayt(json), ozet: hata ? '' : ozet, hata };
      await storage.local.set({ [DURUM]: durum });
      return { ok: !hata, durum };
    }
    // Art arda gelen değişiklikler tek yazıda toplanır. Yalnız dizin değiştiyse ve tarama sürüyorsa yazılmaz: tarama ara
    // kayıtları dosyayı defalarca yazdırmasın, bitişi zaten tetikler.
    let yenile = false;
    function tetikle(dizin, zorla = false) {
      if (zorla) yenile = true;
      if (!dizin) yalnizDizin = false;
      if (zamanlayici !== null) return;
      zamanlayici = setTimeout(() => {
        const dizinMi = yalnizDizin, zorunlu = yenile; yenile = false;
        zamanlayici = null; yalnizDizin = true;
        sirala(async () => { if (!(dizinMi && (await storage.local.get('uhdJob')).uhdJob)) await yaz(zorunlu); }).catch(() => {});
      }, bekle);
    }
    durumDinle(chrome, storage, tetikle);
    chrome.downloads.onChanged.addListener(delta => {
      const durum = delta?.state?.current;
      if (!durum || durum === 'in_progress') return;
      const bitir = izlenen.get(delta.id);
      if (bitir) bitir(durum); else void arsiv.denetle(delta.id).catch(() => {});
    });
    iletileriDinle({ chrome, acikMi, arsiv, esitle: () => sirala(() => yaz(true)) });
    return {
      yaz: zorla => sirala(() => yaz(zorla === true)), arsivBitti: arsiv.bitti,
      // Parçalı indirme alıcısı için: eşitleme açıksa ve plan klasör düzenindeyse parçanın eşitleme klasöründeki yolu.
      parcaYolu: async (job, ad) => (nesne(job?.klasorDuzeni) && await acikMi() ? arsivYolu(job.klasorDuzeni, ad) : null),
      // Testler için: bekleyen zamanlayıcı ve kuyruklar boşalana dek bekler.
      bosta: async () => {
        for (let i = 0; i < 50; i++) {
          const z = zamanlayici, y = kuyruk, k = arsiv.bosta();
          await new Promise(resolve => { setTimeout(resolve, z !== null ? bekle + 1 : 0); });
          await y; await k;
          if (zamanlayici === null && y === kuyruk && k === arsiv.bosta()) return;
        }
      }
    };
  }

  // İçerik betiği: tek ZIP'i eşitleme klasörüne indirmesi için service worker'a gönderir. true dönerse arşiv oraya iner.
  async function zipGonder(fileKey, url, name, layout) {
    try {
      const yanit = await globalThis.chrome.runtime.sendMessage({ type: 'uhd-senkron-zip', fileKey, url, name,
        layout: { mahkeme: layout?.mahkeme, esasNo: layout?.esasNo } });
      return yanit?.ok === true;
    } catch { return false; }
  }
  function durumMetni(d, acik, fmtDate, fmtNum) {
    if (!acik) return 'Eşitleme kapalı.';
    if (nesne(d) && d.hata) return `Son eşitleme başarısız: ${d.hata}`;
    if (!nesne(d) || !Number.isFinite(d.at)) return 'Henüz eşitlenmedi.';
    return `Son eşitleme: ${fmtDate(d.at)} · ${fmtNum(d.dosya || 0)} dosya, ${fmtNum(d.durusma || 0)} duruşma, ${fmtNum(d.arsiv || 0)} arşiv`;
  }

  // Ayarlar ekranındaki kutu. el, onayIste, setNotice, fmtDate, fmtNum arayüzün kendi yardımcılarıdır.
  function ayarKutusu({ el, root, onayIste, setNotice, fmtDate, fmtNum = String }) {
    const depo = globalThis.chrome.storage.local;
    const kutu = el('input', { type: 'checkbox', 'data-senkron': 'acik' });
    const giriste = el('input', { type: 'checkbox', 'data-senkron': 'giriste' });
    const dugme = el('button', { class: 'btn sm', type: 'button', 'data-senkron': 'simdi',
      title: 'Dosya künyelerini ve duruşma tarihlerini eşitleme klasörüne şimdi yeniden yazar.' }, 'Şimdi eşitle');
    const durum = el('div', { class: 'hint', 'data-senkron': 'durum', role: 'status' });
    let ayarAni;
    const beklet = bekle => {
      kutu.disabled = bekle;
      giriste.disabled = dugme.disabled = bekle || !kutu.checked;
    };
    beklet(true);
    const tazele = async () => {
      /** @type {Record<string, any>} */
      const v = await depo.get([AYAR, DURUM]);
      ayarAni = v?.[AYAR]?.at;
      kutu.checked = v?.[AYAR]?.acik === true;
      giriste.checked = kutu.checked && v?.[AYAR]?.giriste === true;
      beklet(false);
      durum.textContent = durumMetni(v?.[DURUM], kutu.checked, fmtDate, fmtNum);
    };
    const esitle = async () => {
      beklet(true);
      let yanit = null;
      try { yanit = await globalThis.chrome.runtime.sendMessage({ type: 'uhd-senkron-simdi' }); } catch { /* aşağıda bildirilir */ }
      await tazele().catch(() => beklet(false));
      if (yanit?.ok) setNotice('Eşitleme dosyası İndirilenler/Legaluga-Senkron klasörüne yazıldı.');
      else setNotice(yanit?.durum?.hata || 'Eşitleme yapılamadı. Chrome’un indirme iznini ve İndirilenler klasörünü denetleyip yeniden deneyin.', 'err');
    };
    kutu.addEventListener('change', async () => {
      const acik = kutu.checked;
      beklet(true);
      try {
        if (acik && !(await onayIste(root, { baslik: 'Legaluga Masaüstü ile eşitlensin mi?',
          ileti: `${UYARI} Taraf ve müvekkil adları yazılmaz. Bu klasöre erişebilen herkes dosyaları okuyabilir.`, onay: 'Eşitlemeyi aç' }))) {
          kutu.checked = false; return;
        }
        await depo.set({ [AYAR]: { acik, giriste: false, at: Date.now() } });
        giriste.checked = false;
        if (acik) await esitle();
        else { await tazele(); setNotice('Eşitleme kapatıldı. Legaluga-Senkron klasöründeki dosyalar silinmedi.'); }
      } catch {
        await tazele().catch(() => { kutu.checked = !acik; });
        setNotice('Eşitleme ayarı kaydedilemedi.', 'err');
      } finally { beklet(false); }
    });
    giriste.addEventListener('change', async () => {
      const secim = giriste.checked;
      beklet(true);
      try {
        // Başka bir sekmede değiştirilen eşitleme tercihini eski ekranla yeniden açma.
        const mevcut = /** @type {{acik?: boolean, at?: number}} */ ((await depo.get([AYAR]))[AYAR]);
        if (mevcut?.acik !== true || mevcut.at !== ayarAni) {
          await tazele();
          setNotice('Eşitleme ayarı değişti. Güncel seçimi kontrol edin.', 'warn');
          return;
        }
        const at = Date.now();
        await depo.set({ [AYAR]: { acik: true, giriste: secim, at } });
        ayarAni = at;
        setNotice(secim ? 'Girişte dosya taraması açıldı.' : 'Girişte dosya taraması kapatıldı.');
      } catch {
        await tazele().catch(() => { giriste.checked = !secim; });
        setNotice('Girişte dosya taraması ayarı kaydedilemedi.', 'err');
      } finally { beklet(false); }
    });
    dugme.addEventListener('click', esitle);
    tazele().catch(() => setNotice('Eşitleme ayarı okunamadı. Ayarları yeniden açın.', 'err'));
    return el('div', { class: 'box', 'data-senkron': 'kutu' },
      el('label', { class: 'check' }, kutu, el('div', null, el('div', null, 'Legaluga Masaüstü ile eşitle'),
        el('div', { class: 'hint' }, `${UYARI} Açıkken arşivler klasör düzeninde indirilir ve bu klasöre kaydedilir. Kapatınca yeni yazı durur; klasördeki dosyalar silinmez.`))),
      el('label', { class: 'check' }, giriste, el('div', null, el('div', null, 'Girişte dosyaları çek'),
        el('div', { class: 'hint' }, 'UYAP’a girdiğinizde veya sekmeyi yeniden açtığınızda seçtiğiniz kapsam taranır. Sekme görünür ve hesabınız doğrulanmış olmalı. '
          + 'Son güncellemeden bu yana 15 dakika geçmediyse tarama atlanır. Dosya listesi bu bilgisayara şifresiz kaydedilir. Evrak içerikleri kendiliğinden indirilmez.'))),
      el('div', { class: 'row' }, dugme),
      durum,
      el('div', { class: 'hint' }, 'Chrome’da “İndirmeden önce her dosyanın nereye kaydedileceğini sor” seçeneği açıksa eşitleme her yazımda pencere açabilir; bu seçenek kapalıyken kullanın.'));
  }

  // Service worker'da kur() ile dolar; sayfalarda null kalır.
  let calisan = null;
  const api = Object.freeze({ KLASOR, DOSYA, AYAR, KAYIT, DURUM, AZAMI_BAYT, UYARI, olustur, sigdir, veriAdresi, goreliYol, arsivKlasoru, arsivYolu,
    kur, zipGonder, ayarKutusu, girisIzleyici,
    parcaYolu: async (job, ad) => (calisan ? calisan.parcaYolu(job, ad) : null),
    arsivBitti: async (fileKey, tamYol) => (calisan ? calisan.arsivBitti(fileKey, tamYol) : false) });
  if (typeof document === 'undefined' && globalThis.chrome?.downloads?.onChanged && globalThis.UHDStorage)
    calisan = kur({ chrome: globalThis.chrome, storage: globalThis.UHDStorage });
  globalThis.UHDMasaustuSenkron = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
