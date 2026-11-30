const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/extension/hesap-kimligi.js'), 'utf8');

// Sekme taklidi: oturum, oturum revizyonu, üst çubuktaki ad ve saat elle değişir; depo yanıtı sıradan alınır.
// depo: pencere profilinde ortak giriş kaydı (UYAP'ın sayfa deposu); verilirse kayit bağımlılığı ondan okur.
function harness({ ad = 'Ayşe Yılmaz', yanitlar = [], depo = null, etkin = () => true } = {}) {
  const sayfa = { acik: true, rev: 1, ad, saat: 1000 };
  const cagrilar = [], bildirimler = [], dogrulamalar = [];
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const iz = context.UHDHesap.izle({
    adOku: () => sayfa.ad, oturumda: () => sayfa.acik, revizyon: () => sayfa.rev, simdi: () => sayfa.saat,
    ...(depo ? { kayit: { oku: () => depo.kayit ?? null, yaz: v => { depo.kayit = v; }, sil: () => { depo.kayit = null; } }, cikista: () => !sayfa.acik } : {}),
    depo: { hesapEtkin: () => etkin(), async hesapDegistir(ad, girisAt) {
      cagrilar.push({ ad, girisAt });
      const yanit = yanitlar.length ? yanitlar.shift() : { ok: true, hesap: '0123456789abcdef', degisti: false, yeni: false };
      if (yanit instanceof Error) throw yanit;
      return yanit;
    } },
    bildir: (ileti, neden, eylem) => bildirimler.push(eylem ? [neden, eylem] : neden), dogrulaninca: sonuc => dogrulamalar.push(sonuc), uyar() {}
  });
  return { sayfa, iz, cagrilar, bildirimler, dogrulamalar };
}

test('hesap, ad ardışık turlarda aynı okununca girişin gözlendiği anla bildirilir ve doğrulanır', async () => {
  const h = harness();
  assert.equal(await h.iz.tur(), false, 'ilk okumada ad henüz kararlı değil');
  assert.equal(h.iz.hazir(), false);
  h.sayfa.saat = 5000;
  assert.equal(await h.iz.tur(), true);
  assert.deepEqual(h.cagrilar, [{ ad: 'Ayşe Yılmaz', girisAt: 1000 }], 'giriş anı ilk gözlemdir');
  assert.equal(h.iz.hazir(), true); assert.equal(h.dogrulamalar.length, 1);
  assert.equal(await h.iz.tur(), true); assert.equal(h.cagrilar.length, 1, 'doğrulanmış girişte depo yeniden sorulmaz');
});

test('ad okunamazken hesap değiştirilmez; uzun süre okunamazsa etkin hesapla devam edilir', async () => {
  const h = harness({ ad: '' });
  const sinir = vm.runInNewContext(`${source}; UHDHesap.ADSIZ_TUR`);
  for (let i = 1; i < sinir; i++) assert.equal(await h.iz.tur(), false);
  assert.equal(await h.iz.tur(), true);
  assert.deepEqual(h.cagrilar, [], 'boş ad yeni hesap sayılmaz');
  assert.deepEqual(h.dogrulamalar, [null]);
});

test('oturum revizyonu değişince doğrulama düşer; yeni girişte başka hesaba geçiş bildirilir', async () => {
  const h = harness({ yanitlar: [{ ok: true, hesap: 'a'.repeat(16), degisti: false }, { ok: true, hesap: 'b'.repeat(16), degisti: true, yeni: true }] });
  await h.iz.tur(); await h.iz.tur();
  assert.equal(h.iz.hazir(), true);
  h.sayfa.rev = 2; h.sayfa.ad = 'Mehmet Demir'; h.sayfa.saat = 9000;
  assert.equal(h.iz.hazir(), false, 'yeni girişte hesap yeniden doğrulanana dek otomatik iş başlamaz');
  await h.iz.tur(); await h.iz.tur();
  assert.deepEqual(h.cagrilar.at(-1), { ad: 'Mehmet Demir', girisAt: 9000 });
  assert.deepEqual(h.bildirimler, ['degisti']);
  assert.equal(h.iz.hazir(), true);
});

test('yanıt beklenirken oturum değişirse sonuç kullanılmaz', async () => {
  const h = harness();
  await h.iz.tur();
  const bekleyen = h.iz.tur();
  h.sayfa.rev = 2;
  assert.equal(await bekleyen, false);
  assert.equal(h.iz.hazir(), false);
});

test('süren indirmede ret bir kez bildirilir ve bir dakika sonra yeniden denenir; bayat ret yenilemeye dek kalır', async () => {
  const h = harness({ yanitlar: [{ ok: false, neden: 'indirme' }, { ok: false, neden: 'indirme' }, { ok: true, hesap: 'b'.repeat(16), degisti: true }] });
  await h.iz.tur(); await h.iz.tur();
  assert.deepEqual(h.bildirimler, ['indirme']); assert.equal(h.iz.engel(), 'indirme');
  h.sayfa.saat += 1000; await h.iz.tur();
  assert.equal(h.cagrilar.length, 1, 'bekleme süresinde yeniden sorulmaz');
  h.sayfa.saat += 60000; await h.iz.tur();
  assert.equal(h.cagrilar.length, 2); assert.deepEqual(h.bildirimler, ['indirme'], 'aynı ret yeniden bildirilmez');
  h.sayfa.saat += 60000; await h.iz.tur();
  assert.equal(h.iz.hazir(), true); assert.deepEqual(h.bildirimler, ['indirme', 'degisti']);

  const b = harness({ yanitlar: [{ ok: false, neden: 'bayat' }] });
  await b.iz.tur(); await b.iz.tur();
  b.sayfa.saat += 10 * 60000; await b.iz.tur();
  assert.equal(b.cagrilar.length, 1); assert.equal(b.iz.hazir(), false);
});

test('depo geçici hatasında sonraki turda yeniden denenir', async () => {
  const h = harness({ yanitlar: [new Error('depo-gecici')] });
  await h.iz.tur(); assert.equal(await h.iz.tur(), false);
  assert.equal(await h.iz.tur(), true);
  assert.equal(h.cagrilar.length, 2);
});

test('giriş anı pencere profilinde ortaktır: sayfa geçişi ve öteki sekme girişin ilk görüldüğü anı bildirir', async () => {
  const depo = {};
  const ilk = harness({ depo });
  await ilk.iz.tur(); await ilk.iz.tur();
  assert.deepEqual({ ...depo.kayit }, { ad: 'Ayşe Yılmaz', at: 1000 });
  const sonraki = harness({ depo });   // aynı girişte yeni sayfa ya da sekme
  sonraki.sayfa.saat = 90000;
  await sonraki.iz.tur(); await sonraki.iz.tur();
  assert.deepEqual(sonraki.cagrilar, [{ ad: 'Ayşe Yılmaz', girisAt: 1000 }], 'sayfa yüklemesi yeni giriş sayılmaz');
  sonraki.sayfa.acik = false; await sonraki.iz.tur();
  assert.equal(depo.kayit, null, 'çıkışta kayıt silinir');
});

test('kayıttaki ad sekmenin üst çubuğundan farklıysa hesap bildirilmez; kullanıcı “Bu hesaba geç” deyince yeni anla bildirilir', async () => {
  const depo = { kayit: { ad: 'Mehmet Demir', at: 5000 } };
  const h = harness({ depo });
  h.sayfa.saat = 7000;
  await h.iz.tur(); assert.equal(await h.iz.tur(), false);
  assert.deepEqual(h.cagrilar, [], 'eski görünümdeki sekme hesabı geri almaz');
  const [neden, eylem] = h.bildirimler[0];
  assert.equal(neden, 'eski'); assert.equal(eylem.label, 'Bu hesaba geç');
  h.sayfa.saat += 1000; await h.iz.tur(); assert.equal(h.cagrilar.length, 0);
  eylem.fn();
  assert.equal(await h.iz.tur(), true);
  assert.deepEqual(h.cagrilar, [{ ad: 'Ayşe Yılmaz', girisAt: 8000 }]);
  assert.deepEqual({ ...depo.kayit }, { ad: 'Ayşe Yılmaz', at: 8000 });
});

test('bayat girişte “Bu hesaba geç” sunulur ve giriş anı öteki girişten yeniye çekilir', async () => {
  const depo = {};
  const h = harness({ depo, yanitlar: [{ ok: false, neden: 'bayat' }, { ok: true, hesap: 'a'.repeat(16), degisti: true }] });
  await h.iz.tur(); await h.iz.tur();
  const [neden, eylem] = h.bildirimler[0];
  assert.equal(neden, 'bayat');
  h.sayfa.saat = 3000; eylem.fn(); await h.iz.tur();
  assert.deepEqual(h.cagrilar.at(-1), { ad: 'Ayşe Yılmaz', girisAt: 3000 });
  assert.equal(h.iz.hazir(), true);
});

test('başka sekmede hesap değişince doğrulanmış sekme hazır olmaktan çıkar ve yeniden doğrular', async () => {
  let etkin = true;
  const h = harness({ etkin: () => etkin, yanitlar: [{ ok: true, hesap: 'a'.repeat(16) }, { ok: false, neden: 'bayat' }] });
  await h.iz.tur(); await h.iz.tur();
  assert.equal(h.iz.hazir(), true);
  etkin = false; await h.iz.tur();
  assert.equal(h.iz.hazir(), false, 'öteki hesabın verisine otomatik iş başlamaz');
  await h.iz.tur(); await h.iz.tur();
  assert.equal(h.cagrilar.length, 2); assert.equal(h.iz.engel(), 'bayat');
});

test('sayfa kaydı yalnız ad ve anı UYAP sayfa deposunda tutar; depo kullanılırken okunur', () => {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const alan = new Map();
  let depo = null;
  const kayit = context.UHDHesap.sayfaKaydi(() => depo);
  depo = { getItem: k => alan.get(k) ?? null, setItem: (k, v) => alan.set(k, v), removeItem: k => alan.delete(k) };
  assert.equal(kayit.oku(), null);
  kayit.yaz({ ad: 'Ayşe Yılmaz', at: 5 });
  assert.deepEqual([...alan.entries()], [['legalugaHesapGirisi', '{"ad":"Ayşe Yılmaz","at":5}']]);
  assert.deepEqual({ ...kayit.oku() }, { ad: 'Ayşe Yılmaz', at: 5 });
  kayit.sil(); assert.equal(alan.size, 0);
});
