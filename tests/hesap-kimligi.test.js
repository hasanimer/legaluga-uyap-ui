const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/extension/hesap-kimligi.js'), 'utf8');

// Sekme taklidi: oturum, oturum revizyonu, üst çubuktaki ad ve saat elle değişir; depo yanıtı sıradan alınır.
// depo: pencere profilinde ortak giriş kaydı (eklentinin oturum deposu); verilirse kayit bağımlılığı ondan okur.
// kayit: verilirse depo yerine doğrudan bu giriş kaydı kullanılır (ör. oturum deposuna giden async kayıt); cikista onunla verilir.
// hesapSayisi: depoda kaydı olan hesap sayısı (söz ya da hata da dönebilir). bagli: sekmenin bağlı olduğu hesap.
function harness({ ad = 'Ayşe Yılmaz', yanitlar = [], depo = null, kayit = null, cikista = null, etkin = () => true, hesapSayisi = () => 1, bagli = () => 'a'.repeat(16) } = {}) {
  const sayfa = { acik: true, rev: 1, ad, saat: 1000, gorunur: true };
  const cagrilar = [], bildirimler = [], iletiler = [], dogrulamalar = [], kapananlar = [];
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const iz = context.UHDHesap.izle({
    adOku: () => sayfa.ad, oturumda: () => sayfa.acik, revizyon: () => sayfa.rev, simdi: () => sayfa.saat,
    ...(depo ? { kayit: { oku: () => depo.kayit ?? null, yaz: v => { depo.kayit = v; }, sil: () => { depo.kayit = depo.soru = null; },
      soruOku: async () => depo.soru ?? null, soruYaz: async v => { depo.soru = { ...v }; },
      soruKapat: async () => { if (depo.soru) depo.soru.bekler = false; } }, cikista: () => !sayfa.acik } : {}),
    ...(kayit ? { kayit, cikista: cikista || (() => !sayfa.acik) } : {}),
    gorunur: () => sayfa.gorunur,
    depo: { hesapEtkin: () => etkin(), bagliHesap: () => bagli(), hesapSayisi: async () => hesapSayisi(), async hesapDegistir(ad, girisAt) {
      cagrilar.push({ ad, girisAt });
      const yanit = yanitlar.length ? yanitlar.shift() : { ok: true, hesap: '0123456789abcdef', degisti: false, yeni: false };
      if (yanit instanceof Error) throw yanit;
      return yanit;
    } },
    bildir: (ileti, neden, eylem, yine) => { iletiler.push(ileti); bildirimler.push(eylem ? [neden, eylem, yine] : neden); }, dogrulaninca: sonuc => dogrulamalar.push(sonuc), uyar() {},
    kapat: () => kapananlar.push(bildirimler.length)
  });
  return { sayfa, iz, depo, cagrilar, bildirimler, iletiler, dogrulamalar, kapananlar };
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
  assert.deepEqual([h.iz.hesap(), h.bildirimler.map(b => [].concat(b)[0]), h.dogrulamalar.length], ['b'.repeat(16), ['tek', 'degisti'], 2]);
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
  assert.deepEqual([k.iz.hazir(), k.iz.otomatikHazir(), k.bildirimler.map(b => b[0])], [true, false, ['tek']], 'tek hesapta elle başlatılan iş beklemez');
});

// Ortak bilgisayarda yalnız ilk avukatın kaydı varken ikinci avukat ilk kez giriyor olabilir: adı okunamadan başlayan otomatik iş
// ilk avukatın dosya listesinin üzerine yazardı.
test('tek hesabın kaydı varken ad okunamazsa kendiliğinden başlayan iş onay bekler, elle başlatılan sürer; soru girişte bir kez gösterilir', async () => {
  const { ILETI, ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const h = harness({ ad: '' });
  await turla(h, ADSIZ_TUR - 1);
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir(), h.iz.onayBekler(), h.bildirimler], [false, false, false, []]);
  await turla(h, 21);
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir(), h.iz.onayBekler(), h.iz.engel(), h.iz.elleBekler()], [true, false, true, null, false]);
  assert.deepEqual([h.dogrulamalar, h.bildirimler.length], [[null], 1], 'hatırlatmalar beklemez, soru yinelenmez');
  const [neden, eylem, yine] = h.bildirimler[0];
  assert.deepEqual([neden, eylem.label, yine, h.iletiler[0]], ['tek', 'Bu hesapla devam et', true, ILETI.tek], 'şerit doğrulaninca ile çizildi, soru onu yeniden çizdirmez');
  eylem.fn();
  assert.deepEqual([h.iz.otomatikHazir(), h.iz.onayBekler(), h.iz.hesap(), h.dogrulamalar.length], [true, false, null, 2], 'onayla otomatik iş uyanır');
  await turla(h, 20);
  assert.deepEqual([h.iz.otomatikHazir(), h.bildirimler.length], [true, 1], 'onay bu giriş boyunca geçerlidir');
  h.sayfa.rev++;   // çıkış ve yeni giriş: giren başkası olabilir
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir(), h.iz.elleOnayla()], [false, false, false]);
  await turla(h, ADSIZ_TUR);
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir(), h.bildirimler.length], [true, false, 2]);

  // Güncelle'ye basmak da onaydır: bildirim kapanır, başlattığı iş sonradan beklemede kalmaz.
  assert.equal(h.iz.elleOnayla(), true);
  assert.deepEqual([h.iz.otomatikHazir(), h.iz.onayBekler(), h.kapananlar, h.dogrulamalar.length], [true, false, [2], 3], 'beklemiş ilk tarama ayrıca uyandırılmaz: iş zaten başlıyor');

  // Hesap daha doğrulanırken basılan Güncelle reddedilir; reddedilen basış onay değildir, soru yine çıkar. Kurulumdaki “Taramayı
  // başlat” (onceden) reddedilmez, ilk tarama sırada bekler: ayrıca sorulmaz.
  const erkenBasis = async onceden => {
    let bagli = null;   // sekme hesaba ancak kayıtlı hesapları sorunca bağlanır
    const e = harness({ ad: '', depo: {}, bagli: () => bagli, hesapSayisi: () => { bagli = 'a'.repeat(16); return 1; } });
    await turla(e, 2);
    assert.deepEqual([e.iz.elleOnayla(onceden), e.depo.soru], [false, undefined]);
    await turla(e, ADSIZ_TUR);
    return [e.iz.otomatikHazir(), e.bildirimler.length, e.depo.soru.onay, e.depo.soru.hesap];
  };
  assert.deepEqual(await erkenBasis(undefined), [false, 1, false, 'a'.repeat(16)]);
  assert.deepEqual(await erkenBasis(true), [true, 0, true, 'a'.repeat(16)]);
  // Birden çok hesapta aynı basış onay sayılmaz: hangi hesabın etkin olduğunu kullanıcı görmelidir.
  const iki = harness({ ad: '', hesapSayisi: () => 2 });
  await turla(iki, 2); iki.iz.elleOnayla(true); await turla(iki, ADSIZ_TUR);
  assert.deepEqual([iki.iz.hazir(), iki.iz.otomatikHazir(), iki.iz.engel()], [false, false, 'adsiz']);

  // Hesap kaydı hiç yokken sorulacak hesap da yoktur.
  const bos = harness({ ad: '', hesapSayisi: () => 0 });
  await turla(bos, ADSIZ_TUR + 5);
  assert.deepEqual([bos.iz.hazir(), bos.iz.otomatikHazir(), bos.bildirimler], [true, true, []]);
});

test('tek hesapta ad sonradan gelince hesap doğrulanır ve otomatik iş tıklama beklemeden ilerler; kaybolan ad soruyu kapatmaz', async () => {
  const { ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const h = harness({ ad: '' });
  await turla(h, ADSIZ_TUR);
  h.sayfa.ad = 'Ayşe Yılmaz'; await turla(h, 1);
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir()], [false, false]);
  h.sayfa.ad = ''; await turla(h, 1);   // bir an görünüp kayboldu
  assert.deepEqual([h.iz.hazir(), h.iz.otomatikHazir(), h.bildirimler.length, h.dogrulamalar.length, h.kapananlar], [true, false, 1, 1, []]);
  h.sayfa.ad = 'Ayşe Yılmaz'; await turla(h, 2);
  assert.deepEqual([h.iz.hesap(), h.iz.otomatikHazir(), h.iz.onayBekler(), h.dogrulamalar.length], ['0123456789abcdef', true, false, 2]);
  h.bildirimler[0][1].fn();
  assert.equal(h.iz.hesap(), '0123456789abcdef', 'ekranda kalmış eski onay doğrulanan hesabı düşürmez');

  // Ad görünmüş, daha doğrulanmamışken basılan düğme otomatik işi başlatmaz: giren başkası olabilir.
  const k = harness({ ad: '', yanitlar: [{ ok: true, hesap: 'b'.repeat(16), degisti: true, yeni: true }] });
  await turla(k, ADSIZ_TUR);
  k.sayfa.ad = 'Mehmet Demir'; await turla(k, 1);
  k.bildirimler[0][1].fn();
  assert.deepEqual([k.iz.hazir(), k.iz.otomatikHazir()], [false, false]);
  await turla(k, 1);
  assert.deepEqual([k.iz.hesap(), k.iz.otomatikHazir(), k.bildirimler.at(-1)], ['b'.repeat(16), true, 'degisti']);
});

test('tek hesapta onay ve sorunun gösterildiği aynı girişte sayfalar ve sekmeler arasında ortaktır; çıkışta ve başka hesapta geçmez', async () => {
  const { ADSIZ_TUR, YENIDEN_MS } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const depo = {}, ilk = harness({ ad: '', depo });
  await turla(ilk, ADSIZ_TUR);
  assert.equal(ilk.bildirimler.length, 1);
  const ikinci = harness({ ad: '', depo });   // aynı girişte yeni sayfa ya da sekme
  await turla(ikinci, ADSIZ_TUR + 5);
  assert.deepEqual([ikinci.iz.hazir(), ikinci.iz.otomatikHazir(), ikinci.bildirimler], [true, false, []], 'kapatılmış olabilecek soru yinelenmez');
  assert.equal(ilk.iz.elleOnayla(), true);
  await turla(ikinci, 3);
  assert.equal(ikinci.iz.otomatikHazir(), false, 'ortak kayıt her yoklamada okunmaz');
  ikinci.sayfa.saat += YENIDEN_MS; await turla(ikinci, 1);
  assert.deepEqual([ikinci.iz.otomatikHazir(), ikinci.dogrulamalar.length], [true, 2], 'öteki sekmedeki onay burada da geçer');
  const sonraki = harness({ ad: '', depo });
  await turla(sonraki, ADSIZ_TUR);
  assert.deepEqual([sonraki.iz.otomatikHazir(), sonraki.bildirimler, sonraki.dogrulamalar.length], [true, [], 1], 'kullanıcının başlattığı güncelleme sayfa geçişinde bekletilmez');

  const baska = harness({ ad: '', depo, bagli: () => 'c'.repeat(16) });
  await turla(baska, ADSIZ_TUR);
  assert.deepEqual([baska.iz.otomatikHazir(), baska.bildirimler.length], [false, 1], 'onay başka hesap içindi');

  // Adı okunmuş sekmede Güncelle'ye basıldı, sayfa geçince ad okunamadı: başlattığı iş sorulmadan sürer.
  const adliDepo = {}, adli = harness({ depo: adliDepo });
  await turla(adli, 2);
  assert.equal(adli.iz.elleOnayla(), true);
  const adsizSayfa = harness({ ad: '', depo: adliDepo });
  await turla(adsizSayfa, ADSIZ_TUR);
  assert.deepEqual([adsizSayfa.iz.otomatikHazir(), adsizSayfa.bildirimler], [true, []]);

  // Çıkış onayı siler; bu sekme daha önce bir çıkış görmüş ve onayı öteki sekme yazmış olsa da.
  const cikisDepo = {}, kalan = harness({ ad: '', depo: cikisDepo });
  kalan.sayfa.acik = false; await turla(kalan, 2);
  kalan.sayfa.acik = true; kalan.sayfa.rev++; await turla(kalan, 2);
  cikisDepo.soru = { hesap: 'a'.repeat(16), onay: true };
  kalan.sayfa.acik = false; kalan.sayfa.rev++; await turla(kalan, 1);
  assert.equal(cikisDepo.soru, null, 'sonra giren avukat önceki onayla karşılaşmaz');
});

// Parçalı indirme sayfa geçişini aşar: yeni sayfada kendiliğinden sürer. Bu girişte elle başlatıldıysa ayrıca sorulmaz; önceki
// avukatın yarım indirmesi ise onay bekler.
test('tek hesapta elle başlatılan parçalı indirme aynı girişte sayfa geçince onay beklemez; güncellemenin onayı sayılmaz, çıkışta düşer', async () => {
  const { ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const izin = h => ['is-1', 'is-2'].map(id => h.iz.indirmeHazir(id)), kayitli = depo => JSON.parse(JSON.stringify(depo.soru));
  const depo = {}, ilk = harness({ ad: '', depo });
  await turla(ilk, ADSIZ_TUR);
  assert.deepEqual(izin(ilk), [false, false], 'önceki girişten kalan indirme bekler');
  ilk.iz.indirmeOnayla('is-1');
  assert.deepEqual([izin(ilk), ilk.iz.otomatikHazir(), ilk.iz.onayBekler(), ilk.kapananlar], [[true, false], false, true, []], 'soru ekranda kalır: güncelleme yine bekler');
  assert.deepEqual(kayitli(depo), { hesap: 'a'.repeat(16), onay: false, bekler: true, soruldu: true, indirmeler: ['is-1'] });

  const sonraki = harness({ ad: '', depo });
  await turla(sonraki, ADSIZ_TUR - 1);
  assert.deepEqual(izin(sonraki), [false, false], 'hesap belli olmadan sürmez');
  await turla(sonraki, 1);
  assert.deepEqual([izin(sonraki), sonraki.iz.otomatikHazir(), sonraki.bildirimler], [[true, false], false, []]);
  sonraki.sayfa.acik = false; sonraki.sayfa.rev++; await turla(sonraki, 1);
  assert.equal(depo.soru, null);
  sonraki.iz.indirmeOnayla('is-1');
  assert.equal(depo.soru, null, 'oturum kapalıyken basılan, sonraki girişin onayı olmaz');
  sonraki.sayfa.acik = true; sonraki.sayfa.rev++; await turla(sonraki, ADSIZ_TUR);
  assert.deepEqual([izin(sonraki), sonraki.bildirimler.length], [[false, false], 1], 'sonra giren avukatın oturumunda sürmez');

  // Adı okunan sayfada başlatıldı: kayıt sorulduğunu söylemez, adı okunamayan sayfada güncelleme için soru yine çıkar.
  const adliDepo = {}, adli = harness({ depo: adliDepo });
  await turla(adli, 2);
  assert.deepEqual(izin(adli), [true, true]);
  adli.iz.indirmeOnayla('is-1');
  assert.deepEqual([kayitli(adliDepo).onay, kayitli(adliDepo).bekler, kayitli(adliDepo).soruldu], [false, false, false]);
  const adsiz = harness({ ad: '', depo: adliDepo });
  await turla(adsiz, ADSIZ_TUR);
  assert.deepEqual([izin(adsiz), adsiz.iz.otomatikHazir(), adsiz.bildirimler.length], [[true, false], false, 1]);

  // Yeni girişte sekme daha yoklamadan ve hesaba bağlanmadan basıldı: bağlanınca yazılır.
  let bagli = null;
  const erken = harness({ ad: '', depo: {}, bagli: () => bagli, hesapSayisi: () => { bagli = 'a'.repeat(16); return 1; } });
  erken.iz.indirmeOnayla('is-1');
  assert.equal(erken.depo.soru, undefined);
  await turla(erken, ADSIZ_TUR);
  assert.deepEqual([izin(erken), erken.bildirimler.length, kayitli(erken.depo).indirmeler], [[true, false], 1, ['is-1']]);

  // Hesap başka pencerede değişti: basış öteki hesabın onayı olmaz.
  let etkin = true;
  const degisen = harness({ ad: '', depo: {}, etkin: () => etkin, hesapSayisi: () => { etkin = true; return 1; } });
  await turla(degisen, ADSIZ_TUR);
  etkin = false; degisen.iz.indirmeOnayla('is-1'); await turla(degisen, ADSIZ_TUR + 1);
  assert.deepEqual([degisen.iz.hazir(), ...izin(degisen)], [true, false, false]);

  // Kaydı olan hesap yokken ya da birden çokken kural değişmez.
  const bos = harness({ ad: '', hesapSayisi: () => 0 }), iki = harness({ ad: '', depo: {}, hesapSayisi: () => 2 });
  await turla(bos, ADSIZ_TUR); await turla(iki, ADSIZ_TUR);
  iki.iz.indirmeOnayla('is-1');
  assert.deepEqual([izin(bos), izin(iki), kayitli(iki.depo).bekler], [[true, true], [false, false], false]);
  iki.bildirimler[0][1].fn();
  assert.deepEqual(izin(iki), [true, true]);
});

test('tek hesap sorusu arka plandaki sekmede harcanmaz: sekme görününce gösterilir; kayıt okunamazsa onay varsayılmaz', async () => {
  const { ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const depo = {}, h = harness({ ad: '', depo });
  h.sayfa.gorunur = false; await turla(h, ADSIZ_TUR + 5);
  assert.deepEqual([h.iz.otomatikHazir(), h.bildirimler, JSON.parse(JSON.stringify(depo.soru))], [false, [], { hesap: 'a'.repeat(16), onay: false, bekler: true, soruldu: false, indirmeler: [] }],
    'sorulmadan beklediği yazılır: popup durumu bu kayıttan okur');
  h.sayfa.gorunur = true; await turla(h, 3);
  assert.deepEqual([h.bildirimler.length, JSON.parse(JSON.stringify(depo.soru))], [1, { hesap: 'a'.repeat(16), onay: false, bekler: true, soruldu: true, indirmeler: [] }]);
  h.sayfa.rev++; await turla(h, 1);
  assert.deepEqual([h.kapananlar, h.iz.onayBekler()], [[1], false], 'yanıtlanmamış soru sonraki girişe taşınmaz');

  let bozuk = true;
  const kayit = { oku: async () => null, yaz: async () => {}, sil: async () => {}, soruYaz: async () => {},
    soruOku: async () => { if (bozuk) throw new Error('SW yanıt vermedi'); return { hesap: 'a'.repeat(16), onay: true }; } };
  const k = harness({ ad: '', kayit });
  await turla(k, ADSIZ_TUR);
  assert.deepEqual([k.iz.hazir(), k.iz.otomatikHazir(), k.bildirimler], [true, false, []], 'elle başlatma beklemez; daha önce sorulup sorulmadığı bilinmeden soru gösterilmez');
  bozuk = false; await turla(k, 1);
  assert.deepEqual([k.iz.otomatikHazir(), k.bildirimler], [true, []]);
});

// Popup ve Ayarlar beklendiğini ortak kayıttan okur: ad okununca kapanır, aynı girişin adı okunamayan sayfasında yeniden açılır.
test('ortak kayıttaki bekler, ad bir sayfada okunup sonrakinde okunamayınca durumu izler; soru yinelenmez', async () => {
  const { ADSIZ_TUR, YENIDEN_MS } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const depo = {}, bekler = () => [depo.soru?.bekler, depo.soru?.soruldu];
  await turla(harness({ depo }), 2);
  assert.equal(depo.soru, undefined, 'ad okunan girişte kayıt açılmaz');
  const ikinci = harness({ ad: '', depo });
  await turla(ikinci, ADSIZ_TUR);
  assert.deepEqual([bekler(), ikinci.bildirimler.length], [[true, true], 1]);
  await turla(harness({ depo }), 2);
  assert.deepEqual(bekler(), [false, true], 'ad doğrulandı: yarım iş sorulmadan sürer');
  const dorduncu = harness({ ad: '', depo });
  await turla(dorduncu, ADSIZ_TUR);
  assert.deepEqual([bekler(), dorduncu.iz.onayBekler(), dorduncu.bildirimler], [[true, true], true, []], 'girişte bir kez sorulur, beklendiği yine yazılır');
  dorduncu.sayfa.ad = 'Ayşe Yılmaz'; await turla(dorduncu, 2);
  assert.deepEqual([bekler(), dorduncu.iz.onayBekler()], [[false, true], false], 'ad geç geldi');

  // Kayıt başka sekmedeki yeni girişle silindi: eski sekme sorduğunu onun yerine yazmaz, yeni giriş kendi sorusunu gösterir.
  const eski = harness({ ad: '', depo: {} });
  await turla(eski, ADSIZ_TUR);
  eski.depo.soru = null; eski.sayfa.saat += YENIDEN_MS; await turla(eski, 1);
  assert.equal(eski.depo.soru, null);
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

// Onay verilmeden çıkılıp yeniden girildi, sekme daha yoklamadı: eski girişin engeli bellekte durur ama yeni girişin değildir.
test('önceki girişte yanıtsız kalan onay sorusu yeni girişte elle başlatılınca geri gelmez; hesabın doğrulandığı söylenir', async () => {
  const { ILETI, ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`);
  const h = harness({ ad: '', hesapSayisi: () => 2 });
  for (let i = 0; i < ADSIZ_TUR; i++) await h.iz.tur();
  assert.deepEqual([h.iz.engel(), h.bildirimler.length], ['adsiz', 1]);
  h.sayfa.rev++;
  assert.deepEqual([h.iz.engel(), h.iz.bekleIletisi(), h.bildirimler.length], ['adsiz', ILETI.bekle, 1]);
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

// Giriş sayfası açık dururken başka sekmede girilebilir. Depo, giriş sayfasındaki sekmeyi sil(true) ile tanır; o sekme girildi() deyince
// arada yazılmış kaydı da siler.
test('giriş sayfası depoya bir kez bildirilir; oturum açılınca her sayfada bir kez girildiği söylenir, iletilemezse yeniden denenir', async () => {
  const cagri = [], turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  let hata = false, cikis = false, kayitli = null;
  const isle = ad => async (...a) => { cagri.push([ad, ...a].join(' ')); if (hata) throw new Error('SW yanıt vermedi'); if (ad === 'sil') kayitli = null; return null; };
  const kayit = { oku: async () => kayitli, yaz: async v => { kayitli = v; }, sil: isle('sil'), girildi: isle('girildi') };
  const h = harness({ kayit, cikista: () => cikis }), al = () => cagri.splice(0);
  hata = true; await turla(h, 1); hata = false; await turla(h, 5);
  assert.deepEqual(al(), ['girildi', 'girildi'], 'iletilemeyen yinelenir, sonra susar');
  h.sayfa.acik = false; h.sayfa.rev++;
  await turla(h, 3);
  assert.deepEqual(al(), [], 'oturum açık görünmüyor ama çıkılmadı: menü daha çizilmedi');
  cikis = true; await turla(h, 3);
  assert.deepEqual(al(), ['sil false']);
  cikis = 'giris'; hata = true; await turla(h, 1); hata = false; await turla(h, 100);
  assert.deepEqual(al(), ['sil true', 'sil true'], 'giriş sayfasına geçiş ayrıca bildirilir; beklerken yinelenmez: öteki sekmede çalışanın kaydı silinmez');
  cikis = true; await turla(h, 3);
  assert.deepEqual(al(), []);
  h.sayfa.acik = true; h.sayfa.rev++; cikis = false; await turla(h, 5);
  assert.deepEqual(al(), ['girildi']);

  // Geri/ileri önbellekten dönen sayfa yeniden açılmış sayılır: arada başkası girmiş olabilir.
  h.iz.geriGeldi();
  assert.deepEqual([h.iz.hazir(), h.iz.bekleIletisi()], [false, vm.runInNewContext(`${source}; UHDHesap.ILETI.bekle`)]);
  await turla(h, 2);
  assert.deepEqual([h.iz.hazir(), h.cagrilar.length, al()], [true, 3, ['girildi']], 'hesap yeniden doğrulanır');
  h.sayfa.acik = false; cikis = 'giris'; await turla(h, 2); h.iz.geriGeldi(); await turla(h, 2);
  assert.deepEqual(al(), ['sil true', 'sil true']);
});

// Aynı pencerede iki sekme: çıkış ve yeni giriş öteki sekmede yapıldı, bu sekme yenilenmedi. Üst çubukta duran ad önceki girişindir.
test('önceki girişten kalan ad yeni girişi doğrulamaz: ortak kayıt aynı adı gösterirse doğrulanır, göstermezse adı okunamayan giriş gibi sorulur', async () => {
  const { ADSIZ_TUR, YENIDEN_MS } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  const kur = async (secenek = {}) => {
    const depo = { kayit: null, okuma: 0 }, kayit = { oku: async () => { depo.okuma++; return depo.kayit; }, yaz: async v => { depo.kayit = v; }, sil: async () => { depo.kayit = depo.soru = null; },
      soruOku: async () => depo.soru ?? null, soruYaz: async v => { depo.soru = v; }, soruKapat: async () => {} };
    const h = harness({ kayit, ...secenek });
    await turla(h, 2);
    h.sayfa.acik = false; h.sayfa.rev++; await turla(h, 2);
    h.sayfa.acik = true; h.sayfa.rev++; h.sayfa.saat = 9000; h.cagrilar.length = 0; depo.okuma = 0;
    return { h, depo };
  };
  const durum = h => [h.iz.hazir(), h.iz.otomatikHazir(), h.iz.engel(), h.cagrilar.length, h.bildirimler.map(b => b[0])];
  const { h, depo } = await kur();
  await turla(h, 2);
  assert.deepEqual([durum(h), h.iz.hesap(), depo.kayit], [[true, false, null, 0, []], null, null], 'elle başlatılan iş beklemez, önceki avukatın adı kayda yazılmaz');
  await turla(h, ADSIZ_TUR);
  assert.deepEqual([durum(h), depo.soru.bekler, depo.soru.soruldu], [[true, false, null, 0, []], true, false], 'girilen sekme sorsun diye beklenir, beklediği yazılır');
  await turla(h, ADSIZ_TUR);
  assert.deepEqual(durum(h), [true, false, null, 0, ['tek']]);
  const okuma = depo.okuma;
  await turla(h, 50);
  assert.deepEqual([depo.okuma, h.bildirimler.length], [okuma, 1], 'sorduktan sonra ortak kayda her turda bakılmaz');
  depo.kayit = { ad: 'Ayşe Yılmaz', at: 9500 }; h.sayfa.saat += YENIDEN_MS; await turla(h, 1);
  assert.deepEqual([h.cagrilar, h.iz.otomatikHazir(), h.iz.onayBekler()], [[{ ad: 'Ayşe Yılmaz', girisAt: 9500 }], true, false], 'öteki sekme adı geç okudu');

  // Öteki sekme adı hemen okudu: soru hiç gerekmez. Başka ad yazdıysa bu sekme eski görünümdedir.
  for (const [ad, beklenen] of [['Ayşe Yılmaz', [true, true, null, 1, []]], ['Mehmet Demir', [false, false, 'eski', 0, ['eski']]]]) {
    const k = await kur();
    await turla(k.h, 3); k.depo.kayit = { ad, at: 9500 }; await turla(k.h, 1);
    assert.deepEqual(durum(k.h), beklenen, ad);
  }
  // Üst çubuk yenilendi: yeni ad olağan yoldan doğrulanır.
  const yeni = await kur();
  await turla(yeni.h, 3); yeni.h.sayfa.ad = 'Mehmet Demir'; await turla(yeni.h, 1);
  assert.deepEqual(durum(yeni.h), [false, false, null, 0, []]);
  await turla(yeni.h, 1);
  assert.deepEqual([durum(yeni.h), yeni.depo.kayit.ad], [[true, true, null, 1, []], 'Mehmet Demir']);

  // Birden çok hesapta elle başlatılan iş de onay bekler; ortak kayda burada da her turda bakılmaz.
  const iki = await kur({ hesapSayisi: () => 2 });
  await turla(iki.h, ADSIZ_TUR - 1);
  assert.deepEqual(durum(iki.h), [false, false, null, 0, []]);
  await turla(iki.h, 1);
  assert.deepEqual(durum(iki.h), [false, false, 'adsiz', 0, ['adsiz']]);
  const ikiOkuma = iki.depo.okuma; await turla(iki.h, 50);
  assert.equal(iki.depo.okuma, ikiOkuma);
  iki.h.bildirimler[0][1].fn();
  assert.deepEqual([iki.h.iz.hazir(), iki.h.iz.otomatikHazir()], [true, true]);

  // Kayıt okunurken çıkılıp girildi: geç gelen yanıt eski adı yeni girişin kaydına yazmaz.
  let birak; const kalici = { kayit: null }, yolda = harness({ kayit: { oku: () => new Promise(r => { birak = () => r(kalici.kayit); }), yaz: async v => { kalici.kayit = v; }, sil: async () => {} } });
  await yolda.iz.tur(); const bekleyen = yolda.iz.tur(); await Promise.resolve();
  yolda.sayfa.rev++; birak();
  assert.deepEqual([await bekleyen, kalici.kayit, yolda.cagrilar], [false, null, []]);

  // Geri/ileri önbellekten dönen sayfa çıkışı hiç görmedi; adı yine önceki giriştendir.
  const onbellek = await kur();
  onbellek.depo.kayit = { ad: 'Ayşe Yılmaz', at: 9500 }; await turla(onbellek.h, 2);
  assert.equal(onbellek.h.iz.otomatikHazir(), true);
  onbellek.depo.kayit = null; onbellek.h.iz.geriGeldi(); await turla(onbellek.h, 5);
  assert.deepEqual([onbellek.h.iz.hazir(), onbellek.h.iz.otomatikHazir(), onbellek.depo.kayit], [true, false, null]);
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

// Onay o an etkin olan hesap içindir. Sekme hesapları sorunca etkin hesaba bağlanır (storage.js); bağ başka pencerede düşer.
test('adı okunamayan sekmede onay, etkin hesap başka pencerede değişince düşer: doğrulama baştan başlar ve yeniden sorulur', async () => {
  const { ILETI, ADSIZ_TUR } = vm.runInNewContext(`${source}; UHDHesap`), turla = async (h, n) => { for (let i = 0; i < n; i++) await h.iz.tur(); };
  let etkin = true;
  const h = harness({ ad: '', etkin: () => etkin, hesapSayisi: () => { etkin = true; return 2; } });
  await turla(h, ADSIZ_TUR);
  h.bildirimler[0][1].fn();
  assert.equal(h.iz.hazir(), true);
  etkin = false; await turla(h, 1);
  assert.deepEqual([h.iz.hazir(), h.iz.engel(), h.iz.bekleIletisi()], [false, null, ILETI.bekle], 'öteki hesabın verisine önceki onayla iş başlamaz');
  await turla(h, ADSIZ_TUR);
  assert.deepEqual([h.iz.hazir(), h.iz.engel(), h.bildirimler.length], [false, 'adsiz', 2], 'yeniden sorulur');

  // Soru yanıtsızken değişirse de: eski bildirim kapanır, düğmesi artık onaylamaz.
  etkin = false;
  h.bildirimler[1][1].fn();
  assert.equal(h.iz.hazir(), false, 'sekme daha yoklamadı; ekrandaki düğme öteki hesabı onaylayamaz');
  await turla(h, 1);
  assert.deepEqual([h.iz.engel(), h.kapananlar], [null, [2]]);
  await turla(h, ADSIZ_TUR);
  assert.deepEqual([h.iz.engel(), h.bildirimler.length], ['adsiz', 3]);
  h.bildirimler[2][1].fn(); await turla(h, 3);
  assert.deepEqual([h.iz.hazir(), h.bildirimler.length], [true, 3], 'etkin hesap değişmedikçe onay sürer');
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
  await kayit.sil(true); await kayit.girildi(); await kayit.soruKapat();
  assert.deepEqual(iletiler.splice(5).map(i => i.islem), ['giris', 'girildi', 'soruKapat']);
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
