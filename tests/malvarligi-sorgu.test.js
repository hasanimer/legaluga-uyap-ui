const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const domTaklidi = require('./dom-taklidi.js');

// Araç, taşınmaz ve icra dosyası kartı (malvarligi-sorgu.js) dosya ekranından bağımsız sınanır; kişi ve kayıtlar uydurmadır.
const source = fs.readFileSync(path.join(__dirname, '../src/extension/malvarligi-sorgu.js'), 'utf8');

function kur() {
  const { Node, all } = domTaklidi(), document = {}, sorgular = [];
  let durduruldu = 0;
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const el = (tag, attrs, ...kids) => { const node = new Node(tag, attrs, document); node.append(...kids); return node; };
  const kart = context.UHDMalvarligi.create({ el, sorgula: (tur, secim) => sorgular.push({ tur, ...secim }), durdur: () => { durduruldu++; } });
  const bul = ad => all(kart.el).find(n => n.attrs['data-mal'] === ad);
  const bolum = (ad, tur) => all(kart.el).find(n => n.attrs[`data-mal-${ad}`] === tur);
  const birlesik = ad => ['arac', 'tasinmaz', 'icra'].map(tur => bolum(ad, tur).textContent).join('');
  return { kart, bul, bolum, birlesik, all, sorgular, durduruldu: () => durduruldu, ILLER: context.UHDMalvarligi.ILLER };
}
const borclu = { key: 'k1', label: 'Uydurma Kişi' };
const sonuc = (kayitlar, toplam = kayitlar.length) => ({ kayitlar, toplam, sorguTarihi: '03/10/2026 15:30' });

test('il listesi 81 tekil ildir; il kodu plaka kodudur', () => {
  const t = kur();
  assert.equal(t.ILLER.length, 81);
  assert.equal(new Set(t.ILLER).size, 81);
  assert.deepEqual(['Adana', 'Ankara', 'İstanbul', 'İzmir', 'Şanlıurfa', 'Zonguldak', 'Düzce'].map(ad => t.ILLER.indexOf(ad) + 1), [1, 6, 34, 35, 63, 67, 81]);
});

test('düğmeler borçlu seçilince açılır, seçilen il ve yılı sayı olarak verir; Durdur yalnız sorgu sürerken görünür', async () => {
  const t = kur(), dugme = t.bul('icra');
  t.kart.ciz({ mesgul: false, borclu: null, suruyor: false });
  await dugme.click();
  assert.equal(t.sorgular.length, 0);
  t.kart.ciz({ mesgul: false, borclu, suruyor: false });
  t.bul('il').value = '6'; t.bul('yil').value = '2024';
  await dugme.click();
  assert.deepEqual(t.sorgular, [{ tur: 'icra', il: 6, yil: 2024 }]);
  assert.equal(t.bolum('stop', 'icra').hidden, true);
  t.kart.ciz({ mesgul: true, borclu, suruyor: true });
  assert.equal(dugme.disabled, true);
  assert.equal(t.bolum('stop', 'icra').hidden, false);
  assert.equal(t.bolum('stop', 'arac').hidden, true);
  assert.equal(dugme.textContent, 'Sorgulanıyor…');
  assert.equal(t.bul('arac').textContent, 'Sorgula');
  await t.bolum('stop', 'icra').click();
  assert.equal(t.durduruldu(), 1);
});

test('ücretli istek gönderilince Durdur kapanır ve sonucun kaydedileceği, belirsizse kaydedilemeyebileceği yazar; sonraki sorguda Durdur yine açılır', () => {
  const t = kur(), stop = t.bolum('stop', 'arac'), ciz = gonderildi => t.kart.ciz({ mesgul: true, borclu, suruyor: true, gonderildi });
  t.kart.adim('arac', 'sorgu'); ciz(false);
  assert.deepEqual([stop.hidden, stop.disabled], [false, false]);
  t.kart.adim('arac', 'gonderildi'); ciz(true);
  assert.deepEqual([stop.hidden, stop.disabled], [true, true]);
  assert.match(t.bolum('ileti', 'arac').textContent, /^Ücretli sorgu UYAP’a gönderildi.*Ekranı kapatsanız da sonuç kaydedilir\.$/);
  t.kart.adim('arac', 'gonderildi', true); ciz(true);
  assert.equal(t.bolum('ileti', 'arac').textContent, 'Ücretli sorgu UYAP’a gönderildi; sonucu bekleniyor. Sonuç kaydedilemeyebilir; gelene kadar bu ekranı kapatmayın.');
  t.kart.adim('arac', 'kontrol'); ciz(false);
  assert.deepEqual([stop.hidden, stop.disabled], [false, false]);
});

test('sonuç borçluya bağlıdır; boş alan yazılmaz, onay verilmeyen sorgu önceki sonucu silmez', () => {
  const t = kur(), ciz = b => t.kart.ciz({ mesgul: false, borclu: b, suruyor: false });
  t.kart.sonuc('tasinmaz', borclu, sonuc([{ ada: '10', parsel: '', nitelik: 'ARSA', il: 'ÖRNEKİL' }]), {});
  t.kart.sonuc('icra', borclu, sonuc([]), { il: 34, yil: 0 });
  ciz(borclu);
  const metin = t.birlesik('kayit');
  assert.match(metin, /Ada 10 \/ Parsel -ÖRNEKİL · ARSA/);
  assert.match(metin, /UYAP bu borçlunun alacaklı olduğu icra dosyası bildirmedi/);
  assert.match(t.bolum('ozet', 'icra').textContent, /^0 kayıt · İstanbul · Son güncelleme: 03\.10\.2026 15:30$/);
  assert.equal(t.bolum('ozet', 'arac').textContent, 'Henüz sorgulanmadı');
  assert.deepEqual([t.bul('icra').textContent, t.bul('arac').textContent], ['Yeniden sorgula', 'Sorgula']);
  assert.doesNotMatch(metin, /undefined|Kat:|Araçlar/);
  t.kart.sonuc('tasinmaz', borclu, null, {});
  ciz(borclu);
  assert.equal(t.birlesik('kayit'), metin);
  assert.equal(t.bolum('ileti', 'tasinmaz').textContent, 'Sorgu başlatılmadı.');
  ciz({ key: 'k2', label: 'Öteki' });
  assert.equal(t.birlesik('kayit'), '');
});

test('hata iletisi: tanınan hata kendi metnini gösterir, tanınmayan hatanın ham metni gösterilmez', () => {
  const t = kur(), ileti = t.bolum('ileti', 'tasinmaz');
  const yazi = error => { t.kart.adim('tasinmaz', 'sorgu'); t.kart.hata(error); t.kart.ciz({ mesgul: false, borclu, suruyor: false }); return ileti.textContent; };
  assert.equal(yazi(Object.assign(new Error('Sonuç doğrulanamadı.'), { code: 'API_RESPONSE' })), 'Sonuç doğrulanamadı.');
  assert.match(yazi(new Error('ham sunucu metni')), /^Sorgu tamamlanamadı\. Otomatik tekrar yapılmadı/);
  assert.equal(ileti.attrs['data-hata'], '1');
  assert.equal(t.birlesik('ileti'), ileti.textContent, 'hata yalnız ait olduğu bölümde görünür');
  assert.match(yazi(Object.assign(new Error('x'), { name: 'AbortError' })), /^Durduruldu/);
  assert.equal(ileti.attrs['data-hata'], '0');
});

test('onay metni ücreti ya da kalan hakkı yazar; hak bilinmiyorsa sayı yazmaz', () => {
  const { kart } = kur(), bilgi = { hak: { kalan: 3, limit: 5 }, charged: false, chargedFiles: 0, tutar: '0' };
  assert.match(kart.onay('arac', borclu, bilgi).ileti, /Uydurma Kişi.*Kalan hak: 3\/5/);
  assert.doesNotMatch(kart.onay('arac', borclu, { ...bilgi, hak: null }).ileti, /Kalan hak/);
  const ucretli = kart.onay('icra', borclu, { ...bilgi, charged: true, chargedFiles: 1, tutar: '5,25 TL' });
  assert.match(ucretli.baslik + ucretli.ileti, /Ücretli icra dosyası.*5,25 TL.*1 dosya/);
});

test('onay, silinecek eski sonuçları kesinse “silinecek”, sonucun uzunluğuna bağlıysa “silinebilir” diye yazar; silme sonradan bildirilir', () => {
  const t = kur(), bilgi = { hak: null, charged: true, chargedFiles: 1, tutar: '5,25 TL' }, yok = { dosya: 0, borclu: 0 };
  const son = yer => t.kart.onay('arac', borclu, { ...bilgi, yer }).ileti.split('(1 dosya).')[1];
  assert.equal(son(undefined), '');
  assert.equal(son({ kesin: yok, olasi: yok }), '');
  assert.equal(son(null), ' Kayıt yeri denetlenemedi; sonuç kaydedilemeyebilir.');
  assert.equal(son({ kesin: { dosya: 2, borclu: 1 }, olasi: { dosya: 2, borclu: 1 } }),
    ' Kayıt yeri dolu: en eski 2 dosyanın ve bu dosyadaki en eski 1 borçlunun araç, taşınmaz ve icra dosyası sonuçları silinecek; vazgeçerseniz silinmez.');
  assert.equal(son({ kesin: yok, olasi: { dosya: 6, borclu: 0 } }),
    ' Kayıt yeri dolmak üzere: en çok 6 eski dosyanın araç, taşınmaz ve icra dosyası sonuçları silinebilir; vazgeçerseniz silinmez.');
  assert.equal(son({ kesin: { dosya: 1, borclu: 0 }, olasi: { dosya: 7, borclu: 0 } }),
    ' Kayıt yeri dolu: en eski 1 dosyanın araç, taşınmaz ve icra dosyası sonuçları silinecek, sonuç uzunsa en çok 7 dosyanınki silinebilir; vazgeçerseniz silinmez.');
  t.kart.adim('arac', 'sorgu');
  assert.equal(t.kart.silindi(yok), '');
  assert.equal(t.kart.silindi({ dosya: 0, borclu: 1 }), 'Kayıt yeri dolduğu için bu dosyadaki en eski 1 borçlunun araç, taşınmaz ve icra dosyası sonuçları silindi.');
  t.kart.ciz({ mesgul: false, borclu, suruyor: false });
  assert.match(t.bolum('ileti', 'arac').textContent, /^Kayıt yeri dolduğu için/);
  assert.equal(t.bolum('ileti', 'arac').attrs['data-hata'], '0');
});

test('uzun listenin ilk 10 kaydı açık gelir; yeniden çizim açılmış listeyi kapatmaz, yeni sonuç yeniler', () => {
  const t = kur(), ciz = () => t.kart.ciz({ mesgul: false, borclu, suruyor: false });
  const liste = n => sonuc(Array.from({ length: n }, (_, i) => ({ birim: 'Örnek İcra Dairesi', dosyaNo: `2025/${i + 1}` })));
  const kalan = () => t.all(t.bolum('kayit', 'icra')).find(n => n.tag === 'details');
  t.kart.sonuc('icra', borclu, liste(10), { il: 0, yil: 2025 }); ciz();
  assert.equal(kalan(), undefined);
  t.kart.sonuc('icra', borclu, liste(14), { il: 0, yil: 2025 }); ciz();
  const ilk = kalan();
  assert.match(ilk.textContent, /^Kalan 4 kaydı göster.*2025\/11.*2025\/14/);
  ciz();
  assert.equal(kalan(), ilk);
});

test('seçili borçlu kartta yazar; şirket ve kurumda il ya da yıl gerektiği sorgudan önce söylenir', () => {
  const t = kur(), ciz = b => t.kart.ciz({ mesgul: false, borclu: b, suruyor: false });
  ciz(null);
  assert.match(t.bul('secili').textContent, /Önce yukarıdan bir borçlu seçin/);
  ciz({ ...borclu, turu: 0 });
  assert.equal(t.bul('secili').textContent, 'Seçili borçlu: Uydurma Kişi');
  assert.match(t.bul('kural').textContent, /^İsteğe bağlı/);
  ciz({ ...borclu, turu: 1 });
  assert.match(t.bul('kural').textContent, /seçmeniz gerekir/);
});

test('kaydedilen sonuç son güncelleme tarihiyle açılır; bu ekranda yapılan sorgunun yerini almaz', () => {
  const t = kur(), ciz = b => t.kart.ciz({ mesgul: false, borclu: b, suruyor: false });
  const eski = { at: 1000, sorguTarihi: '01/09/2026 09:05', toplam: 1500, secim: { il: 6, yil: 2024 }, kayitlar: [{ birim: 'Örnek İcra Dairesi', dosyaNo: '2024/1' }] };
  t.kart.sonuc('arac', borclu, sonuc([{ plaka: '00 YENİ 00' }]), {});
  t.kart.yukle({ k1: { icra: eski, arac: { ...eski, secim: undefined, kayitlar: [{ plaka: '00 ESKİ 00' }] } }, k2: { tasinmaz: { ...eski, toplam: 0, kayitlar: [] } } });
  ciz(borclu);
  assert.equal(t.bolum('ozet', 'icra').textContent, '1500 kaydın ilk 1 tanesi · Ankara · 2024 yılı · Son güncelleme: 01.09.2026 09:05');
  assert.equal(t.bul('icra').textContent, 'Yeniden sorgula');
  assert.match(t.bolum('kayit', 'arac').textContent, /00 YENİ 00/);
  assert.equal(t.bolum('ozet', 'tasinmaz').textContent, 'Henüz sorgulanmadı', 'öteki borçlunun kaydı gösterilmez');
  ciz({ key: 'k2', label: 'Öteki' });
  assert.match(t.bolum('ozet', 'tasinmaz').textContent, /^0 kayıt · Son güncelleme: 01\.09\.2026 09:05$/);
  assert.equal(t.sorgular.length, 0, 'kaydı göstermek sorgu başlatmaz');
});

test('kayıt okunamazsa "henüz sorgulanmadı" denmez', () => {
  const t = kur();
  t.kart.yukle(null);
  t.kart.ciz({ mesgul: false, borclu, suruyor: false });
  assert.equal(t.bolum('ozet', 'arac').textContent, 'Kaydedilen sonuç okunamadı');
  t.kart.sonuc('arac', borclu, sonuc([]), {});
  t.kart.ciz({ mesgul: false, borclu, suruyor: false });
  assert.match(t.bolum('ozet', 'arac').textContent, /^0 kayıt · Son güncelleme: /);
});
