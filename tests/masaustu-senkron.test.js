const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/extension/masaustu-senkron.js');
const domTaklidi = require('./dom-taklidi.js');

// Bütün veriler sentetiktir: birim adları, dosya numaraları ve kişi adları gerçek değildir.
const ANAHTAR = '900001|2031/100|35', ANAHTAR2 = '900002|2031/200|15';
const kayit = (extra = {}) => ({ key: ANAHTAR, dosyaId: 'sentetik-kimlik', dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi',
  birimId: '900001', dosyaTur: 'Hukuk Dava Dosyası', dosyaTurKod: '35', durum: 'Açık', yargiTuruAdi: 'Hukuk', acilis: '15.01.2031',
  acilisTs: Date.UTC(2031, 0, 15), taraflar: 'Sentetik Müvekkil A.Ş. - Sentetik Karşı Taraf', vekil: 'Av. Sentetik Vekil',
  tcKimlikNo: '00000000000', not: 'özel not', ...extra });
const durusma = (extra = {}) => ({ id: 'd-1', key: ANAHTAR, dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi',
  dosyaTur: 'Hukuk Dava Dosyası', tarih: '2031-03-20', saat: '10:30', islem: 'Duruşma', sonuc: '', taraflar: 'Sentetik Müvekkil A.Ş.', ...extra });
const DUZEN = { v: 1, isIcra: false, avukat: 'Av. Sentetik Vekil', yargi: 'Hukuk', mahkeme: 'Sentetik 1. Asliye Hukuk Mahkemesi', esasNo: '2031/100' };
const ZIP_ADI = 'Sentetik 1. Asliye Hukuk Mahkemesi_2031-100_Evraklar.zip';
const ZIP_YOLU = `Legaluga-Senkron/arsivler/Sentetik 1. Asliye Hukuk Mahkemesi 2031-100/${ZIP_ADI}`;
const BLOB = 'blob:https://avukat.uyap.gov.tr/00000000-0000-4000-8000-000000000001';
const UYAP_SEKMESI = { id: 'ext', tab: { id: 3 }, frameId: 0, url: 'https://avukat.uyap.gov.tr/main/avukat/index.jsp', documentLifecycle: 'active' };
const AYARLAR_SAYFASI = { id: 'ext', url: 'chrome-extension://ext/options.html', documentLifecycle: 'active' };
const kopya = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const icerik = url => JSON.parse(Buffer.from(url.split(',')[1], 'base64').toString('utf8'));
async function bekleKadar(kosul, ad = 'koşul') {
  for (let i = 0; i < 500; i++) { if (await kosul()) return; await new Promise(resolve => setTimeout(resolve, 2)); }
  assert.fail(`${ad} gerçekleşmedi`);
}

// Service worker düzeneği: aracı deponun ve chrome.downloads'ın bu modülün kullandığı kadarı. Eşitleme dosyasının indirmesi
// kendiliğinden biter (jsonAdi ve jsonDurumu ile değiştirilebilir); arşiv indirmelerini test bitir() ile bitirir.
function duzenek({ yerel = {}, jsonAdi = '/Users/sentetik/Downloads/Legaluga-Senkron/legaluga-senkron.json', jsonDurumu = 'complete',
  sekmeAdresi = UYAP_SEKMESI.url, reddet = false } = {}) {
  const depo = kopya(yerel), cagrilar = [], ogeler = new Map(), dinle = { depo: [], indirme: [], ileti: [] };
  const ayar = { jsonAdi, jsonDurumu, sekmeAdresi, reddet };
  let sayac = 0;
  const yay = degisen => { for (const fn of dinle.depo) fn(degisen, 'local'); };
  const storage = { local: {
    get: async anahtar => Object.fromEntries((Array.isArray(anahtar) ? anahtar : [anahtar]).filter(k => k in depo).map(k => [k, kopya(depo[k])])),
    // Gerçek aracı gibi: dizin yalnız uhdIndexRev olarak duyurulur.
    set: async degerler => {
      const degisen = {};
      for (const [k, v] of Object.entries(kopya(degerler))) { depo[k] = v; degisen[k === 'uhdIndex' ? 'uhdIndexRev' : k] = { newValue: k === 'uhdIndex' ? 1 : v }; }
      yay(degisen);
    },
    remove: async k => { delete depo[k]; yay({ [k]: {} }); }
  } };
  const bitir = (id, state = 'complete', filename) => {
    const oge = ogeler.get(id);
    Object.assign(oge, { state, filename: filename ?? `/Users/sentetik/Downloads/${oge.istenen}` });
    for (const fn of dinle.indirme) fn({ id, state: { current: state } });
  };
  const chrome = {
    runtime: { id: 'ext', getURL: yol => `chrome-extension://ext/${yol}`, onMessage: { addListener: fn => dinle.ileti.push(fn) } },
    storage: { onChanged: { addListener: fn => dinle.depo.push(fn) } },
    tabs: { get: async id => ({ id, url: ayar.sekmeAdresi }) },
    downloads: {
      onChanged: { addListener: fn => dinle.indirme.push(fn) },
      download: async secenek => {
        if (ayar.reddet) throw new Error('Invalid filename');
        const id = ++sayac;
        cagrilar.push(['download', kopya(secenek)]);
        ogeler.set(id, { id, state: 'in_progress', filename: '', istenen: secenek.filename });
        if (secenek.filename === S.DOSYA) setImmediate(() => bitir(id, ayar.jsonDurumu, ayar.jsonAdi));
        return id;
      },
      search: async sorgu => [...ogeler.values()].filter(oge => oge.id === sorgu.id).map(kopya),
      erase: async sorgu => { cagrilar.push(['erase', kopya(sorgu)]); ogeler.delete(sorgu.id); return [sorgu.id]; }
    }
  };
  const calisan = S.kur({ chrome, storage, bekle: 5, sure: 300 });
  const ileti = (msg, sender) => new Promise(resolve => {
    const acik = dinle.ileti.map(fn => fn(msg, sender, resolve)).includes(true);
    if (!acik) resolve(undefined);
  });
  const indirmeler = ad => cagrilar.filter(c => c[0] === 'download' && (!ad || c[1].filename === ad)).map(c => c[1]);
  return { calisan, storage, depo, cagrilar, ayar, bitir, ileti, yay, indirmeler, yazilar: () => indirmeler(S.DOSYA), sonKimlik: () => sayac };
}
const ACIK = { uhdSenkronAyar: { acik: true, at: 1 } };
const VERI = { uhdIndex: { v: 2, updatedAt: Date.UTC(2031, 1, 1), records: [kayit()] }, uhdDurusmalar: { at: Date.UTC(2031, 1, 2), gun: '2031-02-02', list: [durusma()] } };

test('eşitleme dosyasına yalnız sözleşmedeki alanlar girer; taraf, vekil, kimlik ve not yazılmaz', () => {
  const veri = S.olustur({ index: { updatedAt: Date.UTC(2031, 1, 1), records: [kayit(), kayit(), kayit({ key: ANAHTAR2, dosyaNo: '2031/200', acilis: '', durum: 'Kapalı' }), { key: '' }, null] },
    durusmalar: { at: Date.UTC(2031, 1, 2), list: [durusma(), durusma({ id: 'd-2', saat: '00:00', islem: '' }), durusma({ id: 'd-3', saat: 'öğlen' }), durusma({ id: 'd-4', tarih: '20.03.2031' })] },
    arsivler: { dosyalar: { [ANAHTAR]: ['arsivler/Sentetik/a.zip', 'arsivler/Sentetik/a.zip', 'arsivler/../gizli.zip', '/etc/passwd', 'arsivler/Sentetik/not.txt'] } },
    now: Date.UTC(2031, 1, 3, 12) });
  assert.deepEqual(Object.keys(veri), ['bicim', 'surum', 'olusturuldu', 'dosyalar', 'durusmalar', 'durusmaGuncellendi', 'dosyaGuncellendi']);
  assert.deepEqual([veri.bicim, veri.surum, veri.olusturuldu], ['legaluga-senkron', 1, '2031-02-03T12:00:00.000Z']);
  assert.deepEqual([veri.dosyaGuncellendi, veri.durusmaGuncellendi], ['2031-02-01T00:00:00.000Z', '2031-02-02T00:00:00.000Z']);
  // Yinelenen ve anahtarsız kayıt girmez; açılış yyyy-aa-gg olur, metin tarihi yoksa zaman damgasından gelir.
  assert.deepEqual(veri.dosyalar, [
    { key: ANAHTAR, dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi', dosyaTur: 'Hukuk Dava Dosyası', durum: 'Açık',
      yargiTuruAdi: 'Hukuk', acilis: '2031-01-15', arsivler: ['arsivler/Sentetik/a.zip'] },
    { key: ANAHTAR2, dosyaNo: '2031/200', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi', dosyaTur: 'Hukuk Dava Dosyası', durum: 'Kapalı',
      yargiTuruAdi: 'Hukuk', acilis: '2031-01-15', arsivler: [] }]);
  // Saati olmayan duruşma (ayrıştırıcının 00:00'ı) boş saatle yazılır; tarihi geçersiz olan girmez.
  assert.deepEqual(veri.durusmalar.map(d => [d.id, d.saat, d.islem]), [['d-1', '10:30', 'Duruşma'], ['d-2', '', 'Duruşma'], ['d-3', '', 'Duruşma']]);
  assert.deepEqual(Object.keys(veri.durusmalar[0]), ['id', 'key', 'dosyaNo', 'birimAdi', 'dosyaTur', 'tarih', 'saat', 'islem', 'sonuc']);
  const json = JSON.stringify(veri);
  for (const gizli of ['Müvekkil', 'Karşı Taraf', 'Sentetik Vekil', '00000000000', 'özel not', 'sentetik-kimlik']) assert.ok(!json.includes(gizli), gizli);
  // Depo boşken de geçerli bir dosya çıkar.
  assert.deepEqual(S.olustur({ now: 1000 }), { bicim: 'legaluga-senkron', surum: 1, olusturuldu: '1970-01-01T00:00:01.000Z', dosyalar: [], durusmalar: [],
    durusmaGuncellendi: null, dosyaGuncellendi: null });
});

test('arşiv yolu eşitleme klasöründe kalır: üst klasöre çıkamaz, güvensiz ad eski indirmeye bırakılır', () => {
  assert.equal(S.arsivYolu(DUZEN, ZIP_ADI), ZIP_YOLU);
  assert.equal(S.arsivKlasoru({ mahkeme: '../../Sentetik: Mahkeme.', esasNo: '2031/7 ' }), '----Sentetik- Mahkeme. 2031-7');
  assert.equal(S.arsivKlasoru({}), 'Dosya');
  for (const ad of ['../a.zip', 'alt/a.zip', 'a.txt', 'a..zip', ' a.zip', 'CON.zip', 'x'.repeat(201) + '.zip', '', null])
    assert.equal(S.arsivYolu(DUZEN, ad), null, String(ad));
  for (const duzen of [null, {}, { mahkeme: 'Sentetik' }, { mahkeme: 1, esasNo: 2 }, []]) assert.equal(S.arsivYolu(duzen, ZIP_ADI), null);
  // Uzun adlar yol bütçesine sığdırılır; klasör adı en az 16 karakter kalır.
  const uzun = S.arsivYolu({ mahkeme: 'Sentetik '.repeat(30), esasNo: '2031/100' }, 'a'.repeat(120) + '.zip');
  assert.ok(uzun.length <= 180 && uzun.endsWith('.zip') && uzun.split('/').length === 4, uzun);
  // İndirme kaydındaki tam yoldan göreli yol.
  assert.equal(S.goreliYol(`/Users/sentetik/Downloads/${ZIP_YOLU}`), ZIP_YOLU.slice('Legaluga-Senkron/'.length));
  assert.equal(S.goreliYol('C:\\Users\\sentetik\\Downloads\\Legaluga-Senkron\\arsivler\\Sentetik 2031-1\\a (1).zip'), 'arsivler/Sentetik 2031-1/a (1).zip');
  for (const yol of ['/Users/sentetik/Downloads/a.zip', '/Users/sentetik/Downloads/Legaluga-Senkron/a.zip',
    '/Users/sentetik/Downloads/Legaluga-Senkron/arsivler/../a.zip', '/x/Legaluga-Senkron/arsivler/a/b.txt', '', null]) assert.equal(S.goreliYol(yol), null, String(yol));
});

test('6 MB sınırı aşılırsa önce arşivsiz ve duruşmasız kapalı dosyalar, sonra en uzak duruşmalar çıkar; sayılar yazılır', () => {
  const kucuk = S.olustur({ index: VERI.uhdIndex, durusmalar: VERI.uhdDurusmalar, now: 1000 });
  assert.equal(S.sigdir(kucuk).veri, kucuk);
  assert.ok(!('kisaltildi' in JSON.parse(S.sigdir(kucuk).json)));
  const records = Array.from({ length: 40 }, (_, i) => kayit({ key: `9${i}|2031/${i}|35`, dosyaNo: `2031/${i}`, durum: i % 2 ? 'Kapalı' : 'Açık' }));
  const veri = S.olustur({ index: { records }, arsivler: { dosyalar: { '939|2031/39|35': ['arsivler/Sentetik/a.zip'] } },
    durusmalar: { list: [durusma({ id: 'yakin', key: '937|2031/37|35', tarih: '2031-01-05' }), durusma({ id: 'uzak', key: '90|2031/0|35', tarih: '2039-01-05' })] }, now: 1000 });
  const sinir = 4000, { json, veri: kisa } = S.sigdir(veri, sinir);
  assert.ok(Buffer.byteLength(json) <= sinir);
  assert.deepEqual(kisa.kisaltildi, { dosya: 40 - kisa.dosyalar.length, durusma: 0 });
  assert.ok(kisa.dosyalar.length > 3 && kisa.dosyalar.length < 40);
  const kalan = new Set(kisa.dosyalar.map(d => d.key));
  // Arşivi ya da duruşması olan dosyalar (ikisi kapalı) kalır; çıkarılanlar önce kapalılardır.
  for (const key of ['939|2031/39|35', '937|2031/37|35', '90|2031/0|35']) assert.ok(kalan.has(key), key);
  assert.ok(kisa.dosyalar.filter(d => d.durum === 'Kapalı').length <= 2);
  // Sınır duruşmalara da yetmezse yakın tarihli olan kalır.
  const dar = S.sigdir(veri, 620).veri;
  assert.deepEqual([dar.durusmalar.map(d => d.id), dar.kisaltildi.durusma], [['yakin'], 1]);
});

test('eşitleme kapalıyken hiçbir şey yazılmaz', async () => {
  const d = duzenek({ yerel: VERI });
  assert.deepEqual(await d.calisan.yaz(true), { ok: false, kapali: true });
  await d.storage.local.set({ uhdDurusmalar: VERI.uhdDurusmalar });
  d.yay({ uhdProgress: { newValue: { running: false, final: true } } });
  await d.calisan.bosta();
  assert.deepEqual(await d.ileti({ type: 'uhd-senkron-simdi' }, AYARLAR_SAYFASI), { ok: false, kapali: true });
  assert.deepEqual(await d.ileti({ type: 'uhd-senkron-zip', fileKey: ANAHTAR, url: BLOB, name: ZIP_ADI, layout: DUZEN }, UYAP_SEKMESI), { ok: false });
  assert.equal(await d.calisan.parcaYolu({ klasorDuzeni: DUZEN }, ZIP_ADI), null);
  assert.deepEqual(d.cagrilar, []);
  assert.ok(!('uhdSenkronDurum' in d.depo));
});

test('dosya sabit ada, sormadan ve üzerine yazarak iner; indirme listesindeki satırı silinir, içerik değişmedikçe yeniden yazılmaz', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI } });
  const ilk = await d.calisan.yaz(false);
  assert.equal(ilk.ok, true);
  const [indirme] = d.yazilar();
  assert.deepEqual({ ...indirme, url: '' }, { url: '', filename: 'Legaluga-Senkron/legaluga-senkron.json', saveAs: false, conflictAction: 'overwrite' });
  assert.match(indirme.url, /^data:application\/json;base64,/);
  const veri = icerik(indirme.url);
  assert.deepEqual([veri.bicim, veri.surum, veri.dosyalar.length, veri.durusmalar.length], ['legaluga-senkron', 1, 1, 1]);
  assert.equal(veri.dosyalar[0].birimAdi, 'Sentetik 1. Asliye Hukuk Mahkemesi', 'Türkçe karakterler UTF-8 olarak korunur');
  assert.deepEqual(d.cagrilar.filter(c => c[0] === 'erase'), [['erase', { id: 1 }]]);
  const durum = d.depo.uhdSenkronDurum;
  assert.deepEqual([durum.dosya, durum.durusma, durum.arsiv, durum.hata, durum.bayt], [1, 1, 0, '', Buffer.byteLength(JSON.stringify(veri))]);
  // Aynı içerik: tetikleyici yeniden yazdırmaz, "Şimdi eşitle" yazdırır.
  assert.equal((await d.calisan.yaz(false)).ayni, true);
  await d.storage.local.set({ uhdDurusmalar: VERI.uhdDurusmalar });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 1);
  assert.equal((await d.ileti({ type: 'uhd-senkron-simdi' }, AYARLAR_SAYFASI)).ok, true);
  assert.equal(d.yazilar().length, 2);
  // Yabancı gönderici ve UYAP dışı sekme "Şimdi eşitle" diyemez.
  assert.deepEqual(await d.ileti({ type: 'uhd-senkron-simdi' }, { ...AYARLAR_SAYFASI, id: 'baska' }), { ok: false });
  assert.deepEqual(await d.ileti({ type: 'uhd-senkron-simdi' }, { ...UYAP_SEKMESI, url: 'https://ornek.invalid/' }), { ok: false });
  assert.equal(await d.ileti({ type: 'baska-ileti' }, AYARLAR_SAYFASI), undefined);
  assert.equal(d.yazilar().length, 2);
});

test('yalnız evrak ya da tek seferlik savcılık taraması bitince liste yazılır ama genel tarama bitti denmez', async () => {
  for (const [ek, beklenen] of [[{}, 'bitti'], [{ yalnizEvrak: true }, ''], [{ cbsScope: { ilKodu: 6 } }, '']]) {
    const uhdProgress = { running: false, final: true, endedAt: 1, ...ek };
    const d = duzenek({ yerel: { ...ACIK, ...VERI, uhdProgress } });
    d.yay({ uhdProgress: { newValue: uhdProgress } });
    await d.calisan.bosta();
    assert.equal(d.yazilar().length, 1);
    assert.equal(icerik(d.yazilar()[0].url).tarama, beklenen);
  }
});

test('tarama bitince ve duruşma listesi kaydedilince dosya bir kez yazılır; tarama sürerken dizin ara kayıtları yazdırmaz', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI, uhdJob: { id: 'tarama' } } });
  // Tarama sürerken yalnız dizin değişti: yazılmaz.
  await d.storage.local.set({ uhdIndex: { ...VERI.uhdIndex, records: [kayit(), kayit({ key: ANAHTAR2, dosyaNo: '2031/200' })] } });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 0);
  // Tarama bitti: art arda gelen değişiklikler tek yazıda toplanır.
  await d.storage.local.remove('uhdJob');
  d.yay({ uhdProgress: { newValue: { running: true, final: false } } });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 0);
  d.yay({ uhdProgress: { newValue: { running: false, final: true } }, uhdIndexRev: { newValue: 2 } });
  d.yay({ uhdIndexRev: { newValue: 3 } });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 1);
  assert.equal(icerik(d.yazilar()[0].url).dosyalar.length, 2);
  // Duruşma listesi kaydedildi.
  await d.storage.local.set({ uhdDurusmalar: { at: Date.UTC(2031, 1, 5), list: [durusma(), durusma({ id: 'd-9', tarih: '2031-04-01' })] } });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 2);
  assert.deepEqual(icerik(d.yazilar()[1].url).durusmalar.map(x => x.id), ['d-1', 'd-9']);
  // Tarama dışında dizin değişikliği de (ör. elle güncelleme) yazdırır.
  await d.storage.local.set({ uhdIndex: { ...VERI.uhdIndex, records: [kayit({ durum: 'Kapalı' })] } });
  await d.calisan.bosta();
  assert.equal(d.yazilar().length, 3);
});

test('dosya beklenen adla kaydedilemezse hata kaydedilir ve sonraki tetikleyici yeniden dener', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI }, jsonAdi: '/Users/sentetik/Downloads/Legaluga-Senkron/legaluga-senkron (1).json' });
  const sonuc = await d.calisan.yaz(false);
  assert.equal(sonuc.ok, false);
  assert.match(d.depo.uhdSenkronDurum.hata, /beklenen adla kaydedilemedi/);
  assert.equal(d.depo.uhdSenkronDurum.ozet, '');
  d.ayar.jsonAdi = 'C:\\Users\\sentetik\\Downloads\\Legaluga-Senkron\\legaluga-senkron.json';
  assert.equal((await d.calisan.yaz(false)).ok, true, 'hatalı yazıdan sonra aynı içerik yeniden yazılır');
  assert.equal(d.depo.uhdSenkronDurum.hata, '');
  // İndirme yarıda kesilirse ya da Chrome yolu reddederse de hata kaydı düşer; istisna dışarı sızmaz.
  d.ayar.jsonDurumu = 'interrupted';
  assert.match((await d.calisan.yaz(true)).durum.hata, /yazılamadı/);
  d.ayar.reddet = true;
  assert.match((await d.calisan.yaz(true)).durum.hata, /yazılamadı/);
});

test('tek arşiv eşitleme klasörüne iner; bitince yolu dosyanın kaydına ve eşitleme dosyasına girer', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI } });
  const istek = { type: 'uhd-senkron-zip', fileKey: ANAHTAR, url: BLOB, name: ZIP_ADI, layout: { mahkeme: DUZEN.mahkeme, esasNo: DUZEN.esasNo } };
  assert.deepEqual(await d.ileti(istek, UYAP_SEKMESI), { ok: true });
  assert.deepEqual(d.indirmeler(ZIP_YOLU), [{ url: BLOB, filename: ZIP_YOLU, saveAs: false, conflictAction: 'overwrite' }]);
  const kimlik = d.sonKimlik();
  assert.deepEqual(d.depo.uhdSenkronArsiv.bekleyen[kimlik].key, ANAHTAR);
  await d.calisan.bosta();
  assert.deepEqual(icerik(d.yazilar().at(-1).url).dosyalar[0].arsivler, [], 'inmekte olan arşiv listeye girmez');
  d.bitir(kimlik);
  const goreli = ZIP_YOLU.slice('Legaluga-Senkron/'.length);
  await bekleKadar(() => d.yazilar().length > 1 && icerik(d.yazilar().at(-1).url).dosyalar[0].arsivler.length === 1, 'arşiv yolunun yazılması');
  assert.deepEqual(d.depo.uhdSenkronArsiv, { v: 1, dosyalar: { [ANAHTAR]: [goreli] }, bekleyen: {} });
  assert.deepEqual(icerik(d.yazilar().at(-1).url).dosyalar[0].arsivler, [goreli]);
  assert.equal(d.depo.uhdSenkronDurum.arsiv, 1);
  // Aynı arşiv yeniden inince yol yinelenmez.
  assert.deepEqual(await d.ileti(istek, UYAP_SEKMESI), { ok: true });
  d.bitir(d.sonKimlik());
  await bekleKadar(() => Object.keys(d.depo.uhdSenkronArsiv.bekleyen).length === 0, 'ikinci indirmenin kapanması');
  assert.deepEqual(d.depo.uhdSenkronArsiv.dosyalar[ANAHTAR], [goreli]);
  // Yarıda kesilen indirme listeye girmez; bekleyen kaydı silinir.
  assert.deepEqual(await d.ileti({ ...istek, fileKey: ANAHTAR2 }, UYAP_SEKMESI), { ok: true });
  d.bitir(d.sonKimlik(), 'interrupted', '');
  await bekleKadar(() => Object.keys(d.depo.uhdSenkronArsiv.bekleyen).length === 0, 'kesilen indirmenin kapanması');
  assert.ok(!(ANAHTAR2 in d.depo.uhdSenkronArsiv.dosyalar));
});

test('arsivler listesine Chrome\'un diske yazdığı son ad girer: " (1)" eki alan arşiv istenen adla değil, biten adla kaydedilir', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI, uhdIndex: { ...VERI.uhdIndex, records: [kayit(), kayit({ key: ANAHTAR2, dosyaNo: '2031/200' })] } } });
  const istek = { type: 'uhd-senkron-zip', fileKey: ANAHTAR, url: BLOB, name: ZIP_ADI, layout: { mahkeme: DUZEN.mahkeme, esasNo: DUZEN.esasNo } };
  const ekli = ZIP_YOLU.slice('Legaluga-Senkron/'.length).replace(/\.zip$/, ' (1).zip');
  const arsivler = anahtar => icerik(d.yazilar().at(-1).url).dosyalar.find(x => x.key === anahtar).arsivler;
  // Tek ZIP: Chrome indirmeyi başka adla bitirirse (aynı ad kilitliyse ya da başka bir ayar ek koyduysa) kayıt o adı taşır.
  assert.deepEqual(await d.ileti(istek, UYAP_SEKMESI), { ok: true });
  d.bitir(d.sonKimlik(), 'complete', `/Users/sentetik/Downloads/Legaluga-Senkron/${ekli}`);
  await bekleKadar(() => d.yazilar().length > 0 && arsivler(ANAHTAR).length === 1, 'ekli adın yazılması');
  assert.deepEqual(arsivler(ANAHTAR), [ekli]);
  assert.equal(JSON.stringify(d.depo.uhdSenkronArsiv).includes(ZIP_ADI), false, 'istenen ad kayda girmez');
  // Toplu indirme parçası: alıcı Chrome'un verdiği tam yolu bildirir (Windows'ta ters bölüyle).
  const parca = 'arsivler/Sentetik 1. Asliye Hukuk Mahkemesi 2031-100/Sentetik_2031-100_Parça_0001_12345678 (1).zip';
  assert.equal(await d.calisan.arsivBitti(ANAHTAR, 'C:\\Users\\sentetik\\Downloads\\Legaluga-Senkron\\' + parca.replace(/\//g, '\\')), true);
  await bekleKadar(() => arsivler(ANAHTAR).length === 2, 'parça adının yazılması');
  assert.deepEqual(arsivler(ANAHTAR), [ekli, parca]);
  // Chrome arşivi eşitleme klasörünün dışına kaydettiyse (ör. adı başka bir eklenti değiştirdi) yol listeye girmez.
  assert.deepEqual(await d.ileti({ ...istek, fileKey: ANAHTAR2 }, UYAP_SEKMESI), { ok: true });
  d.bitir(d.sonKimlik(), 'complete', '/Users/sentetik/Downloads/baska-ad.zip');
  await bekleKadar(() => Object.keys(d.depo.uhdSenkronArsiv.bekleyen).length === 0, 'klasör dışı indirmenin kapanması');
  await d.calisan.bosta();
  assert.deepEqual(arsivler(ANAHTAR2), []);
});

test('arşiv isteği yalnız UYAP üst çerçevesinden, UYAP blob adresi ve güvenli adla kabul edilir', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI } });
  const istek = { type: 'uhd-senkron-zip', fileKey: ANAHTAR, url: BLOB, name: ZIP_ADI, layout: DUZEN };
  const redler = [
    [istek, { ...UYAP_SEKMESI, id: 'baska-eklenti' }], [istek, { ...UYAP_SEKMESI, frameId: 4 }], [istek, { ...UYAP_SEKMESI, url: 'https://ornek.invalid/' }],
    [istek, AYARLAR_SAYFASI], [istek, { ...UYAP_SEKMESI, documentLifecycle: 'prerender' }],
    [{ ...istek, url: 'https://ornek.invalid/a.zip' }, UYAP_SEKMESI], [{ ...istek, url: 'blob:https://ornek.invalid/00000000-0000-4000-8000-000000000001' }, UYAP_SEKMESI],
    [{ ...istek, name: '../../a.zip' }, UYAP_SEKMESI], [{ ...istek, name: 'a.exe' }, UYAP_SEKMESI], [{ ...istek, layout: null }, UYAP_SEKMESI],
    [{ ...istek, fileKey: '' }, UYAP_SEKMESI]];
  for (const [msg, sender] of redler) assert.deepEqual(await d.ileti(msg, sender), { ok: false });
  // Sekme bu arada UYAP'tan ayrıldıysa indirme başlamaz; Chrome yolu reddederse içerik betiği eski yola döner.
  d.ayar.sekmeAdresi = 'https://ornek.invalid/';
  assert.deepEqual(await d.ileti(istek, UYAP_SEKMESI), { ok: false });
  d.ayar.sekmeAdresi = UYAP_SEKMESI.url; d.ayar.reddet = true;
  assert.deepEqual(await d.ileti(istek, UYAP_SEKMESI), { ok: false });
  assert.deepEqual(d.indirmeler(), []);
});

test('parçalı indirme: klasör düzenindeki planın parçası eşitleme klasörüne yönlenir, biten parçanın yolu kaydedilir', async () => {
  const d = duzenek({ yerel: { ...ACIK, ...VERI } });
  assert.equal(await d.calisan.parcaYolu({ klasorDuzeni: DUZEN }, ZIP_ADI), ZIP_YOLU);
  assert.equal(await d.calisan.parcaYolu({ klasorDuzeni: null }, ZIP_ADI), null, 'düz arşiv eşitleme klasörüne girmez');
  assert.equal(await d.calisan.parcaYolu({ klasorDuzeni: DUZEN }, '../a.zip'), null);
  assert.equal(await d.calisan.arsivBitti(ANAHTAR, 'C:\\Users\\sentetik\\Downloads\\Legaluga-Senkron\\arsivler\\Sentetik 2031-100\\Parça 1 (1).zip'), true);
  assert.equal(await d.calisan.arsivBitti(ANAHTAR, '/Users/sentetik/Downloads/Legaluga-Senkron/arsivler/Sentetik 2031-100/Parça 2.zip'), true);
  assert.equal(await d.calisan.arsivBitti(ANAHTAR, '/Users/sentetik/Downloads/UYAP/Parça 3.zip'), false, 'eşitleme klasörü dışındaki parça kaydedilmez');
  assert.equal(await d.calisan.arsivBitti('', '/Users/sentetik/Downloads/Legaluga-Senkron/arsivler/Sentetik/a.zip'), false);
  assert.deepEqual(d.depo.uhdSenkronArsiv.dosyalar[ANAHTAR], ['arsivler/Sentetik 2031-100/Parça 1 (1).zip', 'arsivler/Sentetik 2031-100/Parça 2.zip']);
  await d.calisan.bosta();
  assert.equal(icerik(d.yazilar().at(-1).url).dosyalar[0].arsivler.length, 2);
  // Sayfalarda (service worker dışında) modülün kendi kısayolları iş yapmaz.
  assert.equal(await S.parcaYolu({ klasorDuzeni: DUZEN }, ZIP_ADI), null);
  assert.equal(await S.arsivBitti(ANAHTAR, `/Users/sentetik/Downloads/${ZIP_YOLU}`), false);
});

// Ayarlar kutusu ve içerik betiği yardımcıları sayfanın chrome nesnesini kullanır.
function sayfa(t, { yerel = {}, yanit = { ok: true }, onay = true } = {}) {
  const depo = kopya(yerel), iletiler = [], bildirimler = [], onaylar = [];
  globalThis.chrome = {
    storage: { local: { get: async anahtarlar => Object.fromEntries(anahtarlar.filter(k => k in depo).map(k => [k, kopya(depo[k])])),
      set: async degerler => { Object.assign(depo, kopya(degerler)); } } },
    runtime: { sendMessage: async msg => { iletiler.push(kopya(msg)); if (yanit instanceof Error) throw yanit; return yanit; } }
  };
  t.after(() => { delete globalThis.chrome; });
  const document = {}, { Node, all } = domTaklidi();
  domTaklidi.tarayiciEkleri(Node, all, document);
  const el = (tag, attrs, ...kids) => { const node = new Node(tag, attrs, document); node.append(...kids); return node; };
  const kutu = () => S.ayarKutusu({ el, root: el('div'), onayIste: async (_, secenek) => { onaylar.push(secenek); return onay; },
    setNotice: (text, kind) => bildirimler.push([text, kind]), fmtDate: ms => `tarih:${ms}`, fmtNum: String });
  return { depo, iletiler, bildirimler, onaylar, kutu, tik: () => new Promise(resolve => setImmediate(resolve)) };
}

test('ayar varsayılan kapalıdır; açarken şifresiz kopya uyarısı onaylatılır, onaylanmazsa açılmaz', async t => {
  const s = sayfa(t, { onay: false }), kutu = s.kutu();
  await s.tik();
  const acik = kutu.querySelector('[data-senkron="acik"]'), simdi = kutu.querySelector('[data-senkron="simdi"]'), durum = kutu.querySelector('[data-senkron="durum"]');
  assert.deepEqual([acik.checked, simdi.disabled, durum.textContent], [false, true, 'Eşitleme kapalı.']);
  assert.ok(kutu.textContent.includes('Legaluga Masaüstü ile eşitle') && kutu.textContent.includes(S.UYARI));
  await acik.click();
  assert.equal(s.onaylar.length, 1);
  assert.ok(s.onaylar[0].ileti.startsWith('Dosya künyeleri, duruşma tarihleri ve indirdiğiniz arşivler İndirilenler/Legaluga-Senkron klasörüne şifresiz kopyalanır.'));
  assert.deepEqual([acik.checked, s.depo.uhdSenkronAyar, s.iletiler.length], [false, undefined, 0]);
});

test('onaylanınca ayar kaydedilir ve ilk eşitleme istenir; kapatınca yazı durur, dosyaların silinmediği söylenir', async t => {
  const s = sayfa(t), kutu = s.kutu();
  await s.tik();
  const acik = kutu.querySelector('[data-senkron="acik"]'), simdi = kutu.querySelector('[data-senkron="simdi"]'), durum = kutu.querySelector('[data-senkron="durum"]');
  await acik.click();
  assert.equal(s.depo.uhdSenkronAyar.acik, true);
  assert.deepEqual(s.iletiler, [{ type: 'uhd-senkron-simdi' }]);
  assert.deepEqual([acik.checked, simdi.disabled, durum.textContent], [true, false, 'Henüz eşitlenmedi.']);
  assert.deepEqual(s.bildirimler.at(-1), ['Eşitleme dosyası İndirilenler/Legaluga-Senkron klasörüne yazıldı.', undefined]);
  // "Şimdi eşitle" son durumu gösterir.
  s.depo.uhdSenkronDurum = { at: 5000, dosya: 12, durusma: 3, arsiv: 2, hata: '' };
  await simdi.click();
  assert.equal(s.iletiler.length, 2);
  assert.equal(durum.textContent, 'Son eşitleme: tarih:5000 · 12 dosya, 3 duruşma, 2 arşiv');
  await acik.click();
  assert.equal(s.depo.uhdSenkronAyar.acik, false);
  assert.equal(s.iletiler.length, 2, 'kapatınca eşitleme istenmez');
  assert.equal(simdi.disabled, true);
  assert.deepEqual(s.bildirimler.at(-1), ['Eşitleme kapatıldı. Legaluga-Senkron klasöründeki dosyalar silinmedi.', undefined]);
});

test('eşitleme başarısızsa neden gösterilir; içerik betiği arşiv isteğinde yalnız klasör adının iki alanını gönderir', async t => {
  const hata = 'Eşitleme dosyası İndirilenler klasörüne yazılamadı.';
  const s = sayfa(t, { yerel: { uhdSenkronAyar: { acik: true, at: 1 }, uhdSenkronDurum: { at: 9, hata } }, yanit: { ok: false, durum: { hata } } }), kutu = s.kutu();
  await s.tik();
  assert.equal(kutu.querySelector('[data-senkron="durum"]').textContent, `Son eşitleme başarısız: ${hata}`);
  await kutu.querySelector('[data-senkron="simdi"]').click();
  assert.deepEqual(s.bildirimler.at(-1), [hata, 'err']);
  // Klasör düzenindeki avukat adı gibi alanlar iletiye girmez.
  assert.equal(await S.zipGonder(ANAHTAR, BLOB, ZIP_ADI, DUZEN), false);
  assert.deepEqual(s.iletiler.at(-1), { type: 'uhd-senkron-zip', fileKey: ANAHTAR, url: BLOB, name: ZIP_ADI, layout: { mahkeme: DUZEN.mahkeme, esasNo: DUZEN.esasNo } });
  globalThis.chrome.runtime.sendMessage = async () => ({ ok: true });
  assert.equal(await S.zipGonder(ANAHTAR, BLOB, ZIP_ADI, DUZEN), true);
  globalThis.chrome.runtime.sendMessage = async () => { throw new Error('Extension context invalidated.'); };
  assert.equal(await S.zipGonder(ANAHTAR, BLOB, ZIP_ADI, DUZEN), false);
});

test('girişte tarama: az önceki genel güncelleme yeniden başlatmaz, yalnız evrak taraması güncelleme sayılmaz', async () => {
  for (const [ek, beklenen] of [[{}, 0], [{ yalnizEvrak: true }, 1]]) {
    const uhdProgress = { running: false, final: true, endedAt: Date.now(), ...ek }, yerel = { uhdSenkronAyar: { acik: true, giriste: true }, uhdPrefs: {}, uhdProgress };
    const eskiChrome = globalThis.chrome, eskiDepo = globalThis.UHDStorage;
    let baslayan = 0, is;
    globalThis.chrome = { storage: { onChanged: { addListener() {} }, local: { get: async () => kopya(yerel) } } };
    globalThis.UHDStorage = { indexMeta: async () => ({ meta: { updatedAt: 1 } }) };
    try {
      const izle = S.girisIzleyici({ hazir: () => true, mesgul: () => false, isVar: () => false, korumada: async () => false, kurulumGerekli: () => false, canli: () => false,
        baslat: async izin => { if (izin({ ...yerel, uhdIndex: { updatedAt: 1 } })) baslayan++; }, planla: fn => { is = fn(); } });
      izle.uyandir(1); izle.yokla(1, 'hesap');
      await is;
    } finally { globalThis.chrome = eskiChrome; globalThis.UHDStorage = eskiDepo; }
    assert.equal(baslayan, beklenen);
  }
});
