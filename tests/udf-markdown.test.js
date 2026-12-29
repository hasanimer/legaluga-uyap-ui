const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// UDF → Markdown çevirici (udf-markdown.js) udf.js'in kurduğu modelin sentetik eşleriyle sınanır; evrak metinleri uydurmadır.
const source = fs.readFileSync(path.join(__dirname, '../src/extension/udf-markdown.js'), 'utf8');
function cevirici() {
  const context = vm.createContext({ UHD: {} });
  vm.runInContext(source, context);
  return context.UHD.udfMarkdown;
}
const { donustur } = cevirici();

const STIL = Object.freeze({ aile: 'Times New Roman', punto: 12, kalin: false, italik: false, alti: false, ustu: false, renk: null, zemin: null });
const stil = (ek = {}) => ({ ...STIL, ...ek });
const metin = (yazi, ek = {}) => ({ t: 'metin', yazi, stil: stil(ek) });
const sekme = (ek = {}) => ({ t: 'sekme', stil: stil(ek) });
const resimParca = () => ({ t: 'resim', r: { red: false }, en: 10, boy: 10 });
const paragrafParcali = (parcalar, ek = {}) => ({ t: 'p', hiza: 'left', liste: null, stil: stil(), parcalar, ...ek });
const paragraf = (yazi, ek = {}) => paragrafParcali([metin(yazi)], ek);
const madde = (yazi, duzey = 0) => paragraf(yazi, { liste: { tur: 'madde', duzey, isaret: '•' } });
const numara = (yazi, duzey = 0) => paragraf(yazi, { liste: { tur: 'numara', duzey, isaret: '1.' } });
const isaretli = (isaret, yazi, duzey = 0) => paragraf(yazi, { liste: { tur: 'numara', duzey, isaret } });
const hucre = (bloklar, ek = {}) => ({ cs: 1, rs: 1, bloklar, ...ek });
const tablo = (satirlar, kenar = true) => ({ t: 'tablo', kenar, agirlik: [], sutun: Math.max(1, ...satirlar.map(s => s.length)), satirlar });
const model = (bolumler, ek = {}) => ({ bolumler, ust: null, alt: null, kesildi: null, sayac: {}, ...ek });
const md = (bolumler, ek, secenekler) => donustur(model(bolumler, ek), secenekler).markdown;
const uyari = (sonuc, kod) => sonuc.uyarilar.find(u => u.kod === kod);

test('paragrafları, listeleri ve sayfa sonunu Markdown\'a çevirir', () => {
  assert.equal(md([[paragraf('Dilekçe *örneği*'), madde('Talep')], []]), 'Dilekçe \\*örneği\\*\n\n- Talep\n');
  assert.equal(md([[paragraf('Birinci sayfa')], [paragraf('İkinci sayfa')]]), 'Birinci sayfa\n\n---\n\nİkinci sayfa\n');
});

test('sayfa sonları boş bölümlerde tek çizgiye iner; başta ve sonda çizgi yazılmaz', () => {
  assert.equal(md([[], [paragraf('a')], [], [], [paragraf('b')], []]), 'a\n\n---\n\nb\n');
  assert.equal(md([[], []]), '');
});

test('kenarlıklı tablonun ilk satırını başlık olarak kullanır, | kaçırılır', () => {
  const t = tablo([[hucre([paragraf('Ad')]), hucre([paragraf('Değer')])], [hucre([paragraf('Dosya')]), hucre([paragraf('Hukuk | 1')])]]);
  assert.equal(md([[t]]), '| Ad | Değer |\n| --- | --- |\n| Dosya | Hukuk \\| 1 |\n');
});

test('boşluktan ibaret parça stil işaretini dışarıda bırakır, aynı stilli parçalar birleşir', () => {
  // `**Alacaklı**** **vekili` üretilmemeli; `** **` vurgu değildir.
  assert.equal(md([[paragrafParcali([metin('Alacaklı', { kalin: true }), metin(' ', { kalin: true }), metin('vekili')])]]), '**Alacaklı** vekili\n');
  assert.equal(md([[paragrafParcali([metin('H-', { kalin: true }), metin('1-', { kalin: true, punto: 14 }), metin(' sayılı')])]]), '**H-1-** sayılı\n');
});

test('stil işaretleri baş/son boşluğun dışında kalır; italik, üstü ve altı çizili korunur', () => {
  assert.equal(md([[paragrafParcali([metin('x'), metin('  Alacaklı ', { kalin: true }), metin('y')])]]), 'x  **Alacaklı** y\n');
  assert.equal(md([[paragrafParcali([metin('a '), metin('eğik', { italik: true }), metin(' '), metin('silik', { ustu: true }), metin(' '), metin('önemli', { alti: true })])]]),
    'a *eğik* ~~silik~~ <u>önemli</u>\n');
});

test('komşusundan farklı stildeki satır sonu korunur; stil işaretleri satırları aşmaz', () => {
  // İmza bloğu: kalın satırlar arasındaki satır sonu paragraf tabanı stilindedir.
  assert.equal(md([[paragrafParcali([metin('Sentetik Avukat', { kalin: true }), metin('\n'), metin('Sentetik Baro', { kalin: true })])]]),
    '**Sentetik Avukat**  \n**Sentetik Baro**\n');
  assert.equal(md([[paragrafParcali([metin('Mühür: '), resimParca(), metin('\n'), metin('Alt', { kalin: true })])]]),
    'Mühür: *(UDF belgesindeki görsel)*  \n**Alt**\n');
  assert.equal(md([[paragrafParcali([metin('a\nb', { kalin: true })])]]), '**a**  \n**b**\n');
});

test('ardışık satır sonları tek sert satır sonuna iner; vurgu ve liste maddesi bölünmez', () => {
  assert.equal(md([[paragrafParcali([metin('a', { kalin: true }), metin('\n', { kalin: true }), metin('\n', { kalin: true }), metin('b', { kalin: true })])]]),
    '**a**  \n**b**\n');
  assert.equal(md([[madde('a\n\nb')]]), '- a  \nb\n');
  assert.equal(md([[paragraf('a \n \n  b')]]), 'a  \nb\n');
});

test('noktalamayla biten ya da başlayan vurgu bitişik harfte HTML etiketine geçer', () => {
  assert.equal(md([[paragrafParcali([metin('DAVACI:', { kalin: true }), metin('Sentetik')])]]), '<b>DAVACI:</b>Sentetik\n');
  assert.equal(md([[paragrafParcali([metin('Sentetik'), metin('(vekil)', { italik: true })])]]), 'Sentetik<i>(vekil)</i>\n');
  assert.equal(md([[paragrafParcali([metin('x'), metin('"tırnak"', { kalin: true, italik: true, ustu: true, alti: true }), metin('y')])]]),
    'x<u><s><i><b>"tırnak"</b></i></s></u>y\n');
  // Boşluk, noktalama ya da paragraf ucu komşusunda Markdown işareti kalır.
  assert.equal(md([[paragrafParcali([metin('DAVACI: ', { kalin: true }), metin('Sentetik')])]]), '**DAVACI:** Sentetik\n');
  assert.equal(md([[paragrafParcali([metin('Sentetik '), metin('DAVACI:', { kalin: true })])]]), 'Sentetik **DAVACI:**\n');
  assert.equal(md([[paragrafParcali([metin('DAVACI:', { kalin: true }), metin(', b')])]]), '**DAVACI:**, b\n');
  assert.equal(md([[paragrafParcali([metin('Dava', { kalin: true }), metin('lı')])]]), '**Dava**lı\n');
});

test('sekmeleri boşluğa indirir ve satır başında kod bloğu oluşturmaz', () => {
  const sonuc = donustur(model([[paragrafParcali([sekme(), metin('ÖRNEKŞEHİR'), sekme(), sekme(), metin('Tarih')])]]));
  assert.equal(sonuc.markdown, 'ÖRNEKŞEHİR Tarih\n');
  assert.equal(uyari(sonuc, 'SEKME_HIZASI_KAYBOLDU').adet, 1);
});

test('numaralı, başlık ve tire ile başlayan paragrafı blok öğesine dönüştürmez', () => {
  assert.equal(md([[paragraf('1. Alacaklının adı'), paragraf('# Konu'), paragraf('- Ek'), paragraf('2) Borçlu')]]),
    '1\\. Alacaklının adı\n\n\\# Konu\n\n\\- Ek\n\n2\\) Borçlu\n');
  // Paragraf içi satır sonu sert satır sonudur; ikinci satır da blok başlatamaz.
  assert.equal(md([[paragraf('Konu:\n1. Talep\n-\n# Not')]]), 'Konu:  \n1\\. Talep  \n\\-  \n\\# Not\n');
});

test('satır içi Markdown ve HTML işaretleri kaçırılır', () => {
  assert.equal(md([[paragraf('<script>x</script> [bağ](javascript:y) `kod` ~~ &amp; A & B')]]),
    '\\<script\\>x\\</script\\> \\[bağ\\](javascript:y) \\`kod\\` \\~\\~ \\&amp; A & B\n');
});

test('ortalı kalın kısa satırı başlık sayar, uzun ortalı paragrafı ve kalın olmayanı saymaz', () => {
  const baslik = paragrafParcali([metin('ÖRNEK 1. İCRA DAİRESİ', { kalin: true })], { hiza: 'center' });
  assert.equal(md([[baslik]]), '## ÖRNEK 1. İCRA DAİRESİ\n');
  const uzun = paragrafParcali([metin(`Mahkememizce ${'yapılan yargılama sonucunda '.repeat(4)}karar verilmiştir`, { kalin: true })], { hiza: 'center' });
  assert.ok(!md([[uzun]]).startsWith('#'));
  assert.equal(md([[paragraf('ORTALI', { hiza: 'center' })]]), 'ORTALI\n');
  assert.equal(md([[paragrafParcali([metin('Büyük', { punto: 20 })])]]), '# Büyük\n');
  assert.equal(md([[paragrafParcali([metin('Orta', { punto: 16 })])]]), '## Orta\n');
  assert.equal(md([[paragrafParcali([metin('Kalın 14', { punto: 14, kalin: true })])]]), '### Kalın 14\n');
  assert.equal(md([[paragrafParcali([metin('C #', { punto: 20 })])]]), '# C \\#\n');
  // Birleşen aynı stilli parçalarda en büyük punto sayılır; sonuç parça sırasına bağlı değildir.
  assert.equal(md([[paragrafParcali([metin('a'), metin('BÜYÜK', { punto: 22 })])]]), '# aBÜYÜK\n');
  assert.equal(md([[paragrafParcali([metin('BÜYÜK', { punto: 22 }), metin('a')])]]), '# BÜYÜKa\n');
  // Boşluktan ibaret büyük puntolu parça başlık yapmaz.
  assert.equal(md([[paragrafParcali([metin('a'), metin(' ', { punto: 22 }), metin('b')])]]), 'a b\n');
});

test('kenarlıksız yerleşim tablosunu düz satırlara indirger', () => {
  const t = tablo([[hucre([paragraf('Alacaklı')]), hucre([paragraf('Örnek Kişi')])], [hucre([paragraf('1. Borçlu')]), hucre([])]], false);
  const sonuc = donustur(model([[t]]));
  assert.equal(sonuc.markdown, 'Alacaklı Örnek Kişi\n\n1\\. Borçlu\n');
  assert.ok(uyari(sonuc, 'YERLESIM_TABLOSU_DUZLESTIRILDI'));
});

test('colSpan boş sütunla, rowSpan alttaki satırda boş hücreyle hizayı korur', () => {
  const t = tablo([[hucre([paragraf('Başlık')], { cs: 2 })], [hucre([paragraf('a')]), hucre([paragraf('b')])]]);
  const sonuc = donustur(model([[t]]));
  assert.equal(sonuc.markdown, '| Başlık |  |\n| --- | --- |\n| a | b |\n');
  assert.ok(uyari(sonuc, 'BIRLESIK_HUCRE_BOLUNDU'));
  const dikey = tablo([[hucre([paragraf('Sol')], { rs: 2 }), hucre([paragraf('x')])], [hucre([paragraf('y')])], [hucre([paragraf('z')]), hucre([paragraf('w')])]]);
  assert.equal(md([[dikey]]), '| Sol | x |\n| --- | --- |\n|  | y |\n| z | w |\n');
});

test('tablo içinde liste ve görsel tek satırda kalır; içteki tablo düzleşir', () => {
  const ic = tablo([[hucre([paragraf('iç1')]), hucre([paragraf('iç2')])]]);
  const t = tablo([[hucre([paragraf('Ekler')]), hucre([madde('Vekaletname'), madde('Dekont'), { t: 'resim', r: {} }, ic])]]);
  const sonuc = donustur(model([[t]]));
  assert.equal(sonuc.markdown, '| Ekler | - Vekaletname - Dekont *(UDF belgesindeki görsel)* iç1 iç2 |\n| --- | --- |\n');
  assert.ok(uyari(sonuc, 'GORSEL_ATLANDI'));
});

test('iç içe listeyi 3 boşlukla girintiler ve maddeleri sıkı tutar', () => {
  assert.equal(md([[numara('Üst'), numara('Alt', 1), madde('Madde', 2), paragraf('Sonra')]]), '1. Üst\n   1. Alt\n      - Madde\n\nSonra\n');
  // Üst maddesi olmayan girintili madde kod bloğuna düşmez: düzey önceki maddenin bir altını geçmez, en çok 6'dır.
  assert.equal(md([[paragraf('Önce'), madde('Yetim', 3), madde('Alt', 5), paragraf('Ara'), numara('Yeni', 2)]]),
    'Önce\n\n- Yetim\n   - Alt\n\nAra\n\n1. Yeni\n');
  const derin = Array.from({ length: 9 }, (_, i) => madde(`d${i}`, i));
  assert.equal(md([derin]).split('\n').at(-2), `${'   '.repeat(6)}- d8`);
});

test('numaralı maddenin işareti evraktaki gibi yazılır: araya paragraf girince numara başa dönmez, harfli bent sayıya çevrilmez', () => {
  // Hüküm fıkraları: numarasız paragraf listeyi keser, sonraki fıkra 1'den başlamaz.
  assert.equal(md([[isaretli('1.', 'Kabulüne,'), paragraf('Bu kapsamda harcın hesaplanmasına,'), isaretli('2.', 'Tahsiline,'), isaretli('3.', 'Verilmesine,')]]),
    '1. Kabulüne,\n\nBu kapsamda harcın hesaplanmasına,\n\n2. Tahsiline,\n3. Verilmesine,\n');
  assert.equal(md([[isaretli('1)', 'a'), isaretli('2)', 'b')]]), '1) a\n2) b\n');
  // Harf, Romen rakamı ve tireli sayı Markdown listesi değildir; işaret madde metninin başında kalır.
  assert.equal(md([[isaretli('1.', 'Kabulüne,'), isaretli('a)', 'faizin', 1), isaretli('b)', 'masrafın', 1), isaretli('2.', 'Tahsiline,')]]),
    '1. Kabulüne,\n   - a) faizin\n   - b) masrafın\n2. Tahsiline,\n');
  assert.equal(md([[isaretli('I.', 'Usul'), isaretli('II.', 'Esas')], [isaretli('1-', 'Tireli')]]), '- I. Usul\n- II. Esas\n\n---\n\n- 1- Tireli\n');
  // 1'den başlamayan iç liste üst maddenin paragrafını bölemez: önüne boş satır konur, yoksa üst maddenin metnine karışır.
  assert.equal(md([[isaretli('1.', 'Üst'), isaretli('3.', 'Alt', 1), isaretli('4.', 'Alt', 1)]]), '1. Üst\n\n   3. Alt\n   4. Alt\n');
  // İç liste, üst maddenin işareti kadar girintilenir; "10. " altında 3 boşluk yetmez.
  assert.equal(md([[isaretli('10.', 'Üst'), isaretli('a)', 'Alt', 1), madde('En alt', 2), isaretli('11.', 'Son')]]),
    '10. Üst\n    - a) Alt\n       - En alt\n11. Son\n');
  // Tabloda madde işareti yazılmaz; evraktaki işaret yalın kalır.
  assert.equal(md([[tablo([[hucre([paragraf('Bentler')]), hucre([isaretli('2.', 'x'), isaretli('a)', 'y')])]])]]), '| Bentler | 2. x a) y |\n| --- | --- |\n');
  assert.equal(md([[paragraf('x', { liste: { tur: 'numara', duzey: 0 } })]]), '1. x\n');
});

test('numara öncekinin bir fazlası değilse liste ayrılır: görüntüleyici maddeyi yeniden numaralamaz', () => {
  // CommonMark sıralı listede yalnız ilk numarayı okur, sonrakileri birer artırır. Boş paragraf yazılmadığından ayrı iki
  // liste birleşiyor, ikinci listenin "1." maddesi ekranda "3." oluyordu.
  assert.equal(md([[isaretli('1.', 'Kabulüne,'), isaretli('2.', 'Tahsiline,'), paragraf(''), isaretli('1.', 'Tebliğine,'), isaretli('2.', 'İadesine,')]]),
    '1. Kabulüne,\n2. Tahsiline,\n\n<!-- -->\n\n1. Tebliğine,\n2. İadesine,\n');
  // Atlayan ve yinelenen numara (numaralı boş paragraf yazılmaz, numarası atlanır).
  assert.equal(md([[isaretli('1.', 'a'), isaretli('2.', ''), isaretli('3.', 'b'), isaretli('3.', 'c')]]), '1. a\n\n<!-- -->\n\n3. b\n\n<!-- -->\n\n3. c\n');
  // İç listede ayraç üst maddenin içinde kalır; üst listenin sayımı bozulmaz.
  assert.equal(md([[isaretli('10.', 'Üst'), isaretli('1.', 'a', 1), isaretli('4.', 'b', 1), isaretli('11.', 'Son')]]),
    '10. Üst\n    1. a\n\n    <!-- -->\n\n    4. b\n11. Son\n');
  assert.equal(md([[isaretli('1.', 'Üst'), isaretli('1.', 'a', 1), isaretli('1.', 'Yeni')]]), '1. Üst\n   1. a\n\n<!-- -->\n\n1. Yeni\n');
  // Ardışık liste düz kalır: araya iç liste ya da yazılmayan boş paragraf girmesi listeyi de düzeyi de bozmaz.
  assert.equal(md([[isaretli('1.', 'Üst'), isaretli('1.', 'a', 1), paragraf(' '), isaretli('2.', 'b', 1), isaretli('2.', 'Üst'), isaretli('1.', 'c', 1)]]),
    '1. Üst\n   1. a\n   2. b\n2. Üst\n   1. c\n');
  // Araya madde işareti, farklı ayraç, paragraf ya da sayfa sonu giren numara zaten yeni liste başlatır.
  assert.equal(md([[isaretli('1.', 'a'), madde('b'), isaretli('5.', 'c'), isaretli('2)', 'd')], [isaretli('1)', 'e'), paragraf('Ara'), isaretli('7)', 'f')]]),
    '1. a\n- b\n5. c\n2) d\n\n---\n\n1) e\n\nAra\n\n7) f\n');
  // Hücredeki numara liste değildir; ayraç yazılmaz.
  assert.equal(md([[tablo([[hucre([isaretli('1.', 'x'), isaretli('1.', 'y')])]])]]), '| 1. x 1. y |\n| --- |\n');
});

test('görseller gömülmez, metin yer tutucusu yazılır ve uyarı sayılır', () => {
  const sonuc = donustur(model([[{ t: 'resim', r: { veri: 'iVBORw0KGgo=' } }, paragrafParcali([metin('Mühür: '), resimParca()])]]));
  assert.equal(sonuc.markdown, '*(UDF belgesindeki görsel)*\n\nMühür: *(UDF belgesindeki görsel)*\n');
  assert.equal(sonuc.markdown.includes('data:'), false);
  assert.equal(uyari(sonuc, 'GORSEL_ATLANDI').adet, 2);
});

test('üst ve alt bilgiyi alıntı bloğu olarak korur, kapatıldığında uyarır', () => {
  const ek = { ust: [paragrafParcali([metin('T.C. ÖRNEK ADLİYESİ', { kalin: true })], { hiza: 'center' }), paragraf('1. kat')], alt: [paragraf('Sayfa altı')] };
  assert.equal(md([[paragraf('gövde')]], ek), '> **Üst bilgi:** **T.C. ÖRNEK ADLİYESİ**\n> \n> 1\\. kat\n\ngövde\n\n> **Alt bilgi:** Sayfa altı\n');
  const kapali = donustur(model([[paragraf('gövde')]], ek), { ustAltBilgiDahil: false });
  assert.equal(kapali.markdown, 'gövde\n');
  assert.equal(uyari(kapali, 'UST_ALT_BILGI_ATLANDI').adet, 2);
  // Üst/alt bilgide başlık işareti üretilmez; üst bilgiden sonra boş ilk sayfa gövdenin başına çizgi koymaz.
  assert.equal(md([[], [paragraf('gövde')]], { ust: [paragraf('Ü')] }), '> **Üst bilgi:** Ü\n\ngövde\n');
});

test('kesilmiş model uyarı verir; boş ya da bozuk model boş dize döndürür', () => {
  assert.ok(uyari(donustur(model([[paragraf('a')]], { kesildi: 'sure' })), 'BELGE_KESILDI'));
  assert.deepEqual(JSON.parse(JSON.stringify(donustur(model([])))), { markdown: '', uyarilar: [] });
  assert.equal(donustur(null).markdown, '');
  assert.equal(donustur({ bolumler: [[null, { t: 'bilinmeyen' }, paragrafParcali([])]] }).markdown, '');
});

test('ortasında uzun boşluk olan stilli parça, başlık ve hücre karesel süre almaz', () => {
  const uzun = `a${' '.repeat(200_000)}b`;
  const bas = performance.now();
  const kalin = md([[paragrafParcali([metin(uzun, { kalin: true })])]]);
  const baslik = md([[paragrafParcali([metin(uzun, { punto: 20 })])]]);
  const satirli = md([[paragraf(`${' '.repeat(200_000)}-${' '.repeat(200_000)}x\n${'-'.repeat(200_000)}x`)]]);
  const hucreli = md([[tablo([[hucre([paragraf(uzun)])]])]]);
  assert.ok(performance.now() - bas < 1000);
  assert.ok(kalin.startsWith('**a') && kalin.trimEnd().endsWith('b**'));
  assert.ok(baslik.startsWith('# a'));
  assert.ok(satirli.startsWith('\\-'));
  assert.equal(hucreli, '| a b |\n| --- |\n');
  assert.equal(md([[paragrafParcali([metin('Üst \n Başlık', { punto: 20 })])]]), '# Üst Başlık\n');
});

test('tablo modelin sütun sınırını aşmaz; dev birleşik hücreli tablo süre ve boyut sınırında kalır', () => {
  // udf.js her hücrenin colspan'ını 64'e, model.sutun'u da 64'e kıstırır; ilk satırda 782 × 64 sütunluk kaplama ve
  // binlerce boş satır, sınırsız çevirmede satır başına 50 bin sütun üretirdi (sekme donar, bellek tükenir).
  const ilk = Array.from({ length: 782 }, (_, i) => hucre([paragraf(`h${i}`)], { cs: 64 }));
  const dev = { t: 'tablo', kenar: true, agirlik: [], sutun: 64, satirlar: [ilk, ...Array.from({ length: 30000 }, () => [])] };
  const t0 = Date.now();
  const sonuc = donustur(model([[dev]]));
  const sure = Date.now() - t0;
  assert.ok(sure < 3000, `çeviri ${sure} ms sürdü`);
  assert.ok(sonuc.markdown.length <= 4 * 1024 * 1024 + 1, `çıktı ${sonuc.markdown.length} karakter`);
  const satirlar = sonuc.markdown.split('\n');
  assert.ok(satirlar.every(s => (s.match(/(?<!\\)\|/g) || []).length <= 65), 'satırda en çok 64 sütun');
  assert.ok(uyari(sonuc, 'BELGE_KESILDI'), 'kesilen çıktı uyarı verir');

  // Sınırın altında: model.sutun dar olsa bile fazla colspan sütun sayısını aşmaz; rowSpan hizası korunur.
  const dar = { t: 'tablo', kenar: true, agirlik: [], sutun: 2, satirlar: [[hucre([paragraf('a')], { cs: 9 })], [hucre([paragraf('b')]), hucre([paragraf('c')])]] };
  assert.equal(md([[dar]]), '| a |  |\n| --- | --- |\n| b | c |\n');
});

test('toplam çıktı sınırı aşılınca kalan bloklar yazılmaz ve uyarı verilir', () => {
  const uzun = 'x'.repeat(64 * 1024);
  const sonuc = donustur(model([Array.from({ length: 200 }, () => paragraf(uzun))]));
  assert.ok(sonuc.markdown.length <= 4 * 1024 * 1024 + 1);
  assert.ok(sonuc.markdown.length > 3 * 1024 * 1024, 'sınıra kadar yazılır');
  assert.ok(uyari(sonuc, 'BELGE_KESILDI'));
  assert.ok(!uyari(donustur(model([[paragraf('kısa')]])), 'BELGE_KESILDI'), 'normal belge kesilmez');
});

test('iç içe tablolarda | yalnız bir kez kaçırılır; derin iç içe tablo çıktıyı ve süreyi büyütmez', () => {
  const ic = tablo([[hucre([paragraf('a|b')])]], false);
  const dis = tablo([[hucre([ic])]]);
  assert.equal(md([[dis]]), '| a\\|b |\n| --- |\n');
  // 16 düzey iç içe kenarsız tablo, en içte 2 MiB '|' (model metin sınırı): her düzeyde yeniden kaçırma 17 kat büyütürdü.
  let govde = [paragraf('|'.repeat(2 * 1024 * 1024))];
  for (let d = 0; d < 16; d++) govde = [tablo([[hucre(govde)]], false)];
  const t0 = Date.now();
  const sonuc = donustur(model([govde]));
  assert.ok(Date.now() - t0 < 2000, `çeviri ${Date.now() - t0} ms`);
  assert.ok(sonuc.markdown.length <= 4 * 1024 * 1024 + 1);
});

test('sınırın altındaki büyük tablo eksiksiz yazılır; kesilen tablo tam satırda biter', () => {
  const satirlar = Array.from({ length: 4500 }, (_, i) => Array.from({ length: 10 }, (_, j) => hucre([paragraf(`${i}-${j} ${'x'.repeat(36)}`)])));
  const sonuc = donustur(model([[tablo(satirlar), paragraf('SON PARAGRAF')]]));
  assert.ok(!uyari(sonuc, 'BELGE_KESILDI'), 'kesilmez');
  assert.ok(sonuc.markdown.endsWith('SON PARAGRAF\n'));
  assert.equal(sonuc.markdown.split('\n').filter(s => s.startsWith('| 4499-')).length, 1);

  const dev = Array.from({ length: 20000 }, (_, i) => Array.from({ length: 10 }, (_, j) => hucre([paragraf(`${i}-${j} ${'y'.repeat(36)}`)])));
  const kesik = donustur(model([[tablo(dev), paragraf('SONRA')]]));
  assert.ok(uyari(kesik, 'BELGE_KESILDI'));
  assert.ok(kesik.markdown.length <= 4 * 1024 * 1024 + 1);
  const son = kesik.markdown.trimEnd().split('\n').pop();
  assert.match(son, /^\| \d+-0 .* \|$/, 'son satır yarım değil');
});

test('rowSpan yüzünden model sütun sayısını aşan hücre düşmez', () => {
  const t = { t: 'tablo', kenar: true, agirlik: [], sutun: 2, satirlar: [
    [hucre([paragraf('KAPLAYAN')], { rs: 2 }), hucre([paragraf('SAĞ ÜST')])],
    [hucre([paragraf('SAĞ ALT')]), hucre([paragraf('TAŞAN')])]] };
  assert.ok(md([[t]]).includes('|  | SAĞ ALT | TAŞAN |'));
  // Boş satırlar ve rowSpan'li ilk satır tabloyu tek satıra indirmez.
  const bos = { t: 'tablo', kenar: true, agirlik: [], sutun: 5, satirlar: [Array.from({ length: 5 }, () => hucre([paragraf('x')], { rs: 64 })), ...Array.from({ length: 3000 }, () => [])] };
  assert.ok(md([[bos], [paragraf('SONRA')]]).includes('SONRA'));
  // 64 sütunu aşan hücre yazılmaz ama sessizce düşmez: kesilme uyarısı verilir.
  const genis = { t: 'tablo', kenar: true, agirlik: [], sutun: 64, satirlar: [Array.from({ length: 70 }, (_, i) => hucre([paragraf(`s${i}`)]))] };
  const sonuc = donustur(model([[genis]]));
  assert.ok(sonuc.markdown.includes('| s63 |') && !sonuc.markdown.includes('s64'));
  assert.ok(uyari(sonuc, 'BELGE_KESILDI'));
});

test('üst ve alt bilginin alıntı öneki de çıktı sınırına sayılır', () => {
  const satirli = Array.from({ length: 16 }, () => paragraf('a\n'.repeat(65535)));
  const sonuc = donustur(model([[paragraf('gövde')]], { ust: satirli }));
  assert.ok(sonuc.markdown.length <= 4 * 1024 * 1024 + 1, `çıktı ${sonuc.markdown.length}`);
  assert.ok(uyari(sonuc, 'BELGE_KESILDI'));
});

test('API dondurulmuştur ve ikinci yükleme ilkini değiştirmez', () => {
  const context = vm.createContext({ UHD: {} });
  vm.runInContext(source, context);
  const ilk = context.UHD.udfMarkdown;
  vm.runInContext(source, context);
  assert.equal(context.UHD.udfMarkdown, ilk);
  assert.ok(Object.isFrozen(ilk));
});
