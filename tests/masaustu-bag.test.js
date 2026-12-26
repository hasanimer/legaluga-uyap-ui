const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createHmac } = require('node:crypto');
vm.runInThisContext(require('./common-taklidi.js').commonKaynagi(), { filename: 'common.js' });
const S = require('../src/extension/masaustu-senkron.js');
const domTaklidi = require('./dom-taklidi.js');
// Masaüstü uygulamasının deposundaki dosyayla birebir aynıdır; iki tarafın imzası ve hesap izi buradan karşılaştırılır.
const SOZLESME = require('./senkron-sozlesme.json');

// Bütün veriler sentetiktir: birim adları, dosya numaraları ve kişi adları gerçek değildir.
const { durusmaBirlestir } = globalThis.UHD;
const ANAHTAR = '900001|2031/100|35', GUN = 86400000, SIMDI = Date.UTC(2031, 1, 10, 9), AD = 'Örnek Çınar Şığın';
const BELIRTEC = 'ab'.repeat(32), KOPRU = 'http://127.0.0.1:47822';
const AYARLAR_SAYFASI = { id: 'ext', url: 'chrome-extension://ext/options.html', documentLifecycle: 'active' };
const UYAP_SEKMESI = { id: 'ext', tab: { id: 3 }, frameId: 0, url: 'https://avukat.uyap.gov.tr/main/avukat/index.jsp', documentLifecycle: 'active' };
const kopya = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const durusma = (extra = {}) => ({ id: 'd-1', key: ANAHTAR, dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi',
  dosyaTur: 'Hukuk Dava Dosyası', tarih: '2031-03-20', saat: '10:30', islem: 'Duruşma', sonuc: '', ...extra });
const VERI = { uhdSenkronAyar: { acik: true, at: 1 },
  uhdIndex: { v: 2, updatedAt: SIMDI - GUN, records: [{ key: ANAHTAR, dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi', durum: 'Açık',
    taraflar: 'Sentetik Müvekkil A.Ş.', tcKimlikNo: '00000000000' }] },
  uhdDurusmalar: { at: SIMDI - GUN, gun: 60, list: [durusma({ taraflar: ['Sentetik Müvekkil A.Ş.'] })] } };
const BAG = { at: 1, belirtec: BELIRTEC, tuz: SOZLESME.tuz };
const hmac = (tuz, ileti) => createHmac('sha256', Buffer.from(tuz, 'hex')).update(ileti, 'utf8').digest('hex');

// Masaüstü köprüsünün taklidi: sözleşmedeki istek ve yanıtların bu modülün kullandığı kadarı.
function kopruTaklidi(ek = {}) {
  const k = { istekler: [], acik: true, kod: '123456', bag: BAG, esitle: { hesap: 'ayni', veri: null, masaustu: null }, ...ek };
  const yanitla = (yol, govde, yetki) => {
    if (yol === '/merhaba') return { ok: true, surum: 1, yanit: hmac(k.bag.tuz, 'merhaba|' + govde.soru) };
    if (yol === '/eslestir') return govde.kod === k.kod ? { ok: true, belirtec: k.bag.belirtec, tuz: k.bag.tuz } : { ok: false, kod: 'kod' };
    if (yetki !== `Bearer ${k.bag.belirtec}`) return { ok: false, kod: 'eslesme' };
    return yol === '/esitle' ? { ok: true, ...k.esitle } : { ok: true };
  };
  k.getir = async (adres, secenek) => {
    const { pathname } = new URL(adres), govde = JSON.parse(secenek.body), yetki = secenek.headers.Authorization || '';
    k.istekler.push({ adres, yol: pathname, govde, yetki, secenek });
    if (!k.acik) throw new TypeError('Failed to fetch');
    return { json: async () => k.yanit?.[pathname] ?? yanitla(pathname, govde, yetki) };
  };
  k.yollar = () => k.istekler.map(i => i.yol);
  return k;
}
// Service worker düzeneği: aracı deponun, Chrome izinlerinin ve indirmenin bu bağlantının kullandığı kadarı.
function duzenek({ yerel = VERI, bag = BAG, hesap = { hesap: 'yuva-a', ad: AD }, izin = true, kopru = kopruTaklidi() } = {}) {
  const depo = kopya(yerel), dinle = { depo: [], ileti: [], indirme: [] }, indirilen = [], izinIstegi = [];
  const d = { depo, kopru, bag: kopya(bag), hesap, izin, saat: SIMDI, indirilen, izinIstegi, yazmaHesabi: [] };
  const yay = degisen => { for (const fn of dinle.depo) fn(degisen, 'local'); };
  const local = {
    get: async anahtar => Object.fromEntries([anahtar].flat().filter(k => k in depo).map(k => [k, kopya(depo[k])])),
    set: async degerler => { Object.assign(depo, kopya(degerler)); yay(Object.fromEntries(Object.entries(kopya(degerler)).map(([k, v]) => [k, { newValue: v }]))); },
    remove: async k => { delete depo[k]; yay({ [k]: {} }); }
  };
  const storage = { local, masaustu: {
    bag: async () => kopya(d.bag), bagYaz: async v => { d.bag = kopya(v); if (!v) await local.remove('uhdMasaustuDurusma'); },
    hesap: async () => (typeof d.hesap === 'function' ? d.hesap() : d.hesap),
    yaz: async (degerler, sahip) => { d.yazmaHesabi.push(sahip); await local.set(degerler); }
  } };
  const chrome = {
    runtime: { id: 'ext', getURL: yol => `chrome-extension://ext/${yol}`, onMessage: { addListener: fn => dinle.ileti.push(fn) } },
    storage: { onChanged: { addListener: fn => dinle.depo.push(fn) } },
    permissions: { contains: async () => d.izin, request: async istek => { izinIstegi.push(kopya(istek)); return d.izin; } },
    downloads: { onChanged: { addListener: fn => dinle.indirme.push(fn) }, erase: async () => [],
      download: async s => { indirilen.push(JSON.parse(Buffer.from(s.url.split(',')[1], 'base64').toString('utf8'))); return indirilen.length; },
      search: async ({ id }) => [{ id, state: 'complete', filename: '/Users/sentetik/Downloads/Legaluga-Senkron/legaluga-senkron.json' }] }
  };
  d.calisan = S.kur({ chrome, storage, bekle: 5, sure: 300, simdi: () => d.saat, getir: kopru.getir });
  d.storage = storage;
  d.ileti = (msg, sender = AYARLAR_SAYFASI) => new Promise(resolve => {
    if (!dinle.ileti.map(fn => fn(msg, sender, resolve)).includes(true)) resolve(undefined);
  });
  return d;
}

test('imza ve hesap izi masaüstüyle aynı sonucu verir; adı eksik hesabın izi yoktur', async () => {
  for (const { ad, iz } of SOZLESME.hesapIzleri) assert.equal(await S.hesapIzi(SOZLESME.tuz, ad), iz, ad || 'boş ad');
  assert.equal(await S.imza(SOZLESME.tuz, 'merhaba|' + SOZLESME.merhaba.soru), SOZLESME.merhaba.yanit);
});

test('kodla bağlanınca Chrome izni istenir, anahtar kaydedilir ve ilk liste doğrudan masaüstüne gider', async () => {
  const d = duzenek({ bag: null });
  assert.deepEqual(await d.ileti({ type: 'uhd-masaustu-durum' }), { ok: true, bagli: false });
  const yanit = await d.ileti({ type: 'uhd-masaustu-bagla', kod: '123456' });
  assert.equal(yanit.ok, true);
  assert.deepEqual(d.izinIstegi, [{ origins: ['http://127.0.0.1/*'] }]);
  assert.deepEqual(d.bag, { at: SIMDI, belirtec: BELIRTEC, tuz: SOZLESME.tuz });
  assert.equal(JSON.stringify(yanit).includes(BELIRTEC), false, 'anahtar sayfaya dönmez');
  assert.deepEqual(d.kopru.yollar(), ['/eslestir', '/merhaba', '/esitle']);
  assert.deepEqual([d.kopru.istekler[0].yetki, d.kopru.istekler[1].yetki, d.kopru.istekler[2].yetki], ['', '', `Bearer ${BELIRTEC}`]);
  for (const { adres, secenek } of d.kopru.istekler) {
    assert.ok(adres.startsWith(KOPRU + '/'), 'yalnız bu bilgisayardaki adres');
    assert.deepEqual([secenek.method, secenek.credentials, secenek.redirect, secenek.cache], ['POST', 'omit', 'error', 'no-store']);
  }
  const { govde } = d.kopru.istekler[2], json = JSON.stringify(govde);
  assert.deepEqual([govde.surum, govde.veri.bicim, govde.veri.dosyalar.length, govde.veri.durusmalar.length], [1, 'legaluga-senkron', 1, 1]);
  assert.equal(govde.veri.hesap, await S.hesapIzi(SOZLESME.tuz, AD));
  for (const gizli of ['Müvekkil', '00000000000', 'Çınar', 'ÇINAR']) assert.equal(json.includes(gizli), false, gizli);
  assert.deepEqual(d.indirilen, [], 'bağlıyken İndirilenler klasörüne yazılmaz');
  assert.deepEqual([d.depo.uhdSenkronDurum.yol, d.depo.uhdSenkronDurum.hesap], ['kopru', 'ayni']);
  assert.deepEqual(await d.ileti({ type: 'uhd-masaustu-durum' }), { ok: true, bagli: true });
});

test('yanlış kod, verilmeyen izin, kapalı uygulama ve yabancı gönderici bağlantı kurmaz', async () => {
  const yanlis = duzenek({ bag: null });
  assert.match((await yanlis.ileti({ type: 'uhd-masaustu-bagla', kod: '654321' })).hata, /^Kod yanlış/);
  assert.match((await yanlis.ileti({ type: 'uhd-masaustu-bagla', kod: '12 34' })).hata, /^Kod yanlış/);
  assert.equal(yanlis.kopru.istekler.length, 1, 'biçimi bozuk kod gönderilmez');
  const izinsiz = duzenek({ bag: null, izin: false });
  assert.match((await izinsiz.ileti({ type: 'uhd-masaustu-bagla', kod: '123456' })).hata, /izni verilmediği/);
  assert.deepEqual(izinsiz.kopru.istekler, []);
  const kapali = duzenek({ bag: null, kopru: kopruTaklidi({ acik: false }) });
  assert.match((await kapali.ileti({ type: 'uhd-masaustu-bagla', kod: '123456' })).hata, /ulaşılamadı/);
  const bozuk = duzenek({ bag: null, kopru: kopruTaklidi({ yanit: { '/eslestir': { ok: true, belirtec: 'x', tuz: 'y' } } }) });
  assert.match((await bozuk.ileti({ type: 'uhd-masaustu-bagla', kod: '123456' })).hata, /güncelleyip/);
  const yabanci = duzenek({ bag: null });
  for (const gonderen of [{ ...AYARLAR_SAYFASI, id: 'baska' }, { ...UYAP_SEKMESI, url: 'https://ornek.invalid/' }, { ...UYAP_SEKMESI, frameId: 2 }])
    assert.deepEqual(await yabanci.ileti({ type: 'uhd-masaustu-bagla', kod: '123456' }, gonderen), { ok: false });
  for (const d of [yanlis, izinsiz, kapali, bozuk, yabanci]) assert.equal(d.bag, null);
});

test('bağlantı anahtarını bildiğini kanıtlamayan programa ne anahtar ne liste gider; liste klasöre yazılır', async () => {
  const d = duzenek({ kopru: kopruTaklidi({ yanit: { '/merhaba': { ok: true, surum: 1, yanit: '0'.repeat(64) } } }) });
  const sonuc = await d.calisan.yaz(false);
  assert.equal(sonuc.ok, true);
  assert.deepEqual(d.kopru.yollar(), ['/merhaba']);
  assert.equal(JSON.stringify(d.kopru.istekler).includes(BELIRTEC), false);
  assert.equal(d.indirilen.length, 1);
  assert.equal(d.depo.uhdSenkronDurum.baglanti, 'kopuk');
});

test('uygulama kapalıyken, izin kaldırılınca ve bağlantı tanınmayınca liste kaybolmaz: klasöre bir kez yazılır, nedeni kaydedilir', async () => {
  for (const [baglanti, kur] of [['kapali', d => { d.kopru.acik = false; }], ['izin', d => { d.izin = false; }],
    ['kopuk', d => { d.kopru.yanit = { '/esitle': { ok: false, kod: 'eslesme' } }; }], ['hata', d => { d.kopru.yanit = { '/esitle': { ok: false, kod: 'ic' } }; }]]) {
    const d = duzenek();
    kur(d);
    assert.equal((await d.calisan.yaz(false)).ok, true, baglanti);
    assert.equal(d.depo.uhdSenkronDurum.baglanti, baglanti);
    assert.equal((await d.calisan.yaz(false)).ayni, true);
    assert.equal(d.indirilen.length, 1, `${baglanti}: aynı içerik yeniden yazılmaz`);
    // Uygulama dönünce doğrudan bağlantı kendiliğinden sürer.
    d.kopru.acik = true; d.izin = true; d.kopru.yanit = null;
    await d.calisan.yaz(false);
    assert.deepEqual([d.depo.uhdSenkronDurum.yol, d.depo.uhdSenkronDurum.baglanti], ['kopru', undefined]);
    assert.equal(d.indirilen.length, 1);
  }
});

test('masaüstünün duruşmaları ayrı kayda, yalnız bilinen alanlarla girer; eklentinin kendi listesi değişmez', async () => {
  const gelen = { durusmaGuncellendi: new Date(SIMDI - 1000).toISOString(), durusmaGun: 60, eksik: false,
    durusmalar: [durusma({ id: 'd-7', saat: '14:00', tarafAdi: 'Sentetik Kişi', guncellendi: new Date(SIMDI - 5000).toISOString() }), { tarih: '20.03.2031' }, null] };
  const d = duzenek({ kopru: kopruTaklidi({ esitle: { hesap: 'ayni', veri: gelen, masaustu: { dosya: 4, durusma: 1, yalnizMasaustu: 3, yalnizEklenti: -1 } } }) });
  await d.calisan.yaz(false);
  assert.deepEqual(d.depo.uhdMasaustuDurusma, { at: SIMDI - 1000, gun: 60, eksik: false, list: [{ ...durusma({ id: 'd-7', saat: '14:00' }), guncellendi: SIMDI - 5000 }] });
  assert.deepEqual(d.depo.uhdDurusmalar, VERI.uhdDurusmalar);
  assert.deepEqual(d.depo.uhdSenkronDurum.masaustu, { dosya: 4, durusma: 1, yalnizMasaustu: 3, yalnizEklenti: 0 });
  assert.deepEqual(d.yazmaHesabi, ['yuva-a'], 'okunduğu hesabın kaydına yazılır');
  // Masaüstünden gelen duruşmalar geri gönderilmez.
  await d.calisan.yaz(false);
  assert.deepEqual(d.kopru.istekler.at(-1).govde.veri.durusmalar.map(x => x.id), ['d-1']);
});

test('hesap farklıysa ya da doğrulanamıyorsa duruşma alınmaz; gelecekteki tarama anı ve bozuk yanıt reddedilir', async () => {
  const veri = { durusmaGuncellendi: new Date(SIMDI).toISOString(), durusmaGun: 60, durusmalar: [durusma({ id: 'baska-avukat' })] };
  for (const hesap of ['farkli', 'bilinmiyor', 'yok', 'uydurma']) {
    const d = duzenek({ kopru: kopruTaklidi({ esitle: { hesap, veri, masaustu: null } }) });
    await d.calisan.yaz(false);
    assert.equal(d.depo.uhdMasaustuDurusma, undefined, hesap);
    assert.equal(d.depo.uhdSenkronDurum.hesap, hesap === 'uydurma' ? 'bilinmiyor' : hesap);
  }
  assert.equal(S.gelenDurusmalar({ ...veri, durusmaGuncellendi: new Date(SIMDI + GUN).toISOString() }, SIMDI), null);
  assert.equal(S.gelenDurusmalar({ ...veri, durusmaGuncellendi: null }, SIMDI), null);
  assert.equal(S.gelenDurusmalar({ ...veri, durusmalar: {} }, SIMDI), null);
  // Adı bilinmeyen hesap izsiz gider; masaüstü o zaman birleştirmez.
  const adsiz = duzenek({ hesap: { hesap: 'yuva-a', ad: '' } });
  await adsiz.calisan.yaz(false);
  assert.equal('hesap' in adsiz.kopru.istekler.at(-1).govde.veri, false);
});

test('liste okunurken UYAP hesabı değişirse hiçbir şey gönderilmez', async () => {
  const siradaki = [{ hesap: 'yuva-a', ad: AD }, { hesap: 'yuva-b', ad: 'Deneme Işık İnce' }];
  const d = duzenek({ hesap: () => siradaki.shift() });
  assert.deepEqual(await d.calisan.yaz(true), { ok: false });
  assert.deepEqual([d.kopru.istekler, d.indirilen, d.depo.uhdSenkronDurum], [[], [], undefined]);
});

test('yoklama yalnız bağlıyken ve en çok 5 dakikada bir sorar', async () => {
  const bagsiz = duzenek({ bag: null });
  assert.deepEqual(await bagsiz.ileti({ type: 'uhd-senkron-yokla' }, UYAP_SEKMESI), { ok: false });
  assert.deepEqual([bagsiz.kopru.istekler, bagsiz.indirilen], [[], []]);
  const d = duzenek(), say = () => d.kopru.yollar().filter(yol => yol === '/esitle').length;
  assert.equal((await d.ileti({ type: 'uhd-senkron-yokla' }, UYAP_SEKMESI)).ok, true);
  d.saat += 4 * 60000;
  assert.deepEqual(await d.ileti({ type: 'uhd-senkron-yokla' }, UYAP_SEKMESI), { ok: false });
  assert.equal(say(), 1);
  d.saat += 60000;
  await d.ileti({ type: 'uhd-senkron-yokla' }, UYAP_SEKMESI);
  assert.equal(say(), 2);
});

test('bağlantı kaldırılınca ve eşitleme kapatılınca masaüstünden gelen duruşmalar silinir', async () => {
  const yerel = { ...VERI, uhdMasaustuDurusma: { at: SIMDI, gun: 60, eksik: false, list: [durusma({ id: 'd-7' })] } };
  const d = duzenek({ yerel });
  await d.calisan.yaz(false);
  assert.deepEqual(await d.ileti({ type: 'uhd-masaustu-ayril' }), { ok: true });
  assert.equal(d.kopru.yollar().at(-1), '/ayril');
  assert.deepEqual([d.bag, d.depo.uhdMasaustuDurusma, d.depo.uhdSenkronDurum.yol], [null, undefined, undefined]);
  await d.calisan.bosta();
  assert.equal(d.indirilen.length, 1, 'eşitleme açık kaldığı için liste bir kez klasöre yazılır');
  // Uygulama kapalıyken de kaldırılır.
  const kapali = duzenek({ yerel, kopru: kopruTaklidi({ acik: false }) });
  assert.deepEqual(await kapali.ileti({ type: 'uhd-masaustu-ayril' }), { ok: true });
  assert.equal(kapali.bag, null);
  const kapatilan = duzenek({ yerel });
  await kapatilan.storage.local.set({ uhdSenkronAyar: { acik: false, at: 2 } });
  await kapatilan.calisan.bosta();
  assert.deepEqual([kapatilan.depo.uhdMasaustuDurusma, kapatilan.kopru.istekler], [undefined, []]);
});

// ---- Gösterimde birleştirme (common.js durusmaBirlestir)
const kendi = (list, ek = {}) => ({ at: SIMDI, gun: 60, list, ...ek });
const masaustu = (list, ek = {}) => ({ at: SIMDI + GUN, gun: 60, eksik: false, list, ...ek });

test('birleştirme: yeni tarama saati günceller, masaüstünde bulunan duruşma eklenir, eklentinin bilgileri korunur', () => {
  const eski = durusma({ taraflar: ['Sentetik Müvekkil A.Ş.'], dosyaId: 'yerel' }), girdi = kendi([eski]);
  const sonuc = durusmaBirlestir(girdi, masaustu([durusma({ saat: '11:45', guncellendi: SIMDI + GUN }), durusma({ id: 'd-2', tarih: '2031-03-25' })]));
  assert.deepEqual(sonuc.list, [{ ...eski, saat: '11:45', sonuc: '' }, { ...durusma({ id: 'd-2', tarih: '2031-03-25' }), taraflar: [], masaustu: true }]);
  assert.deepEqual([sonuc.at, sonuc.gun, sonuc.masaustuAt], [SIMDI + GUN, 60, SIMDI + GUN]);
  assert.equal(girdi.list[0].saat, '10:30', 'girdi değişmez');
  // Eklentinin listesi yokken yalnız masaüstününki görünür.
  assert.deepEqual(durusmaBirlestir(null, masaustu([durusma()])).list.map(d => [d.id, d.masaustu]), [['d-1', true]]);
});

test('birleştirme: eklentinin taraması daha yeniyse masaüstününki kullanılmaz', () => {
  const girdi = kendi([durusma()]);
  assert.equal(durusmaBirlestir(girdi, masaustu([durusma({ saat: '09:00' })], { at: SIMDI - 1 })), girdi);
  assert.equal(durusmaBirlestir(girdi, null), girdi);
  assert.equal(durusmaBirlestir(undefined, undefined), null);
  // Masaüstü duruşmayı eklentinin taramasından önce gördüyse saat değişmez, yalnız orada olan kayıt doğrulanmamış sayılır.
  const sonuc = durusmaBirlestir(girdi, masaustu([durusma({ saat: '09:00', guncellendi: SIMDI - GUN }), durusma({ id: 'd-2', guncellendi: SIMDI - GUN })]));
  assert.deepEqual(sonuc.list.map(d => [d.id, d.saat, d.dogrulanmadi]), [['d-1', '10:30', undefined], ['d-2', '10:30', true]]);
});

test('birleştirme: masaüstünün eksiksiz taramasında olmayan duruşma gizlenmez, işaretlenir; eksik tarama ve süre dışı işaretlemez', () => {
  const liste = [durusma(), durusma({ id: 'uzak', tarih: '2031-09-01' })];
  assert.deepEqual(durusmaBirlestir(kendi(liste), masaustu([])).list.map(d => [d.id, d.dogrulanmadi]), [['d-1', true], ['uzak', undefined]]);
  const eksik = durusmaBirlestir(kendi(liste), masaustu([], { eksik: true }));
  assert.deepEqual([eksik.list.map(d => d.dogrulanmadi), eksik.at], [[undefined, undefined], SIMDI]);
});

test('birleştirme: kimliği farklı aynı duruşma iki kez görünmez; aynı dosyanın iki duruşması karışmaz', () => {
  // UYAP kimlik vermediğinde eklentinin yedek kimliği kısa, masaüstününki işlem adıyla uzundur.
  const kisa = '900001|2031/100|2031-03-20T10:30', a = durusma({ id: kisa }), b = durusma({ id: 'x-9', saat: '', islem: 'Keşif' });
  const sonuc = durusmaBirlestir(kendi([a, b]), masaustu([durusma({ id: kisa + '|Duruşma', sonuc: 'Ertelendi' }), durusma({ id: 'y-9', saat: '', islem: 'KEŞİF' })]));
  assert.deepEqual(sonuc.list.map(d => [d.id, d.sonuc, d.masaustu]), [[kisa, 'Ertelendi', undefined], ['x-9', '', undefined]]);
  const cift = durusmaBirlestir(kendi([durusma({ id: 'x-1' })]), masaustu([durusma({ id: 'y-1' }), durusma({ id: 'y-2', saat: '15:00' })]));
  assert.deepEqual(cift.list.map(d => [d.id, d.saat]), [['x-1', '10:30'], ['y-2', '15:00']]);
});

// ---- Ayarlar kutusunun bağlantı bölümü
function sayfa(t, { yerel = { uhdSenkronAyar: { acik: true, at: 1 } }, bagli = false, yanitlar = {}, onay = true } = {}) {
  const depo = kopya(yerel), iletiler = [], bildirimler = [], onaylar = [], s = { depo, iletiler, bildirimler, onaylar, bagli };
  globalThis.chrome = {
    storage: { local: { get: async adlar => Object.fromEntries(adlar.filter(k => k in depo).map(k => [k, kopya(depo[k])])), set: async v => { Object.assign(depo, kopya(v)); } } },
    runtime: { sendMessage: async msg => {
      if (msg.type === 'uhd-masaustu-durum') return { ok: true, bagli: s.bagli };
      iletiler.push(kopya(msg));
      return yanitlar[msg.type]?.(s) ?? { ok: true };
    } }
  };
  t.after(() => { delete globalThis.chrome; });
  const document = {}, { Node, all } = domTaklidi();
  domTaklidi.tarayiciEkleri(Node, all, document);
  const el = (tag, attrs, ...kids) => { const node = new Node(tag, attrs, document); node.append(...kids); return node; };
  const kutu = S.ayarKutusu({ el, root: el('div'), onayIste: async (_, secenek) => { onaylar.push(secenek); return onay; },
    setNotice: (text, kind) => bildirimler.push([text, kind]), fmtDate: ms => `tarih:${ms}`, fmtNum: String });
  s.bul = ad => kutu.querySelector(`[data-senkron="${ad}"]`);
  s.tik = () => new Promise(resolve => { setTimeout(resolve, 5); });
  return s;
}

test('ayarlar: bağlama adımı kodu sorar, boşluklu kod kabul edilir, sonuç ve hata açıkça yazılır', async t => {
  const s = sayfa(t, { yanitlar: { 'uhd-masaustu-bagla': s => { s.bagli = true; s.depo.uhdSenkronDurum = { at: 5, yol: 'kopru', hesap: 'ayni', masaustu: { dosya: 7, durusma: 2, yalnizMasaustu: 1, yalnizEklenti: 0 } }; } } });
  await s.tik();
  assert.deepEqual([s.bul('ayir').hidden, s.bul('kod').parentNode.hidden], [true, true]);
  assert.match(s.bul('baglanti').textContent, /iki yönde/);
  await s.bul('bagla').click();
  assert.equal(s.bul('kod').parentNode.hidden, false);
  assert.match(s.bul('baglanti').textContent, /Eklentiyi bağla/);
  await s.bul('kod').fill('12');
  await s.bul('kod-gonder').click();
  assert.deepEqual([s.iletiler, s.bildirimler.at(-1)], [[], ['Masaüstündeki 6 haneli kodu yazın.', 'warn']]);
  await s.bul('kod').fill('123 456');
  await s.bul('kod-gonder').click();
  assert.deepEqual(s.iletiler, [{ type: 'uhd-masaustu-bagla', kod: '123456' }]);
  assert.deepEqual(s.bildirimler.at(-1), ['Legaluga Masaüstü bağlandı.', undefined]);
  assert.equal(s.bul('baglanti').textContent, 'Bağlı. Masaüstünde 7 dosya, 2 duruşma var. 1 dosya yalnız masaüstünde.');
  assert.deepEqual([s.bul('bagla').hidden, s.bul('ayir').hidden, s.bul('kod').parentNode.hidden], [true, false, true]);
  const hatali = sayfa(t, { yanitlar: { 'uhd-masaustu-bagla': () => ({ ok: false, hata: 'Kod yanlış.' }) } });
  await hatali.tik();
  await hatali.bul('bagla').click();
  await hatali.bul('kod').fill('111111');
  await hatali.bul('kod-gonder').click();
  assert.deepEqual(hatali.bildirimler.at(-1), ['Kod yanlış.', 'err']);
  assert.equal(hatali.bul('kod').parentNode.hidden, false, 'kod yeniden yazılabilir');
});

test('ayarlar: eşitleme kapalıyken bağlamak önce şifresiz kopya onayını ister', async t => {
  const s = sayfa(t, { yerel: {}, onay: false });
  await s.tik();
  await s.bul('bagla').click();
  assert.deepEqual([s.onaylar.length, s.depo.uhdSenkronAyar, s.bul('kod').parentNode.hidden], [1, undefined, true]);
  const kabul = sayfa(t, { yerel: {} });
  await kabul.tik();
  await kabul.bul('bagla').click();
  assert.deepEqual([kabul.depo.uhdSenkronAyar.acik, kabul.bul('acik').checked, kabul.bul('kod').parentNode.hidden], [true, true, false]);
});

test('ayarlar: kopan bağlantı yeniden bağlanabilir, farklı hesap ve kapalı uygulama açıklanır, bağlantı kaldırılır', async t => {
  const metin = async durum => {
    const s = sayfa(t, { bagli: true, yerel: { uhdSenkronAyar: { acik: true, at: 1 }, uhdSenkronDurum: { at: 5, ...durum } } });
    await s.tik();
    return [s.bul('baglanti').textContent, s.bul('bagla').hidden];
  };
  assert.deepEqual(await metin({ baglanti: 'kopuk' }), ['Masaüstü bu bağlantıyı tanımıyor. Yeniden bağlayın.', false]);
  assert.match((await metin({ baglanti: 'kapali' }))[0], /ulaşılamıyor/);
  const [farkli, gizli] = await metin({ yol: 'kopru', hesap: 'farkli' });
  assert.match(farkli, /başka bir UYAP hesabıyla/);
  assert.equal(gizli, true);
  const s = sayfa(t, { bagli: true, yanitlar: { 'uhd-masaustu-ayril': x => { x.bagli = false; } } });
  await s.tik();
  await s.bul('ayir').click();
  assert.deepEqual(s.iletiler, [{ type: 'uhd-masaustu-ayril' }]);
  assert.match(s.bildirimler.at(-1)[0], /bağlantısı kaldırıldı/);
  assert.deepEqual([s.bul('ayir').hidden, s.bul('bagla').hidden], [true, false]);
});
