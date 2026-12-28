const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/extension/hesap-kimligi.js'), 'utf8');

// Sekme taklidi: oturum, oturum revizyonu, üst çubuktaki ad ve saat elle değişir; depo yanıtı sıradan alınır.
// depo: pencere profilinde ortak giriş kaydı (eklentinin oturum deposu); verilirse kayit bağımlılığı ondan okur.
// kayit: verilirse depo yerine doğrudan bu giriş kaydı kullanılır (ör. oturum deposuna giden async kayıt).
// hesapSayisi: depoda kaydı olan hesap sayısı (söz ya da hata da dönebilir).
function harness({ ad = 'Ayşe Yılmaz', yanitlar = [], depo = null, kayit = null, etkin = () => true, hesapSayisi = () => 1 } = {}) {
  const sayfa = { acik: true, rev: 1, ad, saat: 1000 };
  const cagrilar = [], bildirimler = [], dogrulamalar = [];
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const iz = context.UHDHesap.izle({
    adOku: () => sayfa.ad, oturumda: () => sayfa.acik, revizyon: () => sayfa.rev, simdi: () => sayfa.saat,
    ...(depo ? { kayit: { oku: () => depo.kayit ?? null, yaz: v => { depo.kayit = v; }, sil: () => { depo.kayit = null; } }, cikista: () => !sayfa.acik } : {}),
    ...(kayit ? { kayit, cikista: () => !sayfa.acik } : {}),
    depo: { hesapEtkin: () => etkin(), hesapSayisi: async () => hesapSayisi(), async hesapDegistir(ad, girisAt) {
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

test('uzun süre okunamayan ad sonradan gelince hesap bu girişin anıyla doğrulanır; o ana dek otomatik iş başlamaz', async () => {
  const h = harness({ ad: '', yanitlar: [{ ok: true, hesap: 'b'.repeat(16), degisti: true, yeni: false }] });
  const sinir = vm.runInNewContext(`${source}; UHDHesap.ADSIZ_TUR`);
  for (let i = 0; i < sinir + 20; i++) await h.iz.tur();
  assert.deepEqual([h.iz.hazir(), h.iz.hesap()], [true, null]);
  assert.deepEqual(h.dogrulamalar, [null], 'adsız devam bir kez bildirilir, her turda değil');
  h.sayfa.ad = 'Mehmet Demir'; h.sayfa.saat = 90000;
  await h.iz.tur();
  assert.deepEqual([h.iz.hazir(), h.cagrilar.length], [false, 0], 'ad göründü: hesap doğrulanana dek beklenir');
  assert.equal(await h.iz.tur(), true);
  assert.deepEqual(h.cagrilar, [{ ad: 'Mehmet Demir', girisAt: 1000 }], 'giriş anı adın geldiği an değil, girişin gözlendiği andır');
  assert.deepEqual([h.iz.hesap(), h.bildirimler, h.dogrulamalar.length], ['b'.repeat(16), ['degisti'], 2]);
  await h.iz.tur(); await h.iz.tur();
  assert.equal(h.cagrilar.length, 1, 'doğrulanınca yoklama biter');

  // Bir an görünüp kaybolan ad kimseyi doğrulamaz; sekme yeniden otuz saniye beklemeden etkin hesapla sürer.
  const k = harness({ ad: '' });
  for (let i = 0; i < sinir; i++) await k.iz.tur();
  k.sayfa.ad = 'Mehmet Demir'; await k.iz.tur();
  k.sayfa.ad = ''; await k.iz.tur();
  assert.deepEqual([k.iz.hazir(), k.iz.hesap(), k.cagrilar], [true, null, []]);
});

test('ad okunamıyor ve bilgisayarda birden çok hesabın kaydı varsa etkin hesapla kendiliğinden sürülmez; kullanıcı onaylar ya da ad gelir', async () => {
  const sinir = vm.runInNewContext(`${source}; UHDHesap.ADSIZ_TUR`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const h = harness({ ad: '', hesapSayisi: () => 2 });
  await turla(h, sinir + 20);
  assert.deepEqual([h.iz.hazir(), h.iz.engel(), h.iz.elleBekler(), h.dogrulamalar, h.cagrilar], [false, 'adsiz', true, [], []]);
  assert.equal(h.bildirimler.length, 1, 'bir kez bildirilir');
  const [neden, eylem] = h.bildirimler[0];
  assert.deepEqual([neden, eylem.label], ['adsiz', 'Bu hesapla devam et']);
  eylem.fn();
  assert.deepEqual([h.iz.hazir(), h.iz.hesap(), h.iz.elleBekler(), h.dogrulamalar], [true, null, false, [null]]);
  await turla(h, 20);
  assert.deepEqual([h.iz.hazir(), h.bildirimler.length], [true, 1], 'onay bu giriş boyunca geçerlidir');
  h.sayfa.rev++;   // çıkış ve yeni giriş: giren başkası olabilir
  await turla(h, sinir);
  assert.deepEqual([h.iz.hazir(), h.bildirimler.length], [false, 2]);
  h.bildirimler[1][1].fn();
  assert.equal(h.iz.hazir(), true);

  // Ad seçim beklenirken gelirse olağan doğrulama işler; onay gerekmez.
  const gec = harness({ ad: '', hesapSayisi: () => 3, yanitlar: [{ ok: true, hesap: 'b'.repeat(16), degisti: true, yeni: false }] });
  await turla(gec, sinir + 3);
  const onay = gec.bildirimler[0][1];
  gec.sayfa.ad = 'Mehmet Demir'; await turla(gec, 2);
  assert.deepEqual([gec.iz.hazir(), gec.iz.hesap(), gec.iz.elleBekler(), gec.bildirimler.at(-1)], [true, 'b'.repeat(16), false, 'degisti']);
  onay.fn();
  assert.equal(gec.iz.hesap(), 'b'.repeat(16), 'ekranda kalmış eski onay doğrulanan hesabı düşürmez');

  // Sayı okunamazsa tahmin yürütülmez, sonraki turda yeniden sorulur.
  let bozuk = true;
  const k = harness({ ad: '', hesapSayisi: () => { if (bozuk) throw new Error('depo yanıt vermedi'); return 1; } });
  await turla(k, sinir + 2);
  assert.deepEqual([k.iz.hazir(), k.iz.engel()], [false, null]);
  bozuk = false; await turla(k, 1);
  assert.deepEqual([k.iz.hazir(), k.bildirimler], [true, []], 'tek hesapta eski davranış: sorulmadan sürülür');
});

// Bildirim × ile kapatılabilir. İleti düğmeye basılmasını söylediği için reddedilen elle başlatma düğmeyi ekrana geri getirir.
test('seçim beklenirken elle başlatma reddedilince bildirim düğmesiyle yeniden gösterilir; kendiliğinden ya da seçim beklenmezken yinelenmez', async () => {
  const { ILETI, ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const h = harness({ ad: '', hesapSayisi: () => 2 });
  assert.deepEqual([h.iz.bekleIletisi(), h.bildirimler], [ILETI.bekle, []], 'ad daha aranırken seçim sunulmaz');
  await turla(h, ADSIZ_TUR + 5);
  assert.equal(h.bildirimler.length, 1);
  assert.equal(h.iz.bekleIletisi(), ILETI.adsiz);
  assert.equal(h.bildirimler.length, 2);
  await turla(h, 20);
  assert.equal(h.bildirimler.length, 2, 'yoklama bildirimi geri getirmez');
  const [neden, eylem] = h.bildirimler[1];
  assert.deepEqual([neden, eylem.label], ['adsiz', 'Bu hesapla devam et']);
  eylem.fn();
  assert.equal(h.iz.hazir(), true, 'geri gelen düğme de onaylar');
  h.sayfa.rev++;   // çıkış ve yeni giriş, sekme daha yoklamadı
  assert.deepEqual([h.iz.bekleIletisi(), h.bildirimler.length], [ILETI.bekle, 2]);

  // Öteki seçimlerde de aynı: bayat giriş ve eski görünüm.
  const bayat = harness({ yanitlar: [{ ok: false, neden: 'bayat' }] });
  const eski = harness({ depo: { kayit: { ad: 'Mehmet Demir', at: 5000 } } });
  for (const [k, beklenen] of [[bayat, 'bayat'], [eski, 'eski']]) {
    await turla(k, 2);
    assert.equal(k.iz.bekleIletisi(), ILETI[beklenen]);
    assert.deepEqual(k.bildirimler.map(([n, e]) => [n, e.label]), [[beklenen, 'Bu hesaba geç'], [beklenen, 'Bu hesaba geç']]);
    k.bildirimler[1][1].fn(); await turla(k, 1);
    assert.equal(k.iz.hazir(), true, beklenen);
  }

  // Süren indirme kendiliğinden biter: seçilecek bir şey yoktur, yalnız neden söylenir.
  const indirme = harness({ yanitlar: [{ ok: false, neden: 'indirme' }] });
  await turla(indirme, 2);
  assert.deepEqual([indirme.iz.bekleIletisi(), indirme.bildirimler], [ILETI.indirme, ['indirme']]);
});

test('hesap beklenirken bekleyen dosyanın da açılmadığı söylenir: avukat yalnız güncellemenin durduğunu sanmaz', () => {
  const { ILETI } = vm.runInNewContext(`${source}; UHDHesap`);
  for (const neden of ['adsiz', 'bayat', 'indirme']) assert.match(ILETI[neden], /güncelleme[^.]* başlamaz,[^.]*bekleyen dosya açılmaz/, neden);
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

test('çıkışta kayıt bir kez silinir; oturum kapalı kaldıkça yeniden istenmez, silinemezse sonraki turda denenir', async () => {
  let kayitli = null, silme = 0, silmeHatasi = true;
  const kayit = { oku: async () => kayitli, yaz: async v => { kayitli = v; },
    sil: async () => { silme++; if (silmeHatasi) throw new Error('SW yanıt vermedi'); kayitli = null; } };
  const h = harness({ kayit });
  await h.iz.tur(); await h.iz.tur();
  assert.deepEqual({ ...kayitli }, { ad: 'Ayşe Yılmaz', at: 1000 });
  h.sayfa.acik = false;
  await h.iz.tur();
  assert.equal(silme, 1); assert.ok(kayitli, 'silinemeyen kayıt kalır');
  silmeHatasi = false;
  await h.iz.tur(); await h.iz.tur(); await h.iz.tur();
  assert.equal(silme, 2, 'başarılı silmeden sonra oturum kapalı turlar yeniden silme istemez');
  assert.equal(kayitli, null);
  h.sayfa.acik = true; h.sayfa.rev++; h.sayfa.saat = 5000;
  await h.iz.tur(); await h.iz.tur();
  h.sayfa.acik = false; await h.iz.tur();
  assert.equal(silme, 3, 'yeni girişten sonraki çıkışta yeniden silinir');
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

test('giriş kaydı eklentinin oturum deposuna iletiyle gider; UYAP sayfa deposundaki eski kayıt silinir', async () => {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const alan = new Map([['legalugaHesapGirisi', '{"ad":"Ayşe Yılmaz","at":5}'], ['baskaAnahtar', 'x']]);
  const sayfaDeposu = { getItem: k => alan.get(k) ?? null, setItem: (k, v) => alan.set(k, v), removeItem: k => alan.delete(k) };
  const iletiler = [];
  let kayitli = null, yanitYok = false;
  const gonder = async ileti => {
    iletiler.push(JSON.parse(JSON.stringify(ileti)));
    if (yanitYok) return undefined;
    if (ileti.islem === 'oku') return { ok: true, kayit: kayitli };
    if (ileti.islem === 'yaz') kayitli = ileti.deger; else kayitli = null;
    return { ok: true };
  };
  const kayit = context.UHDHesap.oturumKaydi(gonder, () => sayfaDeposu);
  assert.deepEqual([...alan.keys()], ['baskaAnahtar'], 'önceki sürümün sayfa kaydı silinir, UYAP’ın kendi verisine dokunulmaz');
  assert.equal(await kayit.oku(), null);
  await kayit.yaz({ ad: 'Ayşe Yılmaz', at: 5 });
  assert.deepEqual({ ...(await kayit.oku()) }, { ad: 'Ayşe Yılmaz', at: 5 });
  await kayit.sil();
  assert.equal(await kayit.oku(), null);
  assert.deepEqual(iletiler, [
    { type: 'uhd-hesap-girisi', islem: 'oku' }, { type: 'uhd-hesap-girisi', islem: 'yaz', deger: { ad: 'Ayşe Yılmaz', at: 5 } },
    { type: 'uhd-hesap-girisi', islem: 'oku' }, { type: 'uhd-hesap-girisi', islem: 'sil' }, { type: 'uhd-hesap-girisi', islem: 'oku' }]);
  assert.equal(alan.has('legalugaHesapGirisi'), false, 'sayfa deposuna yeniden yazılmaz');
  yanitYok = true;
  await assert.rejects(kayit.oku(), 'yanıtsız okuma “kayıt yok” sayılmaz');
  assert.doesNotThrow(() => context.UHDHesap.oturumKaydi(gonder, () => { throw new Error('sayfa deposu yok'); }));
});

test('giriş kaydı okunamazsa tur atlanır, kayıt ezilmez; sonraki turda yeniden denenir', async () => {
  let kayitli = { ad: 'Ayşe Yılmaz', at: 400 }, bozuk = true;
  const yazilan = [];
  const kayit = {
    oku: async () => { if (bozuk) throw new Error('SW yanıt vermedi'); return kayitli; },
    yaz: async v => { yazilan.push(v); kayitli = v; }, sil: async () => { kayitli = null; }
  };
  const h = harness({ kayit });
  await h.iz.tur(); assert.equal(await h.iz.tur(), false);
  assert.deepEqual(h.cagrilar, [], 'okunamayan kayıtla hesap bildirilmez');
  assert.deepEqual(yazilan, [], 'okunamayan kayıt “yok” sayılıp ezilmez');
  bozuk = false;
  assert.equal(await h.iz.tur(), true);
  assert.deepEqual(h.cagrilar, [{ ad: 'Ayşe Yılmaz', girisAt: 400 }], 'oturum deposundaki giriş anı kullanılır');
});
