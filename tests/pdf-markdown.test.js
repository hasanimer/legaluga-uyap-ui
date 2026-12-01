const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// PDF → Markdown çevirici (pdf-markdown.js) sentetik sayfa dökümleriyle sınanır; metinler uydurmadır.
const source = fs.readFileSync(path.join(__dirname, '../src/extension/pdf-markdown.js'), 'utf8');
function cevirici() {
  const context = vm.createContext({ UHD: {} });
  vm.runInContext(source, context);
  return context.UHD.pdfMarkdown;
}
const api = cevirici();
const { donustur, yaziTipi, ogeKur, gorselOlc, SINIR } = api;
const plain = v => JSON.parse(JSON.stringify(v));

const oge = (m, x, y, ek = {}) => ({
  m, x, y, en: ek.en ?? Math.max(6, m.length * 6), boy: ek.boy ?? 11,
  kalin: ek.kalin ?? false, egik: ek.egik ?? false, simge: ek.simge ?? false, dondu: ek.dondu ?? false
});
const sayfa = (ogeler, ek = {}) => ({ boy: ek.boy ?? 842, gorsel: ek.gorsel ?? 0, gorselOran: ek.gorselOran ?? 0, ogeler });

test('başlık, paragraf, kalın/eğik vurgu, madde listesi ve kaçış üretir', () => {
  const sonuc = donustur({
    sayfalar: [sayfa([
      oge('DİLEKÇE BAŞLIĞI', 72, 140, { boy: 16, kalin: true }),
      oge('Birinci paragrafta ', 72, 180, { en: 100 }),
      oge('önemli', 173, 180, { en: 40, kalin: true }),
      oge(' ve ', 214, 180, { en: 18 }),
      oge('eğik', 233, 180, { en: 24, egik: true }),
      oge(' *yıldız* metni.', 258, 180, { en: 90 }),
      oge('• Birinci madde', 84, 220),
      oge('• İkinci madde', 84, 236)
    ])]
  });
  assert.equal(sonuc.kod, undefined);
  assert.deepEqual(plain(sonuc.uyarilar), []);
  assert.equal(sonuc.markdown, '# DİLEKÇE BAŞLIĞI\n\nBirinci paragrafta **önemli** ve *eğik* \\*yıldız\\* metni.\n\n- Birinci madde\n- İkinci madde\n');
});

test('satır sonu yumuşak tire ve sözcük içi tire boşluksuz birleşir; bağlı harfler açılır', () => {
  const sonuc = donustur({
    sayfalar: [sayfa([
      oge('Sentetik mahkeme dosya\xad', 72, 200, { en: 400 }),
      oge('sında \uFB01il ve B-', 72, 214, { en: 400 }),
      oge('Blok kaydı incelendi.', 72, 228, { en: 150 })
    ])]
  });
  assert.equal(sonuc.kod, undefined);
  assert.equal(sonuc.markdown, 'Sentetik mahkeme dosyasında fiil ve B-Blok kaydı incelendi.\n');
});

test('çok sayfalı belgede yinelenen üst/alt bilgi çıkarılır ve uyarı verilir', () => {
  const sayfalar = [1, 2, 3, 4].map(no => sayfa([
    oge('Sentetik Mahkeme Üst Bilgi', 72, 40, { boy: 9 }),
    oge(`Sayfa ${no} gövde metni burada yer alır.`, 72, 200),
    oge(`Sayfa ${no} / 4`, 260, 810, { boy: 9 })
  ]));
  const sonuc = donustur({ sayfalar });
  assert.equal(sonuc.kod, undefined);
  assert.ok(!sonuc.markdown.includes('Üst Bilgi'));
  assert.ok(!sonuc.markdown.includes('/ 4'));
  assert.ok(sonuc.markdown.includes('Sayfa 1 gövde metni'));
  assert.ok(sonuc.markdown.includes('Sayfa 4 gövde metni'));
  assert.deepEqual(plain(sonuc.uyarilar.find(u => u.kod === 'ust-alt')), { kod: 'ust-alt', adet: 8 });
});

test('taranmış ve kısmen taranmış PDF reddedilir', () => {
  const taranmis = donustur({ sayfalar: [sayfa([], { gorsel: 1, gorselOran: 0.9 })] });
  assert.equal(taranmis.kod, 'md-taranmis');

  const kismen = donustur({
    sayfalar: [
      sayfa([oge('Birinci sayfada yeterli gövde metni vardır.', 72, 200)]),
      sayfa([oge('İkinci sayfada yeterli gövde metni vardır.', 72, 200)]),
      sayfa([oge('Sayfa 3', 260, 810)], { gorsel: 1, gorselOran: 0.9 })
    ]
  });
  assert.equal(kismen.kod, 'md-kismen-taranmis');
  assert.deepEqual(plain(kismen.sayfalar), [3]);
});

test('çok sütunlu, tablo yoğun, sağdan sola ve aşırı döndürülmüş belgeler reddedilir', () => {
  const cokSutun = donustur({
    sayfalar: [sayfa([
      ...Array.from({ length: 6 }, (_, i) => oge(`Sol sütun uzun satırı ${i} burada`, 50, 150 + i * 16, { en: 180 })),
      ...Array.from({ length: 6 }, (_, i) => oge(`Sağ sütun uzun satırı ${i} burada`, 320, 150 + i * 16, { en: 180 }))
    ])]
  });
  assert.equal(cokSutun.kod, 'md-cok-sutun');

  const tablo = donustur({
    sayfalar: [sayfa(
      Array.from({ length: 5 }, (_, i) => [
        oge(`Ad ${i}`, 50, 150 + i * 18, { en: 40 }),
        oge(`Tutar ${i}`, 200, 150 + i * 18, { en: 45 }),
        oge(`Tarih ${i}`, 360, 150 + i * 18, { en: 50 })
      ]).flat()
    )]
  });
  assert.equal(tablo.kod, 'md-tablo');

  const rtl = donustur({ sayfalar: [sayfa([oge('النص العربي التجريبي للوثيقة القانونية', 72, 200)])] });
  assert.equal(rtl.kod, 'md-rtl');

  const donuk = donustur({
    sayfalar: [sayfa([
      oge('Kısa metin.', 72, 200),
      oge('Döndürülmüş uzun metin '.repeat(12), 100, 300, { dondu: true })
    ])]
  });
  assert.equal(donuk.kod, 'md-dondurulmus');
});

test('az sayıda döndürülmüş filigran metni atlanır ve uyarı olarak bildirilir', () => {
  const sonuc = donustur({
    sayfalar: [sayfa([
      oge('Belgenin uzun normal gövde metni burada yer alır ve devam eder.', 72, 200),
      oge('ÖRNEKTİR', 200, 400, { dondu: true })
    ])]
  });
  assert.equal(sonuc.kod, undefined);
  assert.ok(!sonuc.markdown.includes('ÖRNEKTİR'));
  assert.deepEqual(plain(sonuc.uyarilar), [{ kod: 'dondurulmus', adet: 1 }]);
});

test('geçersiz girdi, boş belge, sayfa sınırı ve metin sınırı kendi koduyla reddedilir', () => {
  assert.equal(donustur(null).kod, 'md-gecersiz');
  assert.equal(donustur({ sayfalar: [] }).kod, 'md-gecersiz');
  assert.equal(donustur({ sayfalar: [sayfa([])] }).kod, 'md-bos');
  const fazlaSayfa = Array.from({ length: SINIR.sayfa + 1 }, () => sayfa([oge('x', 72, 200)]));
  assert.equal(donustur({ sayfalar: fazlaSayfa }).kod, 'md-sayfa-siniri');
  const fazlaMetin = sayfa([oge('a'.repeat(SINIR.metin + 1), 72, 200)]);
  assert.equal(donustur({ sayfalar: [fazlaMetin] }).kod, 'md-metin-siniri');
});

test('PDF.js yardımcıları (yaziTipi, ogeKur, gorselOlc) yazı tipini, dönüşümü ve görsel alanını doğru çıkarır', () => {
  assert.deepEqual(plain(yaziTipi({ name: 'ABCDEF+LiberationSerif-BoldItalic' })), { kalin: true, egik: true, simge: false });
  assert.deepEqual(plain(yaziTipi({ name: 'OpenSymbol' })), { kalin: false, egik: false, simge: true });

  const vp = [1, 0, 0, -1, 0, 842];
  const normal = ogeKur({ str: 'Merhaba', width: 50, transform: [12, 0, 0, 12, 72, 700] }, vp, { kalin: true });
  assert.equal(normal.x, 72);
  assert.equal(normal.y, 142);
  assert.equal(normal.boy, 12);
  assert.equal(normal.dondu, false);
  assert.equal(normal.kalin, true);

  const donuk = ogeKur({ str: 'Filigran', width: 50, transform: [0, 12, -12, 0, 72, 700] }, vp, {});
  assert.equal(donuk.dondu, true);

  const OPS = { save: 1, restore: 2, transform: 3, paintImageXObject: 4 };
  const olcum = gorselOlc([1, 3, 4, 2], [[], [300, 0, 0, 400, 0, 0], [], []], OPS, 600 * 400);
  assert.deepEqual(plain(olcum), { adet: 1, oran: 0.5 });
});

test('büyük puntolu başlıkta harf aralığı 1.2 pt üstü olsa da sözcük bölünmez', () => {
  const sonuc = donustur({
    sayfalar: [sayfa([
      oge('KA', 72, 120, { en: 32, boy: 24, kalin: true }),
      oge('RAR', 106, 120, { en: 48, boy: 24, kalin: true }),
      oge('Normal gövde paragrafı burada yer alır.', 72, 180, { boy: 11 })
    ])]
  });
  assert.equal(sonuc.kod, undefined);
  assert.equal(sonuc.markdown, '# KARAR\n\nNormal gövde paragrafı burada yer alır.\n');
});
