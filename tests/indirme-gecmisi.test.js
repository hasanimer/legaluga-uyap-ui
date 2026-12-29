const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/extension/indirme-gecmisi.js');
const vm = require('node:vm');
const fs = require('node:fs');

// Sentetik özetler: dosya no ve birim gerçek değildir; evrak listesi ve kimlik taşımaz.
const ozet = (extra = {}) => ({ id: 'plan-a', fileKey: 'file-a', rec: { dosyaNo: '2031/100', birimAdi: 'Sentetik İcra Dairesi' },
  status: 'running', phase: 'fetching', saved: 100, total: 300, inPart: 12, partCount: 1, partBytes: 900, currentTitle: 'Bilirkişi Raporu',
  elapsedMs: 1000, updatedAt: 1000, lastPart: { downloadId: 7, filename: 'a.zip', completedAt: 900 }, error: '', ...extra });
const plan = (extra = {}) => ({ id: 'plan-a', fileKey: 'file-a', createdAt: 10, updatedAt: 2000, cursor: 200,
  targets: Array.from({ length: 300 }, (_, i) => ({ k: String(i) })), parts: [{ downloadId: 8, filename: 'b.zip', completedAt: 1990, skipped: [3] }],
  pendingDownload: null, ...extra });
const kaydet = (d, ogeler, now, sekme = 5) => G.uygula(d, { tur: 'kaydet', ogeler, sekme }, now);

test('sekmenin özeti hesaba bağlı geçmişe yazılır; sahibi ve sekmesi kaydedilir, değişmeyen yazı yeni nesne üretmez', () => {
  const item = G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 });
  const d = kaydet(null, [item], 1000);
  assert.equal(d.ogeler['file-a'].status, 'running');
  assert.deepEqual(d.ogeler['file-a'].sahip, { oturum: 'tab-a', sekme: 5, nabiz: 1000 });
  assert.equal(kaydet(d, [item], 1000), d, 'aynı özet yazı gerektirmez');
  // Tek ZIP kendi anahtarıyla durur, parçalı indirmeyle çakışmaz.
  const zip = G.ozetten({ ...ozet(), kind: 'zip', status: 'complete', phase: 'idle' }, { oturum: 'tab-a', now: 1000 });
  assert.equal(kaydet(d, [zip], 1000).ogeler['zip:file-a'].tur, 'zip');
  // Geçersiz anahtar ya da dosya girmez.
  assert.equal(G.oge({ ...item, anahtar: 'baska' }), null);
});

test('canlı başka sekmenin işine, ondan ileri olmayan özet yazılamaz; sahipsiz işi devralan sekme yazabilir', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000);
  // B sekmesi aynı dosyayı başlatmaya çalıştı, kilit başka sekmede: duraklatılmış özeti sürenin üstüne yazılmaz.
  const b = G.ozetten(ozet({ status: 'paused', phase: 'idle', saved: 100, error: 'Bu dosyanın indirmesi başka bir UYAP sekmesinde sürüyor.' }), { oturum: 'tab-b', now: 2000 });
  assert.equal(kaydet(d, [b], 2000, 6), d);
  // A'nın nabzı kesildi (sekme çöktü): B'nin yazısı kabul edilir.
  const sonra = 1000 + G.SAHIPSIZ_MS + 1;
  d = kaydet(d, [G.ozetten(ozet({ status: 'running', saved: 100 }), { oturum: 'tab-b', now: sonra })], sonra, 6);
  assert.equal(d.ogeler['file-a'].sahip.oturum, 'tab-b');
});

test('aynı planda diske kaydedilen sayı ve parça sayısı geri gitmez; yeni plan baştan yazılır', () => {
  let d = G.uygula(null, { tur: 'plan', job: plan(), rec: { dosyaNo: '2031/100', birimAdi: 'Sentetik' } }, 3000);
  assert.equal(d.ogeler['file-a'].saved, 200);
  assert.equal(d.ogeler['file-a'].skipped, 1);
  d = kaydet(d, [G.ozetten(ozet({ saved: 150 }), { oturum: 'tab-a', now: 3001 })], 3001);
  assert.equal(d.ogeler['file-a'].saved, 200, 'sekmenin eski sayısı service worker kaydını geri almaz');
  assert.equal(d.ogeler['file-a'].lastPart.downloadId, 8);
  d = kaydet(d, [G.ozetten(ozet({ id: 'plan-b', saved: 0, partCount: 0, lastPart: null }), { oturum: 'tab-a', now: 3002 })], 3002);
  assert.equal(d.ogeler['file-a'].saved, 0);
});

test('geçmiş notla geçilen ekleri ve plana alınamayan evrak sayısını ayrı tutar; alanı olmayan eski plan 0 sayılır', () => {
  // 3. ve 7. hedef ek, 5. hedef ana evrak; üçü de notla geçildi. Planda 2 evrak aynı bilgileri taşıdığı için yok.
  const targets = Array.from({ length: 300 }, (_, i) => [3, 7].includes(i) ? { k: `${i}|ek|0`, ana: { k: String(i) } } : { k: String(i) });
  let d = G.uygula(null, { tur: 'plan', job: plan({ targets, dusen: 2, parts: [{ downloadId: 8, filename: 'b.zip', completedAt: 1990, skipped: [3, 5, 7] }] }) }, 3000);
  assert.equal(d.ogeler['file-a'].skipped, 3); assert.equal(d.ogeler['file-a'].skippedEk, 2); assert.equal(d.ogeler['file-a'].dusen, 2);
  // Sekmenin özeti alanları taşır; aynı planın eski özeti sayıları geri almaz.
  d = kaydet(d, [G.ozetten(ozet({ saved: 150, skipped: 1, skippedEk: 0, dusen: 2 }), { oturum: 'tab-a', now: 3001 })], 3001);
  assert.equal(d.ogeler['file-a'].skippedEk, 2); assert.equal(d.ogeler['file-a'].dusen, 2);
  // Ek sayısı atlanan sayıyı aşamaz; alanı olmayan eski plan ve özet 0 sayılır.
  assert.equal(G.oge({ ...d.ogeler['file-a'], skipped: 1, skippedEk: 5 }).skippedEk, 1);
  const eski = G.uygula(null, { tur: 'plan', job: plan() }, 3000).ogeler['file-a'];
  assert.equal(eski.skipped, 1); assert.equal(eski.skippedEk, 0); assert.equal(eski.dusen, 0);
  assert.equal(G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 }).dusen, 0);
  // Hepsinin indiği doğrulanamayan eşler de plandan ve özetten sayılır, eski özet sayıyı geri almaz.
  assert.equal(eski.karisik, 0);
  d = G.uygula(null, { tur: 'plan', job: plan({ targets, parts: [{ downloadId: 8, filename: 'b.zip', completedAt: 1990, karisik: [1, 2] }] }) }, 3000); assert.equal(d.ogeler['file-a'].karisik, 2);
  d = kaydet(d, [G.ozetten(ozet({ saved: 150 }), { oturum: 'tab-a', now: 3001 })], 3001); assert.equal(d.ogeler['file-a'].karisik, 2);
  assert.equal(G.ozetten(ozet({ karisik: 3 }), { oturum: 'tab-a', now: 1000 }).karisik, 3);
});

test('service worker parça kaydı sekme kapalıyken de ilerlemeyi ve tamamlanmayı yazar; plan silinince kayıt düşer', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000);
  d = G.uygula(d, { tur: 'plan', job: plan({ cursor: 300 }) }, 4000);
  assert.equal(d.ogeler['file-a'].status, 'complete');
  assert.equal(d.ogeler['file-a'].rec.dosyaNo, '2031/100', 'etiket korunur');
  assert.equal(G.uygula(d, { tur: 'planSil', fileKey: 'file-a', id: 'baska' }), d);
  assert.equal(G.uygula(d, { tur: 'planSil', fileKey: 'file-a', id: 'plan-a' }).ogeler['file-a'], undefined);
  // Eski plan geçmişte yoksa bir kez özetlenir; varsa dokunulmaz.
  assert.equal(G.uygula(d, { tur: 'plan', yalnizYoksa: true, job: plan({ cursor: 1 }) }), d);
});

test('kapanan sekmenin süren işi "Yarım kaldı" olur; canlı başka sekmenin işi uzak görünür', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000, 5);
  let [state] = G.birlestir([], d, { oturum: 'tab-b', now: 2000 });
  assert.equal(state.uzak, true);
  assert.equal(state.status, 'running');
  assert.equal(state.sahip, undefined, 'sahip bilgisi ekrana taşınmaz');
  d = G.uygula(d, { tur: 'sekmeKapandi', sekme: 5 }, 2500);
  [state] = G.birlestir([], d, { oturum: 'tab-b', now: 2600 });
  assert.equal(state.yarim, true);
  assert.equal(state.status, 'paused');
  assert.equal(state.inPart, 0, 'diske yazılmamış evraklar yarım kayıtta sayılmaz');
  // Nabzı kesilen iş de (çöken sekme) eşik dolunca yarım sayılır.
  const d2 = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000);
  assert.equal(G.birlestir([], d2, { oturum: 'tab-b', now: 1000 + G.SAHIPSIZ_MS - 1 })[0].uzak, true);
  assert.equal(G.birlestir([], d2, { oturum: 'tab-b', now: 1000 + G.SAHIPSIZ_MS + 1 })[0].yarim, true);
  // Saat ileriyken yazılan nabız, saat düzelince çöken sekmenin işini saatlerce "başka sekmede sürüyor" göstermez; saniyelik fark canlıdır.
  const ileri = 1000 + 3 * 3600000, d3 = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: ileri })], ileri);
  assert.equal(G.birlestir([], d3, { oturum: 'tab-b', now: ileri - 5000 })[0].uzak, true);
  assert.equal(G.birlestir([], d3, { oturum: 'tab-b', now: 1000 })[0].yarim, true);
  // Sahipsiz tek ZIP sürdürülemez: hata olarak kalır.
  const z = kaydet(null, [G.ozetten({ ...ozet(), kind: 'zip' }, { oturum: 'tab-a', now: 1000 })], 1000);
  assert.equal(G.birlestir([], z, { oturum: 'tab-b', now: 1000 + G.SAHIPSIZ_MS + 1 })[0].status, 'error');
});

test('liste: bu sekmede süren iş yerel özetle, başka sekmede sürenler depodan; önce sürenler, sonra en yeniler', () => {
  let d = kaydet(null, [G.ozetten(ozet({ fileKey: 'file-b', updatedAt: 500, status: 'complete', phase: 'idle' }), { oturum: 'tab-a', now: 500 })], 500);
  d = kaydet(d, [G.ozetten(ozet({ fileKey: 'file-c', updatedAt: 900, status: 'error', phase: 'idle', error: 'UYAP evrakı vermedi.' }), { oturum: 'tab-a', now: 900 })], 900);
  const yerel = [ozet({ updatedAt: 100, inPart: 40 })];
  const liste = G.birlestir(yerel, d, { oturum: 'tab-b', now: 1000 });
  assert.deepEqual(liste.map(s => s.key), ['file-a', 'file-c', 'file-b']);
  assert.equal(liste[0].inPart, 40);
  // Yerelde yalnız izlenen plan, depodaki yarım bilgisini ve hatasını kaybetmez.
  const yarim = kaydet(null, [G.ozetten(ozet({ error: 'UYAP yanıt vermedi.' }), { oturum: 'tab-a', now: 1 })], 1);
  const [s] = G.birlestir([ozet({ status: 'paused', phase: 'idle', updatedAt: 5, error: '' })], yarim, { oturum: 'tab-b', now: 1 + G.SAHIPSIZ_MS + 5 });
  assert.equal(s.yarim, true);
  assert.equal(s.error, 'UYAP yanıt vermedi.');
});

test('başka sekmenin duraklatma isteği sahibi gördüğünü bildirene kadar korunur; nabız yazısı isteği silmez', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000);
  d = G.uygula(d, { tur: 'istek', anahtar: 'file-a', no: 'istek-1' }, 1100);
  assert.equal(d.ogeler['file-a'].istek.no, 'istek-1');
  d = kaydet(d, [G.ozetten(ozet({ inPart: 13 }), { oturum: 'tab-a', now: 1200 })], 1200);
  assert.equal(d.ogeler['file-a'].istek.no, 'istek-1');
  d = kaydet(d, [{ ...G.ozetten(ozet({ status: 'paused', phase: 'idle' }), { oturum: 'tab-a', now: 1300 }), istekTamam: 'istek-1' }], 1300);
  assert.equal(d.ogeler['file-a'].istek, null);
  // Durmuş işe istek yazılmaz.
  assert.equal(G.uygula(d, { tur: 'istek', anahtar: 'file-a', no: 'istek-2' }, 1400), d);
});

test('güvenlik sınırı yalnız en eski bitmiş kayıtları düşürür; süren ve yarım işler kalır', () => {
  const ogeler = [];
  for (let i = 0; i < G.AZAMI; i++) ogeler.push(G.ozetten(ozet({ fileKey: `f${i}`, status: 'complete', phase: 'idle', updatedAt: i + 1 }), { oturum: 'tab-a', now: i + 1 }));
  let d = null;
  for (let i = 0; i < ogeler.length; i += 100) d = kaydet(d, ogeler.slice(i, i + 100), 5000);
  d = kaydet(d, [G.ozetten(ozet({ fileKey: 'surer', updatedAt: 1 }), { oturum: 'tab-a', now: 5000 })], 5000);
  assert.equal(Object.keys(d.ogeler).length, G.AZAMI);
  assert.ok(d.ogeler.surer);
  assert.equal(d.ogeler.f0, undefined);
});

test('pencere zamanlayıcıları ile tek ZIP ilerlemesi ve diğer sekmenin işi panele ulaşır', async () => {
  const pencere = vm.createContext({});
  const kok = vm.runInContext('globalThis', pencere);
  const kurulu = new Set();
  // Chrome, pencere zamanlayıcısına başka bir nesne alıcı olarak verildiğinde çağrıyı reddeder.
  for (const ad of ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval']) {
    pencere[ad] = function (id) {
      'use strict';
      if (this !== undefined && this !== kok) throw new TypeError('Illegal invocation');
      if (ad.startsWith('clear')) return kurulu.delete(id);
      const yeni = Symbol(ad);
      kurulu.add(yeni);
      return yeni;
    };
  }
  vm.runInContext(fs.readFileSync(require.resolve('../src/extension/indirme-gecmisi.js'), 'utf8'), pencere);
  let yerel = [], yay, degisti, liste;
  const sync = pencere.UHDIndirmeGecmisi.esitle({
    oturum: 'tab-a', oku: async () => null, kaydet: async () => {}, now: () => 1000,
    yerelListe: () => yerel, yerelDinle: fn => { yay = fn; }, dinle: fn => { degisti = fn; }
  });
  sync.subscribe(s => { liste = s; });
  yerel = [ozet({ kind: 'zip', saved: 0 })];
  yay();
  yerel[0].saved = 9;
  yay();
  assert.equal(liste[0].saved, 9);
  assert.equal(kurulu.size, 2);
  await sync.bosalt();
  yerel = [];
  yay();
  assert.equal(kurulu.size, 0);
  degisti(kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-b', now: 1000 })], 1000));
  assert.equal(liste[0].uzak, true);
  sync.kapat();
  assert.equal(kurulu.size, 0);
});

// Eşitleyici: iki sekme aynı depoyu paylaşır. Depo yazısı her iki sekmeye yayınlanır (service worker yayını gibi), yazılar
// gecikmeli gelebilir (yoğun saatte service worker meşgul).
function ortakDepo({ gecikme = 0 } = {}) {
  let deger = null;
  const dinleyiciler = new Set(), yazilar = [];
  const bekle = () => new Promise(resolve => setTimeout(resolve, gecikme));
  return {
    get deger() { return deger; },
    yazilar,
    sekme(oturum, sekme, saat) {
      const yerel = { liste: [], dinleyiciler: new Set() };
      const istekler = [], unutulan = [];
      const sync = G.esitle({
        oturum,
        oku: async () => { await bekle(); return deger; },
        async kaydet(ogeler) { await bekle(); yazilar.push(ogeler); const sonraki = G.uygula(deger, { tur: 'kaydet', ogeler, sekme }, saat.now); if (sonraki !== deger) { deger = sonraki; for (const fn of dinleyiciler) fn(deger); } },
        dinle: fn => { dinleyiciler.add(fn); return () => dinleyiciler.delete(fn); },
        yerelListe: () => yerel.liste,
        yerelDinle: fn => { yerel.dinleyiciler.add(fn); return () => yerel.dinleyiciler.delete(fn); },
        duraklat: key => istekler.push(key),
        unut: key => unutulan.push(key),
        now: () => saat.now, setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)), clearTimeout,
        setInterval: () => 0, clearInterval: () => {}
      });
      const yay = liste => { yerel.liste = liste; for (const fn of yerel.dinleyiciler) fn(liste); };
      return { sync, yay, istekler, unutulan };
    },
    istek(anahtar, no, saat) { deger = G.uygula(deger, { tur: 'istek', anahtar, no }, saat.now); for (const fn of dinleyiciler) fn(deger); },
    sil(anahtar) { deger = G.uygula(deger, { tur: 'sil', anahtar }); for (const fn of dinleyiciler) fn(deger); }
  };
}
const bekleKosul = async (kosul, ms = 2000) => { const son = Date.now() + ms; while (!kosul()) { if (Date.now() > son) throw new Error('koşul gerçekleşmedi'); await new Promise(r => setTimeout(r, 5)); } };

test('iki sekme: A’da süren indirme B’nin listesinde canlı görünür; A duraklatma isteğini uygular; kaldırma iki sekmede de düşer', async () => {
  const saat = { now: 10000 }, depo = ortakDepo({ gecikme: 30 });   // yoğun saat: her depo işlemi 30 ms gecikir
  const a = depo.sekme('tab-a', 1, saat), b = depo.sekme('tab-b', 2, saat);
  const bListesi = [];
  b.sync.subscribe(liste => bListesi.push(liste));
  a.yay([ozet({ updatedAt: 10000 })]);
  await bekleKosul(() => bListesi.at(-1)?.[0]?.uzak === true);
  assert.equal(bListesi.at(-1)[0].inPart, 12);
  // İlerleme B'ye de yansır.
  a.yay([ozet({ updatedAt: 10001, saved: 200, partCount: 2, inPart: 0 })]);
  await bekleKosul(() => bListesi.at(-1)?.[0]?.saved === 200);
  // B duraklat dedi: A isteği bir kez uygular, istek kalkar.
  depo.istek('file-a', 'istek-1', saat);
  await bekleKosul(() => a.istekler.length === 1);
  a.yay([ozet({ status: 'paused', phase: 'idle', updatedAt: 10002, saved: 200, inPart: 0 })]);
  await bekleKosul(() => depo.deger.ogeler['file-a'].status === 'paused' && depo.deger.ogeler['file-a'].istek === null);
  assert.equal(a.istekler.length, 1);
  // B listeden kaldırdı: A'nın bellekteki (sürmeyen) kaydı da unutulur.
  depo.sil('file-a');
  await bekleKosul(() => a.unutulan.includes('file-a'));
  assert.equal(b.sync.list().length, 0);
  a.sync.kapat(); b.sync.kapat();
});

test('yeni açılan sekme süren, biten ve yarım kalan indirmeleri depodan görür; sürmeyen izlenen plan depoyu ezmez', async () => {
  const saat = { now: 10000 }, depo = ortakDepo();
  const a = depo.sekme('tab-a', 1, saat);
  a.yay([ozet({ fileKey: 'bitti', status: 'complete', phase: 'idle', saved: 300 }), ozet({ fileKey: 'surer' })]);
  await bekleKosul(() => depo.deger?.ogeler.bitti && depo.deger.ogeler.surer);
  saat.now += G.SAHIPSIZ_MS + 1;   // A sekmesi çöktü, nabız kesildi
  const c = depo.sekme('tab-c', 3, saat);
  await bekleKosul(() => c.sync.list().length === 2);
  const liste = c.sync.list();
  assert.equal(liste.find(s => s.key === 'surer').yarim, true);
  assert.equal(liste.find(s => s.key === 'bitti').status, 'complete');
  // C yalnız planı izliyor (Toplu İndir sekmesi açıldı): yarım kaydın üstüne yazmaz.
  const yazi = depo.yazilar.length;
  c.yay([ozet({ fileKey: 'surer', status: 'paused', phase: 'idle', inPart: 0 })]);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(depo.yazilar.length, yazi);
  a.sync.kapat(); c.sync.kapat();
});

test('biten yerel ZIP, aynı dosyayı başka sekmede yeniden indiren işi durdurmaya engel olmaz', () => {
  const key = 'zip:file-a', istekler = [];
  const yerel = { state: ozet({ kind: 'zip', id: '', status: 'complete', phase: 'idle', saved: 300 }), stop: null };
  const zipJobs = new Map([[key, yerel]]);
  let degisti, durdu = 0;
  const panel = G.gorunum({
    manager: { pause: () => assert.fail('ZIP isteği parçalı indirme motoruna gitmemeli') },
    storage: { indirmeListesi: async () => null, indirmeKaydet: async () => {}, indirmeIstek: k => istekler.push(k) },
    onChanged: { addListener: fn => { degisti = d => fn({ [G.ANAHTAR]: { newValue: d } }, 'local'); } },
    zipJobs, yerelListe: () => [...zipJobs.values()].map(j => j.state), yerelDinle() {}, uuid: () => 'tab-b'
  });
  const now = Date.now(), suren = ozet({ kind: 'zip', id: '', updatedAt: now });
  const depo = kaydet(null, [G.ozetten(suren, { oturum: 'tab-a', now })], now);
  try {
    panel.pause(key);
    degisti(depo);
    assert.equal(panel.list()[0].uzak, true);
    panel.pause(key);
    assert.deepEqual(istekler, [key]);
    // A'ya giden istek B'de yeni başlayan aynı dosyanın ZIP'ini etkilemez.
    zipJobs.set(key, { state: suren, stop: () => { durdu++; } });
    degisti(G.uygula(depo, { tur: 'istek', anahtar: key, no: 'istek-1' }, now));
    assert.equal(durdu, 0);
    panel.pause(key);
    assert.equal(durdu, 1);
    assert.deepEqual(istekler, [key]);
  } finally {
    zipJobs.clear();
    degisti(null);
  }
});

test('tek ZIP koşuları plan paylaşmaz, daha çok evrak alan başka sekme durdurma isteğini devralamaz', () => {
  const zip = saved => ozet({ kind: 'zip', id: '', saved });
  const d = kaydet(null, [G.ozetten(zip(1), { oturum: 'tab-a', now: 1000 })], 1000);
  const istek = G.uygula(d, { tur: 'istek', anahtar: 'zip:file-a', no: 'istek-1' }, 1100);
  assert.equal(kaydet(istek, [G.ozetten(zip(2), { oturum: 'tab-b', now: 1200 })], 1200, 6), istek);
});

test('aynı sekmede yeni sayfa (yenileme) eski oturumun işini devralır; başka sekme devralamaz', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'eski', now: 1000 })], 1000, 5);
  // Yenilenen sayfa duraklattı: kaydedilen sayı artmasa da aynı sekmeden yazı kabul edilir.
  const duran = G.ozetten(ozet({ status: 'paused', phase: 'idle', inPart: 0 }), { oturum: 'yeni', now: 2000 });
  assert.equal(kaydet(d, [duran], 2000, 6), d, 'başka sekme canlı işi ezemez');
  d = kaydet(d, [duran], 2000, 5);
  assert.equal(d.ogeler['file-a'].status, 'paused');
  // Yeni sayfa açılınca aynı sekmenin eski oturumu bırakılır: o işi kendi işi gibi "başka sekmede sürüyor" göstermez.
  let e = kaydet(null, [G.ozetten(ozet(), { oturum: 'eski', now: 1000 })], 1000, 5);
  e = G.uygula(e, { tur: 'sekmeKapandi', sekme: 5, oturum: 'yeni' }, 1500);
  assert.equal(e.ogeler['file-a'].sahip.kapandi, true);
  const [s] = G.birlestir([], e, { oturum: 'yeni', now: 1600 });
  assert.equal(s.uzak, undefined); assert.equal(s.yarim, true);
  // Yeni oturumun kendi kaydı bırakılmaz.
  const f = kaydet(null, [G.ozetten(ozet(), { oturum: 'yeni', now: 1000 })], 1000, 5);
  assert.equal(G.uygula(f, { tur: 'sekmeKapandi', sekme: 5, oturum: 'yeni' }, 1500), f);
});

test('duraklatma isteği sahip, plan ya da durum değişince düşer; sonraki devamı durdurmaz', () => {
  let d = kaydet(null, [G.ozetten(ozet(), { oturum: 'tab-a', now: 1000 })], 1000, 5);
  d = G.uygula(d, { tur: 'istek', anahtar: 'file-a', no: 'X' }, 1100);
  // A isteği görmeden kendisi duraklattı: istek düşer.
  const duran = G.uygula(d, { tur: 'kaydet', sekme: 5, ogeler: [G.ozetten(ozet({ status: 'paused', phase: 'idle' }), { oturum: 'tab-a', now: 1200 })] }, 1200);
  assert.equal(duran.ogeler['file-a'].istek, null);
  // A çöktü; B işi devraldı: istek B'nin işine taşınmaz.
  const sonra = 1000 + G.SAHIPSIZ_MS + 1;
  const devralan = G.uygula(d, { tur: 'kaydet', sekme: 6, ogeler: [G.ozetten(ozet(), { oturum: 'tab-b', now: sonra })] }, sonra);
  assert.equal(devralan.ogeler['file-a'].istek, null);
  // Sekme kapanınca da düşer.
  assert.equal(G.uygula(d, { tur: 'sekmeKapandi', sekme: 5 }, 1300).ogeler['file-a'].istek, null);
});

test('onay bekleyen indirmenin bekleme metni, sahibi kapanınca silinir: kart “Yarım kaldı” der', () => {
  const bekleyen = ozet({ status: 'paused', phase: 'idle', inPart: 0, retryAt: 400000, error: 'UYAP oturumu kapanmış. İndirme onayınızı bekliyor; sürdürmek için “Kaldığı yerden devam et”e basın.' });
  const d = kaydet(null, [G.ozetten(bekleyen, { oturum: 'tab-a', now: 1000 })], 1000, 5);
  assert.match(G.birlestir([], d, { oturum: 'tab-b', now: 2000 })[0].error, /onayınızı bekliyor/);
  const [s] = G.birlestir([], G.uygula(d, { tur: 'sekmeKapandi', sekme: 5 }, 3000), { oturum: 'tab-b', now: 3001 });
  assert.deepEqual([s.yarim, s.error], [true, 'UYAP oturumu kapanmış.']);
});

test('kendiliğinden devam bekleyen iş: sahibi canlıyken söz görünür; sekme kapanınca ya da nabız kesilince "Yarım kaldı" olur ve söz silinir', () => {
  const bekleyen = ozet({ status: 'paused', phase: 'idle', inPart: 0, retryAt: 400000, error: 'UYAP’a ulaşılamadı. Saat 14:35 civarında kaldığı yerden kendiliğinden sürecek.' });
  let d = kaydet(null, [G.ozetten(bekleyen, { oturum: 'tab-a', now: 1000 })], 1000, 5);
  let [s] = G.birlestir([], d, { oturum: 'tab-b', now: 2000 });
  assert.equal(s.yarim, undefined); assert.match(s.error, /kendiliğinden sürecek/);
  [s] = G.birlestir([], d, { oturum: 'tab-b', now: 1000 + G.SAHIPSIZ_MS + 1 });
  assert.equal(s.yarim, true); assert.equal(s.retryAt, 0); assert.equal(s.error, 'UYAP’a ulaşılamadı.');
  d = G.uygula(d, { tur: 'sekmeKapandi', sekme: 5 }, 3000);
  assert.equal(d.ogeler['file-a'].retryAt, 0); assert.doesNotMatch(d.ogeler['file-a'].error, /kendiliğinden/);
  assert.equal(G.birlestir([], d, { oturum: 'tab-b', now: 3001 })[0].yarim, true);
});

test('ilk okuma düşerse sekme yalnız süren işini yazar, başka sekmenin kaydını ezmez ve okumayı yineler', async () => {
  const yazilar = [];
  let okuma = 0, zaman = null;
  const sync = G.esitle({ oturum: 'tab-c', oku: async () => { okuma++; throw new Error('depo kapalı'); }, kaydet: async ogeler => { yazilar.push(...ogeler); },
    dinle: () => () => {}, yerelListe: () => [ozet({ fileKey: 'izlenen', status: 'paused', phase: 'idle' }), ozet({ fileKey: 'surer' })],
    yerelDinle: () => () => {}, duraklat() {}, unut() {}, now: () => 1000,
    setTimeout: (fn, ms) => { if (ms >= 30000) zaman = fn; else setTimeout(fn, 1); return 1; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {} });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(yazilar.map(x => x.anahtar), ['surer']);
  assert.equal(typeof zaman, 'function', 'okuma yeniden denenmek üzere kuruldu');
  zaman(); await new Promise(r => setTimeout(r, 5));
  assert.equal(okuma, 2);
  sync.kapat();
});

test('veriler silinince önceden başlamış iş geçmişe geri yazılmaz; yeni iş ve yedekten dönen iş yazılır', async () => {
  const kur = async depodaKalan => {
    let deger = null, yerel = [], degisti, epochDegisti, yay; const yazilar = [];
    const sync = G.esitle({ oturum: 'tab-a', oku: async () => deger, epochOku: async () => 'e1', kaydet: async (ogeler, epoch) => { yazilar.push([epoch, ...ogeler.map(x => x.status)]); },
      dinle: (fn, e) => { degisti = fn; epochDegisti = e; }, yerelListe: () => yerel, yerelDinle: fn => { yay = fn; }, duraklat() {}, unut() {},
      now: () => 1000, setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)), clearTimeout, setInterval: () => 0, clearInterval() {} });
    const goster = async (...liste) => { yerel = liste; yay(); await new Promise(r => setTimeout(r, 25)); };
    await goster(ozet({ kind: 'zip', id: '' }));
    assert.deepEqual(yazilar.splice(0), [['e1', 'running']]);
    deger = depodaKalan ? kaydet(null, [G.ozetten(yerel[0], { oturum: 'tab-a', now: 1000 })], 1000) : null;
    epochDegisti('e2'); degisti(deger);
    await goster(ozet({ kind: 'zip', id: '', saved: 101 })); await goster(ozet({ kind: 'zip', id: '', status: 'paused', phase: 'idle' }));
    return { yazilar, goster, sync };
  };
  const silinen = await kur(false); assert.deepEqual(silinen.yazilar, []);
  await silinen.goster(ozet({ kind: 'zip', id: '', saved: 0 })); assert.deepEqual(silinen.yazilar, [['e2', 'running']], 'yeni iş yazılır'); silinen.sync.kapat();
  const yedek = await kur(true); assert.deepEqual(yedek.yazilar.at(-1), ['e2', 'paused']); yedek.sync.kapat();
});

const surumluSekme = (o = {}) => {
  let yerel = [], yay, depoda, degisti; const s = { deger: null, surum: 'e1', yazilar: [], reddedilen: 0 };
  s.sync = G.esitle({ oturum: 'tab-a', oku: async () => { await o.bekle?.(); return s.deger; }, epochOku: async () => s.surum,
    kaydet: async (ogeler, epoch) => { if (epoch !== s.surum) { s.reddedilen++; throw Object.assign(new Error('geç'), { code: 'gec-yazi' }); }
      s.yazilar.push(...ogeler.map(x => x.status)); s.deger = kaydet(s.deger, ogeler, 1000); depoda(s.deger); },
    dinle: (fn, e) => { depoda = fn; degisti = e; }, yerelListe: () => yerel, yerelDinle: fn => { yay = fn; }, duraklat() {}, unut() {},
    now: () => 1000, setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)), clearTimeout, setInterval: () => 0, clearInterval() {} });
  s.goster = async (item, ms = 25) => { yerel = [ozet(item)]; yay(); await new Promise(r => setTimeout(r, ms)); };
  s.yayin = surum => { s.surum = surum; degisti(surum); };
  return s;
};

test('yedekten dönülürken biten işin son durumu yazılır; geçmiş kartı sürüyor kalmaz', async () => {
  const kapi = { bekle: null }, s = surumluSekme({ bekle: () => kapi.bekle });
  await s.goster({ kind: 'zip', id: '' });
  let ac; kapi.bekle = new Promise(r => { ac = r; });
  s.yayin('e2'); await s.goster({ kind: 'zip', id: '', status: 'paused', phase: 'idle' }); ac(); await new Promise(r => setTimeout(r, 25));
  assert.deepEqual(s.yazilar, ['running', 'paused']); s.sync.kapat();
});

test('sürüm yayınını kaçıran sekme dönüşte sürümü yeniden okur; reddedilen yazı da sürümü tazeler', async () => {
  const s = surumluSekme(); await s.goster({ id: 'eski', status: 'paused', phase: 'idle' });
  s.surum = 'e2'; s.deger = null; await s.sync.surumYenile(); await s.goster({ id: 'yeni' });
  assert.deepEqual([s.yazilar, s.reddedilen], [['paused', 'running'], 0]);
  s.surum = 'e3'; await s.goster({ id: 'yeni', saved: 50 }, 60); assert.equal(s.reddedilen, 1);
  await s.goster({ id: 'sonraki' }); assert.equal(s.yazilar.at(-1), 'running'); assert.equal(s.reddedilen, 1); s.sync.kapat();
});

test('korumanın durdurduğu iş geçmişte işaretli kalır; sayfa yenilenince yerel planın yerine görünür, süren ve biten işte bulunmaz', () => {
  const durmus = G.ozetten(ozet({ status: 'paused', phase: 'idle', inPart: 0, koruma: 900 }), { oturum: 'tab-a', now: 1000 });
  assert.equal(durmus.koruma, 900);
  for (const koruma of [0, -1, 'x', null, undefined]) assert.equal('koruma' in G.ozetten(ozet({ status: 'paused', phase: 'idle', koruma }), { now: 1000 }), false);
  assert.equal('koruma' in G.ozetten(ozet({ koruma: 900 }), { now: 1000 }), false, 'süren iş');
  assert.equal('koruma' in G.ozetten(ozet({ status: 'complete', phase: 'idle', koruma: 900 }), { now: 1000 }), false, 'biten iş');
  const d = kaydet(null, [durmus], 1000), yerel = ozet({ status: 'paused', phase: 'idle', inPart: 0, updatedAt: 3000 });
  const tek = local => G.birlestir(local, d, { oturum: 'tab-b', now: 3000 })[0];
  assert.equal(tek([]).koruma, 900);
  assert.equal(tek([yerel]).koruma, 900, 'yalnız planı izleyen yeni sayfa nedeni siler');
  assert.equal(tek([{ ...yerel, id: 'plan-b' }]).koruma, undefined, 'başka planın nedeni taşınmaz');
  assert.equal(tek([ozet({ updatedAt: 3000 })]).koruma, undefined, 'sürdürülen iş');
  assert.equal(tek([{ ...yerel, status: 'complete' }]).koruma, undefined);
});
