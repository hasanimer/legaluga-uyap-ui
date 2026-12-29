const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
vm.runInThisContext(require('./common-taklidi.js').commonKaynagi(), { filename: 'common.js' });
const MODUL = path.join(__dirname, '../src/extension/gunluk-hatirlatma.js');
const H = require(MODUL);

// Bütün veriler sentetiktir: birim ve kişi adları, dosya numaraları ve not metni gerçek değildir. Saat simdi ile verilir.
const A = '900001|2031/100|35', B = '900002|2031/200|15', C = '900003|2031/300|35';
const PAZARTESI = [2026, 11, 28], CUMA = [2027, 0, 1];   // 28.12.2026 pazartesi, 01.01.2027 cuma
const an = ([y, a, g], saat = 9, dk = 0) => new Date(y, a, g, saat, dk);
const gunOnce = (gun, n) => new Date(gun[0], gun[1], gun[2] - n, 15).getTime();
const not = remind => '[[LEGALUGA_NOTE_V1]]' + JSON.stringify({ v: 1, text: 'Sentetik gizli not metni', runs: [], remind });
const kayit = key => ({ key, dosyaNo: key.split('|')[1], birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi', taraflar: 'Sentetik Müvekkil A.Ş.' });
const durusma = (tarih, extra = {}) => ({ id: `d-${tarih}-${extra.key || A}`, key: A, dosyaNo: '2031/100', birimAdi: 'Sentetik 1. Asliye Hukuk Mahkemesi',
  dosyaTur: 'Hukuk Dava Dosyası', tarih, saat: '10:30', islem: 'Duruşma', sonuc: '', taraflar: [{ ad: 'Sentetik Müvekkil A.Ş.' }], ...extra });
const DIZIN = { records: [kayit(A), kayit(B), kayit(C)] };
const liste = (list, at = gunOnce(PAZARTESI, 4)) => ({ at, gun: 60, list });
const AYARLAR_SAYFASI = { id: 'ext', url: 'chrome-extension://ext/options.html', documentLifecycle: 'active' };
const UYAP_SEKMESI = { id: 'ext', tab: { id: 3 }, frameId: 0, url: 'https://avukat.uyap.gov.tr/main/avukat/index.jsp', documentLifecycle: 'active' };
const BASLIK = 'Legaluga günlük hatırlatma';
const DENEME = { type: 'basic', iconUrl: 'chrome-extension://ext/icons/icon-128.png', title: BASLIK, message: 'Günlük hatırlatma açıldı. Bu bir deneme bildirimidir.' };
const kopya = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Service worker düzeneği: aracı deponun ve Chrome'un bu modülün kullandığı kadarı. Her çağrı cagrilar'a yazılır; okunan depo
// anahtarları okunan'dadır. izinli false iken chrome.notifications tanımsızdır ve izin verilince gelir (Chrome'daki gibi).
function duzenek({ yerel = {}, izinli = true, izin = true, saat = an(PAZARTESI), sekmeler = [], alarm = false, hesapSayisi = 1 } = {}) {
  const depo = kopya(yerel), cagrilar = [], okunan = [], dinle = { depo: [], alarm: [], acilis: [], ileti: [], tik: [] };
  const h = { depo, cagrilar, okunan, dinle, saat, hesap: 'hesap-a', izin, olusturHatasi: false, okumaHatasi: false, okuyunca: null,
    sekmeYaniti: async () => ({ ok: true }), sekmeAcilir: true };
  const kaydet = (ad, ...args) => { cagrilar.push([ad, ...args.map(kopya)]); };
  const yay = degisen => { for (const fn of dinle.depo) fn(degisen, 'local'); };
  const alarmlar = new Map(alarm ? [['uhd-gunluk', { name: 'uhd-gunluk' }]] : []);
  const yaz = degerler => { Object.assign(depo, kopya(degerler)); yay(Object.fromEntries(Object.entries(kopya(degerler)).map(([k, v]) => [k, { newValue: v }]))); };
  const storage = {
    hesapSayisi: async () => hesapSayisi,
    local: {
      get: async anahtar => {
        if (h.okumaHatasi) throw new Error('Sentetik okuma hatası');
        const adlar = [anahtar].flat();
        okunan.push(...adlar);
        const v = Object.fromEntries(adlar.filter(k => k in depo).map(k => [k, kopya(depo[k])]));
        h.okuyunca?.(adlar);
        return v;
      },
      set: async degerler => { kaydet('set', degerler); yaz(degerler); },
      remove: async anahtar => { kaydet('remove', anahtar); delete depo[anahtar]; yay({ [anahtar]: {} }); }
    },
    masaustu: {
      hesap: async () => ({ hesap: h.hesap, ad: '' }),
      yaz: async (degerler, hesap) => {
        kaydet('yaz', degerler, hesap);
        if (hesap !== h.hesap) throw Object.assign(new Error('Sentetik hesap uyuşmazlığı'), { code: 'hesap-uyusmuyor' });
        yaz(degerler);
      }
    }
  };
  const notifications = {
    create: async (id, secenek) => { kaydet('create', id, secenek); if (h.olusturHatasi) throw new Error('Sentetik bildirim hatası'); return id; },
    clear: async id => { kaydet('clear', id); return true; },
    onClicked: { addListener: fn => dinle.tik.push(fn) }
  };
  const chrome = {
    runtime: { id: 'ext', getURL: yol => `chrome-extension://ext/${yol}`, onMessage: { addListener: fn => dinle.ileti.push(fn) }, onStartup: { addListener: fn => dinle.acilis.push(fn) } },
    storage: { onChanged: { addListener: fn => dinle.depo.push(fn) } },
    alarms: {
      get: async ad => alarmlar.get(ad),
      create: async (ad, secenek) => { kaydet('alarm', ad, secenek); alarmlar.set(ad, { name: ad }); },
      clear: async ad => { if (alarmlar.delete(ad)) kaydet('alarm-sil', ad); return true; },
      onAlarm: { addListener: fn => dinle.alarm.push(fn) }
    },
    permissions: { request: async istek => { kaydet('izin', istek); if (h.izin === true) chrome.notifications = notifications; return h.izin; } },
    tabs: {
      query: async sorgu => { kaydet('query', sorgu); return kopya(sekmeler); },
      sendMessage: async (id, ileti, secenek) => { kaydet('sendMessage', id, ileti, secenek); return h.sekmeYaniti(id); },
      update: async (id, secenek) => { kaydet('update', id, secenek); return { id }; },
      create: async secenek => { kaydet('tab', secenek); if (!h.sekmeAcilir) throw new Error('No current window'); return { id: 9 }; }
    },
    windows: { update: async (id, secenek) => { kaydet('pencere-one', id, secenek); }, create: async secenek => { kaydet('pencere', secenek); } }
  };
  if (izinli) chrome.notifications = notifications;
  const bekle = () => new Promise(resolve => setImmediate(() => setImmediate(resolve)));
  h.calisan = H.kur({ chrome, storage, simdi: () => h.saat, sure: 20 });
  Object.assign(h, { chrome, storage, alarmlar, yay, bekle,
    adlar: () => cagrilar.map(c => c[0]),
    cagri: ad => cagrilar.filter(c => c[0] === ad).map(c => c.slice(1)),
    bildirimler: (id = 'uhd-gunluk') => cagrilar.filter(c => c[0] === 'create' && c[1] === id).map(c => c[2]),
    ileti: (msg, sender) => new Promise(resolve => { if (!dinle.ileti.map(fn => fn(msg, sender, resolve)).includes(true)) resolve(undefined); }),
    tikla: async id => { for (const fn of dinle.tik) fn(id); for (let i = 0; i < 30; i++) await bekle(); }
  });
  return h;
}
const ACIK = { uhdHatirlatmaAyar: { acik: true } };
const DOLU = { ...ACIK, uhdIndex: DIZIN, uhdNotes: { [A]: not('2026-12-28'), [B]: not('2026-12-20'), [C]: not('2026-12-30') },
  uhdDurusmalar: liste([durusma('2026-12-29'), durusma('2026-12-29', { key: B }), durusma('2026-12-30')]) };
const sayilar = (veri, gun = PAZARTESI) => { const o = H.ozet(veri, an(gun)); return [o.yarin.sayi, o.pazartesi && o.pazartesi.sayi, o.not, o.listeYasi]; };

test('ozet: yalnız dizindeki, gizlenmemiş ve günü gelen notlar ile yarının yapılacak duruşmaları sayılır', () => {
  assert.deepEqual(sayilar(DOLU), [2, null, 2, 4]);
  // Dizinde olmayan ve gizlenen dosyanın notu sayılmaz; gizlenen dosyanın duruşması sayılır (panelle aynı).
  assert.deepEqual(sayilar({ ...DOLU, uhdGizli: { [A]: true } }), [2, null, 1, 4]);
  assert.deepEqual(sayilar({ ...DOLU, uhdIndex: { records: [kayit(B)] } }), [2, null, 1, 4]);
  // Bugün, öbür gün, dün ve ertelenen duruşma sayılmaz.
  const list = [durusma('2026-12-28'), durusma('2026-12-30'), durusma('2026-12-27'), durusma('2026-12-29', { sonuc: 'Ertelendi' }), durusma('bozuk'), null];
  assert.deepEqual(sayilar({ uhdDurusmalar: liste(list) }), [0, null, 0, 4]);
  // Yalnız masaüstünün gördüğü ve masaüstünde görünmediği için doğrulanmayan duruşma da sayılır; liste yaşı birleşik listenindir.
  const birlesik = { uhdDurusmalar: liste([durusma('2026-12-29')]),
    uhdMasaustuDurusma: { at: gunOnce(PAZARTESI, 1), gun: 60, eksik: false, list: [{ id: 'm-1', key: B, dosyaNo: '2031/200', tarih: '2026-12-29', saat: '14:00', islem: 'Duruşma', sonuc: '' }] } };
  assert.ok(UHD.durusmaBirlestir(birlesik.uhdDurusmalar, birlesik.uhdMasaustuDurusma).list.some(d => d.dogrulanmadi), 'düzenek doğrulanmamış duruşma içermeli');
  assert.deepEqual(sayilar(birlesik), [2, null, 0, 1]);
});

test('ozet: boş ve bozuk kayıtlar hata vermez, sayı uydurulmaz', () => {
  for (const veri of [{}, { uhdPrefs: null, uhdNotes: null, uhdDurusmalar: null, uhdGizli: null, uhdIndex: null },
    { uhdNotes: 'bozuk', uhdDurusmalar: { at: 'bozuk', list: 'bozuk' }, uhdIndex: { records: 'bozuk' } }]) assert.deepEqual(sayilar(veri), [0, null, 0, null]);
});

test('ozet: kapatılan duruşma hatırlatması duruşma ve liste bilgisini, kapatılan not hatırlatması notları çıkarır', () => {
  const durusmasiz = H.ozet({ ...DOLU, uhdPrefs: { durusmaBildirim: false } }, an(PAZARTESI));
  assert.deepEqual([durusmasiz.durusmaAcik, durusmasiz.yarin.sayi, durusmasiz.not], [false, 0, 2]);
  assert.equal(H.metin(durusmasiz, 1), '2 dosya notunun hatırlatma günü geldi.');
  assert.equal(H.metin(H.ozet({ ...DOLU, uhdPrefs: { notHatirlatma: false } }, an(PAZARTESI)), 1),
    'Yarın (29.12.2026 Salı) 2 duruşma var. Duruşma listesi 4 gün önce güncellendi.');
});

test('ozet: liste yaşı takvim günüyle ölçülür; zamanı olmayan, bozuk ya da gelecekteki liste “bilinmiyor” olur', () => {
  const yas = at => H.ozet({ uhdDurusmalar: { at, list: [] } }, an(PAZARTESI)).listeYasi;
  assert.deepEqual([yas(an(PAZARTESI, 0, 5).getTime()), yas(new Date(2026, 11, 27, 23, 55).getTime()), yas(gunOnce(PAZARTESI, 4)), yas(gunOnce(PAZARTESI, 7))], [0, 1, 4, 7]);
  assert.deepEqual([undefined, 0, 'bozuk', null, NaN, an(PAZARTESI, 23).getTime(), gunOnce(PAZARTESI, -2)].map(yas), Array(7).fill(null));
});

test('cuma günü pazartesinin duruşmaları da sayılır; öteki günlerde yalnız yarın', () => {
  const list = [durusma('2027-01-02'), durusma('2027-01-03'), durusma('2027-01-04'), durusma('2027-01-04', { key: B }), durusma('2027-01-04', { key: C, sonuc: 'Ertelendi' }), durusma('2027-01-05')];
  const veri = { uhdDurusmalar: liste(list, gunOnce(CUMA, 1)) };
  assert.deepEqual(sayilar(veri, CUMA), [1, 2, 0, 1]);
  assert.equal(H.metin(H.ozet(veri, an(CUMA)), 1),
    'Yarın (02.01.2027 Cumartesi) 1 duruşma var. Pazartesi (04.01.2027) 2 duruşma var. Duruşma listesi dün güncellendi.');
  const yalnizPazartesi = { uhdDurusmalar: liste(list.slice(2), gunOnce(CUMA, 1)) };
  assert.equal(H.metin(H.ozet(yalnizPazartesi, an(CUMA)), 1), 'Pazartesi (04.01.2027) 2 duruşma var. Duruşma listesi dün güncellendi.');
  assert.equal(H.gosterilsin(H.ozet(yalnizPazartesi, an(CUMA)), undefined, '2027-01-01'), true, 'yalnız pazartesi duruşması da bildirilir');
  // Perşembe, cumartesi ve pazar: pazartesi ayrıca sayılmaz; pazar günü pazartesi zaten yarındır.
  assert.deepEqual([[2026, 11, 31], [2027, 0, 2], [2027, 0, 3]].map(gun => sayilar(veri, gun).slice(0, 2)), [[0, null], [1, null], [2, null]]);
  assert.match(H.metin(H.ozet(veri, an([2027, 0, 3])), 1), /^Yarın \(04\.01\.2027 Pazartesi\) 2 duruşma var\. /);
  assert.equal(H.ozet({ ...veri, uhdPrefs: { durusmaBildirim: false } }, an(CUMA)).pazartesi.sayi, 0, 'duruşma hatırlatması kapalıysa pazartesi de sayılmaz');
});

test('ertelenen ya da iptal edilen duruşma sayılmaz; listede durduğu için o gün “duruşma görünmüyor” da denmez', () => {
  const yaz = (gun, list) => H.metin(H.ozet({ uhdIndex: DIZIN, uhdNotes: { [A]: not('2026-12-28') }, uhdDurusmalar: liste(list, gunOnce(gun, 1)) }, an(gun)), 1);
  const NOT = '1 dosya notunun hatırlatma günü geldi. ', YAS = 'Duruşma listesi dün güncellendi.';
  assert.equal(yaz(PAZARTESI, [durusma('2026-12-29', { sonuc: 'Ertelendi' })]), NOT + YAS);
  for (const tarih of ['2027-01-02', '2027-01-04']) assert.equal(yaz(CUMA, [durusma(tarih, { sonuc: 'İptal edildi' })]), NOT + YAS, tarih);
  // Başka günün ertelenen duruşması cümleyi kaldırmaz; cuma dışında pazartesi de başka gündür.
  assert.equal(yaz(PAZARTESI, [durusma('2026-12-30', { sonuc: 'Ertelendi' })]), `${NOT}Kayıtlı listede yarın için duruşma görünmüyor. ${YAS}`);
  assert.equal(yaz([2027, 0, 2], [durusma('2027-01-04', { sonuc: 'Ertelendi' })]), `${NOT}Kayıtlı listede yarın için duruşma görünmüyor. ${YAS}`);
  assert.equal(yaz(CUMA, [durusma('2027-01-03', { sonuc: 'Ertelendi' })]), `${NOT}Kayıtlı listede yarın ve pazartesi için duruşma görünmüyor. ${YAS}`);
});

test('metin: her birleşim onaylanan cümlelerle yazılır', () => {
  const o = (extra = {}) => ({ yarin: { gun: '2026-12-29', sayi: 0 }, pazartesi: null, not: 0, durusmaAcik: true, listeYasi: 4, ...extra });
  const iki = { yarin: { gun: '2026-12-29', sayi: 2 } }, GUNCELLE = 'Güncel liste için UYAP’ta Güncelle’ye basın.';
  assert.equal(H.metin(o({ ...iki, not: 3 }), 1), 'Yarın (29.12.2026 Salı) 2 duruşma var. 3 dosya notunun hatırlatma günü geldi. Duruşma listesi 4 gün önce güncellendi.');
  assert.equal(H.metin(o({ not: 1, listeYasi: 0 }), 1), '1 dosya notunun hatırlatma günü geldi. Kayıtlı listede yarın için duruşma görünmüyor. Duruşma listesi bugün güncellendi.');
  assert.equal(H.metin(o({ not: 1, listeYasi: null }), 1), `1 dosya notunun hatırlatma günü geldi. Duruşma listesinin ne zaman güncellendiği bilinmiyor. ${GUNCELLE}`);
  assert.equal(H.metin(o({ listeYasi: 9 }), 1), `Duruşma listesi 9 gün önce güncellendi. ${GUNCELLE}`);
  assert.equal(H.metin(o({ ...iki, listeYasi: 7 }), 1), `Yarın (29.12.2026 Salı) 2 duruşma var. Duruşma listesi 7 gün önce güncellendi. ${GUNCELLE}`);
  assert.equal(H.metin(o({ ...iki, listeYasi: 6 }), 1), 'Yarın (29.12.2026 Salı) 2 duruşma var. Duruşma listesi 6 gün önce güncellendi.');
  assert.equal(H.metin(o({ ...iki, listeYasi: 1 }), 2), 'Yarın (29.12.2026 Salı) 2 duruşma var. Duruşma listesi dün güncellendi. Sayılar son girilen UYAP hesabına aittir.');
  assert.equal(H.metin(o({ yarin: { gun: '2026-12-29', sayi: 0 }, not: 1234, durusmaAcik: false }), 1), '1.234 dosya notunun hatırlatma günü geldi.');
  // Cuma: ikisinde de duruşma yoksa üçüncü cümle pazartesiyi de anar; biri varsa hiç yazılmaz.
  const cuma = (yarin, pazartesi) => H.metin(o({ yarin: { gun: '2027-01-02', sayi: yarin }, pazartesi: { gun: '2027-01-04', sayi: pazartesi }, not: 1 }), 1);
  assert.equal(cuma(0, 0), '1 dosya notunun hatırlatma günü geldi. Kayıtlı listede yarın ve pazartesi için duruşma görünmüyor. Duruşma listesi 4 gün önce güncellendi.');
  assert.equal(cuma(0, 2), 'Pazartesi (04.01.2027) 2 duruşma var. 1 dosya notunun hatırlatma günü geldi. Duruşma listesi 4 gün önce güncellendi.');
  // Hiçbir metin duruşma olmadığını kesin söylemez.
  assert.doesNotMatch([cuma(0, 0), H.metin(o({ not: 1 }), 1), H.metin(o({ listeYasi: 9 }), 1)].join(' '), /duruşma(?:nız)? yok/i);
});

test('gosterilsin: sayılacak şey yoksa yalnız eski ya da yaşı bilinmeyen liste, en çok 7 günde bir bildirilir', () => {
  const o = (listeYasi, extra = {}) => ({ yarin: { gun: '2026-12-29', sayi: 0 }, pazartesi: null, not: 0, durusmaAcik: true, listeYasi, ...extra });
  const g = (ozet, gun) => H.gosterilsin(ozet, gun, '2026-12-28');
  assert.equal(H.ESIK_GUN, 7);
  assert.equal(g(o(6)), false);
  for (const yas of [7, 30, null]) {
    assert.deepEqual([undefined, 'bozuk', '2027-01-05', '2026-12-21', '2026-12-01'].map(gun => g(o(yas), gun)), Array(5).fill(true), `yaş ${yas}`);
    assert.deepEqual(['2026-12-22', '2026-12-27'].map(gun => g(o(yas), gun)), [false, false], `yaş ${yas}`);
    assert.equal(g(o(yas, { durusmaAcik: false })), false, 'duruşma hatırlatması kapalıysa liste bildirilmez');
  }
  assert.equal(g(o(0, { not: 1 }), '2026-12-27'), true);
  assert.equal(g(o(0, { yarin: { gun: '2026-12-29', sayi: 1 } }), '2026-12-27'), true);
  assert.equal(g(o(0, { pazartesi: { gun: '2026-12-31', sayi: 1 } }), '2026-12-27'), true);
});

test('gizlilik: bildirimde yalnız sayılar vardır; ad, dosya numarası, birim ve not metni geçmez', async () => {
  const h = duzenek({ yerel: DOLU });
  await h.calisan.denetle();
  assert.deepEqual(h.bildirimler(), [{ type: 'basic', iconUrl: 'chrome-extension://ext/icons/icon-128.png', title: BASLIK,
    message: 'Yarın (29.12.2026 Salı) 2 duruşma var. 2 dosya notunun hatırlatma günü geldi. Duruşma listesi 4 gün önce güncellendi.' }]);
  assert.deepEqual(Object.keys(h.bildirimler()[0]), ['type', 'iconUrl', 'title', 'message']);
  const giden = JSON.stringify(h.cagri('create'));
  for (const gizli of ['Sentetik', 'Müvekkil', 'Asliye', '2031', '900001', 'gizli not', '10:30']) assert.ok(!giden.includes(gizli), gizli);
  // Depoya yalnız gün ve görünüm yazılır.
  assert.deepEqual(h.cagri('yaz'), [[{ uhdHatirlatmaDurum: { gun: '2026-12-28', gorunum: 'hearings' } }, 'hesap-a']]);
});

test('ayar yokken ve kapalıyken alarm kurulmaz, bildirim çıkmaz, dosya ve not kayıtları okunmaz', async () => {
  for (const ayar of [{}, { uhdHatirlatmaAyar: { acik: false } }, { uhdHatirlatmaAyar: { acik: 'evet' } }, { uhdHatirlatmaAyar: null }]) {
    const h = duzenek({ yerel: { ...DOLU, uhdHatirlatmaAyar: undefined, ...ayar } });
    await h.calisan.uygula();
    await h.calisan.denetle();
    assert.deepEqual(h.cagrilar, []);
    assert.deepEqual(h.okunan.filter(k => !k.startsWith('uhdHatirlatma')), []);
  }
});

test('günde bir: 08:00’den önce beklenir, gün içinde yinelenmez, ertesi gün yeniden gösterilir; geri alınan saat kilitlemez', async () => {
  const h = duzenek({ yerel: DOLU, saat: an(PAZARTESI, 7, 59) });
  await h.calisan.denetle();
  assert.equal(h.bildirimler().length, 0);
  for (const saat of [an(PAZARTESI, 8), an(PAZARTESI, 9), an(PAZARTESI, 23, 59)]) { h.saat = saat; await h.calisan.denetle(); }
  assert.equal(h.bildirimler().length, 1);
  h.saat = an([2026, 11, 29]);
  await h.calisan.denetle();
  assert.equal(h.bildirimler().length, 2);
  // Saat ileri alınmışken gösterilen gün gelecekte kalsa da düzeltilen saatte bildirim gelir.
  h.depo.uhdHatirlatmaDurum = { gun: '2027-06-01', gorunum: 'hearings' };
  await h.calisan.denetle();
  assert.equal(h.bildirimler().length, 3);
});

test('gösterilecek şey yoksa gün işaretlenmez: aynı gün eklenen not sonraki denetimde bildirilir', async () => {
  const h = duzenek({ yerel: { ...ACIK, uhdIndex: DIZIN, uhdDurusmalar: liste([]) }, alarm: true });
  await h.calisan.denetle();
  assert.deepEqual(h.cagrilar, []);
  h.depo.uhdNotes = { [A]: not('2026-12-28') };
  await h.calisan.denetle();
  assert.deepEqual(h.bildirimler().map(b => b.message), ['1 dosya notunun hatırlatma günü geldi. Kayıtlı listede yarın için duruşma görünmüyor. Duruşma listesi 4 gün önce güncellendi.']);
  assert.equal(h.depo.uhdHatirlatmaDurum.gorunum, 'notes-hatirlatma');
});

test('dosya listesi yalnız günü gelen not varken okunur', async () => {
  const oku = async yerel => { const h = duzenek({ yerel: { ...DOLU, ...yerel } }); await h.calisan.denetle(); assert.equal(h.bildirimler().length, 1); return h.okunan.includes('uhdIndex'); };
  assert.equal(await oku({}), true);
  assert.equal(await oku({ uhdNotes: { [A]: not('2026-12-30'), [B]: 'tarihsiz not' } }), false);
  assert.equal(await oku({ uhdPrefs: { notHatirlatma: false } }), false);
});

test('önce bildirim gösterilir, sonra gün yazılır; hata olursa gün yazılmaz ve sonraki denetim yeniden dener', async t => {
  const raporlar = [];
  globalThis.UHDReporter = { report: (error, islem) => raporlar.push(islem) };
  t.after(() => { delete globalThis.UHDReporter; });
  const h = duzenek({ yerel: DOLU, alarm: true });
  h.olusturHatasi = true;
  await h.calisan.denetle();
  assert.deepEqual(h.adlar(), ['create'], 'gösterilemeyen bildirimin günü yazılmaz');
  h.olusturHatasi = false; h.okumaHatasi = true;
  await h.calisan.denetle();
  assert.deepEqual(h.adlar(), ['create']);
  h.okumaHatasi = false;
  await h.calisan.denetle();
  assert.deepEqual(h.adlar(), ['create', 'create', 'yaz']);
  assert.deepEqual(raporlar, ['scheduled', 'scheduled']);
  // Aynı anda gelen iki denetim tek bildirim üretir.
  const iki = duzenek({ yerel: DOLU });
  await Promise.all([iki.calisan.denetle(), iki.calisan.denetle()]);
  assert.equal(iki.bildirimler().length, 1);
});

test('kayıtlar okunurken hesap değişir ya da ayar kapanırsa bildirim çıkmaz', async () => {
  const degisen = duzenek({ yerel: DOLU, alarm: true });
  degisen.okuyunca = adlar => { if (adlar.includes('uhdNotes')) degisen.hesap = 'hesap-b'; };
  await degisen.calisan.denetle();
  assert.deepEqual(degisen.cagrilar, []);
  const kapanan = duzenek({ yerel: DOLU, alarm: true });
  kapanan.okuyunca = adlar => { if (adlar.includes('uhdHatirlatmaDurum')) kapanan.depo.uhdHatirlatmaAyar = { acik: false }; };
  await kapanan.calisan.denetle();
  assert.deepEqual(kapanan.cagrilar, []);
});

test('birden çok hesap varsa sayıların hangi hesaba ait olduğu yazılır', async () => {
  const h = duzenek({ yerel: DOLU, hesapSayisi: 2 });
  await h.calisan.denetle();
  assert.match(h.bildirimler()[0].message, / Sayılar son girilen UYAP hesabına aittir\.$/);
});

test('hesap değişince ya da veriler silinince günlük bildirim de deneme bildirimi de kalkar, alarm yeni hesabın ayarına uyar, yeni deneme bildirimi çıkmaz', async () => {
  const h = duzenek({ yerel: ACIK });
  await h.bekle();
  assert.deepEqual([...h.alarmlar.keys()], ['uhd-gunluk']);
  h.cagrilar.length = 0;
  // Yeni hesapta ayar yok: alarm silinir.
  delete h.depo.uhdHatirlatmaAyar;
  h.yay({ uhdHesapDuyuru: { newValue: 'hesap-b' }, uhdHatirlatmaAyar: {} });
  await h.bekle();
  assert.deepEqual(h.cagrilar, [['clear', 'uhd-gunluk'], ['clear', 'uhd-gunluk-deneme'], ['alarm-sil', 'uhd-gunluk']]);
  // Öteki hesapta ayar açık: alarm kurulur ama deneme bildirimi çıkmaz.
  h.depo.uhdHatirlatmaAyar = { acik: true };
  h.yay({ uhdHesapDuyuru: { newValue: 'hesap-a' }, uhdHatirlatmaAyar: { newValue: { acik: true } } });
  await h.bekle();
  assert.deepEqual([...h.alarmlar.keys()], ['uhd-gunluk']);
  assert.equal(h.cagri('create').length, 0);
});

// Service worker'ı uyandıran olay yalnız dosya yüklenirken, hiçbir bekleme olmadan kurulan dinleyiciye gelir: geç kurulan alarm
// dinleyicisi hata vermeden bildirimi susturur.
test('dinleyiciler eşzamanlı kurulur: kur döner dönmez hepsi hazırdır', () => {
  const { dinle } = duzenek({ yerel: ACIK });
  assert.deepEqual(Object.fromEntries(Object.entries(dinle).map(([ad, liste]) => [ad, liste.length])), { depo: 1, alarm: 1, acilis: 1, ileti: 1, tik: 1 });
});

test('modül yalnız service worker’da kendini kurar: aracı depo ve alarm yoksa dinleyici eklenmez', () => {
  const yukle = ({ masaustu = null, alarm = true } = {}) => {
    const kurulan = [], olay = ad => ({ addListener: () => { kurulan.push(ad); } });
    const chrome = { runtime: { id: 'ext', getURL: yol => yol, onMessage: olay('ileti'), onStartup: olay('acilis') }, storage: { onChanged: olay('depo') },
      ...(alarm ? { alarms: { get: async () => undefined, create: async () => {}, clear: async () => true, onAlarm: olay('alarm') } } : {}) };
    const ortam = vm.createContext({ chrome, UHDStorage: { masaustu, local: { get: async () => ({}) } } });
    vm.runInContext(fs.readFileSync(MODUL, 'utf8'), ortam, { filename: MODUL });
    assert.equal(typeof ortam.UHDGunlukHatirlatma.kur, 'function');
    return kurulan.sort();
  };
  assert.deepEqual(yukle({ masaustu: {} }), ['acilis', 'alarm', 'depo', 'ileti']);
  assert.deepEqual(yukle(), [], 'sayfadaki depo');
  assert.deepEqual(yukle({ masaustu: {}, alarm: false }), [], 'alarm izni yok');
});

test('alarm açılışta eksikse kurulur, varsa ellenmez; kapatınca alarm ve iki bildirim silinir', async () => {
  const eksik = duzenek({ yerel: ACIK });
  await eksik.bekle();
  assert.deepEqual(eksik.cagrilar, [['alarm', 'uhd-gunluk', { delayInMinutes: 1, periodInMinutes: 60 }]]);
  const kurulu = duzenek({ yerel: ACIK, alarm: true });
  await kurulu.bekle();
  for (const fn of kurulu.dinle.acilis) fn();
  await kurulu.bekle();
  assert.deepEqual(kurulu.cagrilar, [], 'bir dakikalık gecikme her açılışta başa sarmaz');
  await kurulu.storage.local.set({ uhdHatirlatmaAyar: { acik: false } });
  await kurulu.bekle();
  assert.deepEqual(kurulu.cagrilar.slice(1), [['alarm-sil', 'uhd-gunluk'], ['clear', 'uhd-gunluk'], ['clear', 'uhd-gunluk-deneme']]);
  // Chrome açılışında kaybolan alarm onarılır; başka adlı alarm denetim başlatmaz.
  const h = duzenek({ yerel: DOLU, alarm: true });
  await h.bekle();
  h.alarmlar.clear();
  for (const fn of h.dinle.acilis) fn();
  await h.bekle();
  assert.equal(h.cagri('alarm').length, 1);
  for (const fn of h.dinle.alarm) fn({ name: 'baska' });
  await h.bekle();
  assert.equal(h.bildirimler().length, 0);
  for (const fn of h.dinle.alarm) fn({ name: 'uhd-gunluk' });
  for (let i = 0; i < 10; i++) await h.bekle();
  assert.equal(h.bildirimler().length, 1);
});

test('bilgisayarın saati ileriyken kurulan alarm, saat düzelince yeniden kurulur; bir saat içindeki alarma dokunulmaz', async () => {
  const DAKIKA = 60_000, simdi = an(PAZARTESI).getTime();
  for (const [uzaklik, kurulan] of [[60 * DAKIKA, 0], [DAKIKA, 0], [-5 * DAKIKA, 0], [61 * DAKIKA, 1], [60 * 24 * 60 * DAKIKA, 1]]) {
    const h = duzenek({ yerel: ACIK, alarm: true });
    await h.bekle();
    h.alarmlar.set('uhd-gunluk', { name: 'uhd-gunluk', scheduledTime: simdi + uzaklik, periodInMinutes: 60 });
    for (const fn of h.dinle.acilis) fn();
    await h.bekle();
    assert.deepEqual(h.cagri('alarm'), Array(kurulan).fill(['uhd-gunluk', { delayInMinutes: 1, periodInMinutes: 60 }]), `${uzaklik / DAKIKA} dakika sonraki alarm`);
  }
});

test('ayar açılınca alarm kurulur ve deneme bildirimi çıkar; öteki depo değişiklikleri bir şey yapmaz', async () => {
  const h = duzenek();
  await h.storage.local.set({ uhdHatirlatmaAyar: { acik: true } });
  await h.bekle();
  assert.deepEqual(h.cagrilar.slice(1), [['alarm', 'uhd-gunluk', { delayInMinutes: 1, periodInMinutes: 60 }], ['create', 'uhd-gunluk-deneme', DENEME]]);
  h.cagrilar.length = 0;
  h.yay({ uhdNotes: { newValue: {} } });
  for (const fn of h.dinle.depo) fn({ uhdHatirlatmaAyar: { newValue: { acik: true } } }, 'session');
  await h.bekle();
  assert.deepEqual(h.cagrilar, []);
});

test('izin iletisi: yabancı kimlik, alt çerçeve, başka site ve etkin olmayan belge Chrome’a sorulmadan reddedilir', async () => {
  const h = duzenek({ izinli: false });
  const msg = { type: 'uhd-hatirlatma-izin' };
  for (const sender of [{ ...AYARLAR_SAYFASI, id: 'baska' }, { ...UYAP_SEKMESI, frameId: 4 }, { ...UYAP_SEKMESI, url: 'https://avukat.uyap.gov.tr.ornek.com/' },
    { ...UYAP_SEKMESI, tab: undefined }, { ...AYARLAR_SAYFASI, documentLifecycle: 'cached' }, { id: 'ext' }])
    assert.deepEqual(await h.ileti(msg, sender), { ok: false }, JSON.stringify(sender));
  assert.equal(await h.ileti({ type: 'baska-ileti' }, AYARLAR_SAYFASI), undefined, 'başka iletiler öteki dinleyicilere kalır');
  assert.equal(await h.ileti(null, AYARLAR_SAYFASI), undefined);
  assert.deepEqual(h.cagrilar, []);
  // İzin penceresi yalnız tıklama sürerken açılır: istek dinleyici dönmeden yapılır.
  for (const sender of [AYARLAR_SAYFASI, UYAP_SEKMESI]) {
    h.cagrilar.length = 0;
    const donen = h.dinle.ileti.map(fn => fn(msg, sender, () => {}));
    assert.deepEqual([donen, h.cagrilar], [[true], [['izin', { permissions: ['notifications'] }]]]);
  }
});

test('izin sonradan gelir: bildirim nesnesi yokken modül hata vermez, tıklama dinleyicisi izinle bir kez eklenir', async () => {
  const h = duzenek({ yerel: DOLU, izinli: false, izin: false });
  await h.calisan.denetle();
  assert.equal(h.depo.uhdHatirlatmaDurum, undefined, 'gösterilemeyen bildirimin günü yazılmaz');
  await h.storage.local.set({ uhdHatirlatmaAyar: { acik: true } });
  h.yay({ uhdHesapDuyuru: { newValue: 'hesap-a' } });
  await h.bekle();
  assert.equal(h.dinle.tik.length, 0);
  assert.deepEqual(await h.ileti({ type: 'uhd-hatirlatma-izin' }, AYARLAR_SAYFASI), { ok: false }, 'reddedilen izin');
  assert.equal(h.dinle.tik.length, 0);
  h.izin = true;
  for (let i = 0; i < 2; i++) assert.deepEqual(await h.ileti({ type: 'uhd-hatirlatma-izin' }, UYAP_SEKMESI), { ok: true });
  assert.equal(h.dinle.tik.length, 1);
  assert.equal(duzenek().dinle.tik.length, 1, 'izin önceden varsa dinleyici açılışta kurulur');
  h.chrome.permissions.request = async () => { throw new Error('Sentetik izin hatası'); };
  assert.deepEqual(await h.ileti({ type: 'uhd-hatirlatma-izin' }, AYARLAR_SAYFASI), { ok: false }, 'hata verince de yanıt döner, kutu beklemede kalmaz');
});

test('tıklama, UYAP sekmesi açıkken: en uygun sekmede görünüm açılır, sekme ve pencere öne gelir', async () => {
  const sekmeler = [{ id: 1, active: false, lastAccessed: 50, windowId: 11 }, { id: 2, active: false, lastAccessed: 90, windowId: 12 }];
  for (const [ek, beklenen] of [[[], 2], [[{ id: 3, active: true, lastAccessed: 10, windowId: 13 }], 3]]) for (const gorunum of ['hearings', 'notes-hatirlatma']) {
    const h = duzenek({ yerel: { ...ACIK, uhdHatirlatmaDurum: { gun: '2026-12-28', gorunum } }, sekmeler: [...sekmeler, ...ek], alarm: true });
    await h.tikla('uhd-gunluk');
    assert.deepEqual(h.cagrilar, [['clear', 'uhd-gunluk'], ['query', { url: 'https://avukat.uyap.gov.tr/*' }],
      ['sendMessage', beklenen, { type: 'uhd-panel', action: 'view', view: gorunum }, { frameId: 0 }],
      ['update', beklenen, { active: true }], ['pencere-one', beklenen + 10, { focused: true }]]);
  }
});

test('tıklama, sekme yanıt vermezse: istek uhdPending olarak bırakılır, sayfa yenilenmez', async () => {
  const at = an(PAZARTESI).getTime();
  for (const yanit of [async () => { throw new Error('Receiving end does not exist'); }, async () => ({ ok: false }), () => new Promise(() => {})]) {
    const h = duzenek({ yerel: { ...ACIK, uhdHatirlatmaDurum: { gun: '2026-12-28', gorunum: 'notes-hatirlatma' } }, sekmeler: [{ id: 5, active: true, windowId: 1 }], alarm: true });
    h.sekmeYaniti = yanit;
    await h.tikla('uhd-gunluk');
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual(h.cagrilar.slice(3), [['set', { uhdPending: { type: 'view', view: 'notes-hatirlatma', at } }], ['update', 5, { active: true }], ['pencere-one', 1, { focused: true }]]);
  }
  // Donmuş sekme öne gelince ilk iletiyi yanıtlarsa bırakılan istek silinir: görünüm sonraki sayfada bir daha açılmaz.
  const h = duzenek({ yerel: ACIK, sekmeler: [{ id: 5, active: false, windowId: 1 }], alarm: true });
  let coz;
  h.sekmeYaniti = () => new Promise(resolve => { coz = resolve; });
  await h.tikla('uhd-gunluk');
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.ok(h.depo.uhdPending);
  coz({ ok: true });
  await h.bekle();
  assert.equal(h.depo.uhdPending, undefined);
});

test('tıklama, UYAP sekmesi yokken: istek yazılır ve ana adres açılır; pencere yoksa yeni pencere açılır', async () => {
  const h = duzenek({ yerel: ACIK, alarm: true });
  await h.tikla('uhd-gunluk');
  // Görünümü okunamayan durum duruşmaları açar. Giriş adresi açılmaz: oturum açıkken istek orada silinirdi.
  assert.deepEqual(h.cagrilar.slice(2), [['set', { uhdPending: { type: 'view', view: 'hearings', at: an(PAZARTESI).getTime() } }], ['tab', { url: 'https://avukat.uyap.gov.tr/' }]]);
  assert.ok(!JSON.stringify(h.cagrilar).includes('/giris'));
  const penceresiz = duzenek({ yerel: ACIK, alarm: true });
  penceresiz.sekmeAcilir = false;
  await penceresiz.tikla('uhd-gunluk');
  assert.deepEqual(penceresiz.cagri('pencere'), [[{ url: 'https://avukat.uyap.gov.tr/' }]]);
  const deneme = duzenek({ yerel: ACIK, alarm: true });
  await deneme.tikla('uhd-gunluk-deneme');
  assert.deepEqual(deneme.cagrilar, [['clear', 'uhd-gunluk-deneme']], 'deneme bildirimi yalnız kapanır');
});

test('denetim ağ isteği göndermez, sekme açmaz ve sekmelere ileti göndermez', async t => {
  const asil = globalThis.fetch;
  let istek = 0;
  globalThis.fetch = async () => { istek++; throw new Error('ağ isteği yapılmamalı'); };
  t.after(() => { globalThis.fetch = asil; });
  const h = duzenek({ yerel: DOLU, sekmeler: [{ id: 1, active: true }], alarm: true });
  await h.calisan.denetle();
  assert.deepEqual([istek, h.adlar()], [0, ['create', 'yaz']]);
  assert.doesNotMatch(fs.readFileSync(MODUL, 'utf8'), /fetch|XMLHttpRequest|\.ajx/);
});
