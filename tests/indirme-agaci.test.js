const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Toplu indir sekmesinin seçim ağacı (indirme-agaci.js) dosya ekranından bağımsız sınanır: satırlar ve klasörler sentetiktir.
const source = fs.readFileSync(path.join(__dirname, '../src/extension/indirme-agaci.js'), 'utf8');
const domTaklidi = require('./dom-taklidi.js');

function kur() {
  const { Node, all } = domTaklidi();
  const document = { activeElement: null };
  domTaklidi.tarayiciEkleri(Node, all, document);
  Node.prototype.getAttribute = function (key) { return Object.hasOwn(this.attrs, key) ? this.attrs[key] : null; };
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const el = (tag, attrs, ...kids) => { const node = new Node(tag, attrs, document); node.append(...kids); return node; };
  let degisim = 0;
  const agac = context.UHDIndirmeAgaci.create({ el, kimlik: 't', norm: v => String(v || '').toLocaleLowerCase('tr-TR'), onChange: () => { degisim++; } });
  const dugumler = () => all(agac.root).filter(n => n.attrs.role === 'treeitem');
  const bul = (level, text) => dugumler().find(n => n.attrs['aria-level'] === String(level) && n.textContent.includes(text));
  const tikla = node => all(agac.root).find(n => n.attrs['data-zip'] === 'agac').events.click[0]({ target: node });
  const dugme = zip => all(agac.root).find(n => n.attrs['data-zip'] === zip);
  return { agac, dugumler, bul, tikla, dugme, all, degisim: () => degisim };
}
const satir = (no, tur, extra = {}) => ({ k: `${no}|01.10.2026|${tur}`, dosya: '2031/100', tur, onay: '01.10.2026', no, ...extra });
function liste() {
  const rapor = satir('1', 'Bilirkişi Raporu'), dilekce = satir('2', 'Dilekçe');
  const ek = { ...satir('1', 'Hesap tablosu'), k: `${rapor.k}|ek|0`, ana: rapor, ekIndis: 0 };
  return { rapor, dilekce, ek, rows: [rapor, ek, dilekce] };
}
const klasorler = ({ rapor, dilekce, ek }) => () => [{ key: '["dosya","2031/100"]', title: 'Dosya 2031/100', categories: [
  { key: 'bilirkisi raporu', title: 'Bilirkişi Raporu', items: [rapor, ek] }, { key: 'dilekce', title: 'Dilekçe', items: [dilekce] }] }];

test('varsayılan seçim her şeydir; klasör işareti alt düğümleri üç durumlu günceller', () => {
  const t = kur(), l = liste();
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: l.rows });
  assert.equal(t.agac.tumu(), true);
  assert.ok(t.dugumler().every(n => n.attrs['aria-checked'] === 'true'));
  assert.equal(t.bul(1, 'Dosya').attrs['aria-expanded'], 'true');
  assert.equal(t.bul(2, 'Dilekçe').attrs['aria-expanded'], 'false', 'tür klasörleri kapalı başlar');
  t.tikla(t.bul(2, 'Bilirkişi'));
  assert.equal(t.bul(2, 'Bilirkişi').attrs['aria-checked'], 'false');
  assert.equal(t.bul(1, 'Dosya').attrs['aria-checked'], 'mixed');
  assert.equal(t.agac.tumu(), false);
  assert.deepEqual(JSON.parse(JSON.stringify(t.agac.secim())), { mod: 'haric', keys: [l.rapor.k + '\n2031/100', l.ek.k + '\n2031/100'] });
  assert.equal(t.agac.secili(l.dilekce), true); assert.equal(t.agac.secili(l.ek), false);
  assert.equal(t.degisim(), 1);
});

test('hazır seçimler ve ekler: Seçimi temizle dahil kipine geçer, ekler kapalıyken ek ne seçilir ne listelenir; kilit işareti engeller', async () => {
  const t = kur(), l = liste();
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: [l.rapor, l.ek] });
  await t.dugme('secim-temizle').click();
  assert.equal(t.agac.secim().mod, 'dahil'); assert.ok(t.dugumler().every(n => n.attrs['aria-checked'] === 'false'));
  await t.dugme('secim-son20').click();
  assert.equal(t.agac.secili(l.rapor), true); assert.equal(t.agac.secili(l.ek), true); assert.equal(t.agac.secili(l.dilekce), false);
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), ekler: false, son20: [l.rapor, l.ek] });
  assert.equal(t.agac.secili(l.ek), false);
  assert.match(t.dugme('secim-sayi').textContent, /^Seçili: 1 evrak \+ 0 ek \/ toplam 2\./);
  t.agac.kilitle(true);
  t.tikla(t.bul(1, 'Dosya'));
  assert.equal(t.agac.secili(l.dilekce), false, 'kilitliyken işaret değişmez');
  assert.ok(t.all(t.agac.root).filter(n => n.attrs.class === 'ti-kutu').every(k => k.disabled));
});

test('arama görünen düğümleri süzer, seçimi değiştirmez; kısmi listede sayılar + taşır', async () => {
  const t = kur(), l = liste();
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), kismi: true });
  await t.dugme('agac-ara').fill('hesap');
  assert.deepEqual(t.dugumler().map(n => n.attrs['aria-level']).join(), '1,2,3,4', 'eki uyan evrak ve klasörü görünür, öteki klasör gizlenir');
  assert.equal(t.agac.tumu(), true);
  assert.match(t.dugme('secim-sayi').textContent, /^Seçili: 2\+ evrak \+ 1\+ ek \/ toplam 3\+\./);
});

test('ekler kapalıyken işaretlenen evrakın ekleri ekler açılınca evrakı izler (hariç ve dahil kipinde)', () => {
  for (const kip of ['haric', 'dahil']) {
    const t = kur(), l = liste();
    t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: l.rows, ekler: false });
    if (kip === 'dahil') t.dugme('secim-temizle').events.click[0]();
    t.tikla(t.bul(2, 'Bilirkişi Raporu'));   // tür klasörü kapalı başlar; klasör işareti içindeki evrakı (ve gizli ekini) işaretler
    t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: l.rows, ekler: true });
    assert.equal(t.agac.secili(l.ek), t.agac.secili(l.rapor), kip);
    assert.equal(t.agac.secili(l.rapor), kip === 'dahil', kip);
  }
});

test('Yeni seçimi yalnız ağaçta bulunan evrakları sayar ve seçer', () => {
  const t = kur(), l = liste(), kayip = satir('9', 'Listede olmayan yeni evrak');
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: l.rows, yeni: [l.dilekce, kayip] });
  assert.equal(t.dugme('secim-yeni').textContent, 'Yeni (1)');
  t.dugme('secim-yeni').events.click[0]();
  assert.equal(t.agac.secili(l.dilekce), true); assert.equal(t.agac.secili(l.rapor), false);
  t.agac.guncelle({ satirlar: l.rows, klasorler: klasorler(l), son20: l.rows, yeni: [kayip] });
  assert.equal(t.dugme('secim-yeni').hidden, true);
});

test('aynı bilgileri taşıyan evrakların (aynı anahtar) satırları gruptaki sırayla ayrı seçilir; grubu olmayan satırın anahtarı değişmez', () => {
  const t = kur(), ana = sira => satir('0', 'Kapalı E-Tebliğ Mazbatası', { grupSira: sira, grupBoyu: 2 });
  const [a1, a2] = [ana(1), ana(2)], ek = a => ({ ...satir('0', 'Tebliğ belgesi'), k: `${a.k}|ek|0`, ana: a, ekIndis: 0, grupSira: a.grupSira, grupBoyu: 2 });
  const rows = [a1, ek(a1), a2, ek(a2)];
  t.agac.guncelle({ satirlar: rows, son20: rows, yeni: [a2], klasorler: () => [{ key: '["dosya","2031/100"]', title: 'Dosya 2031/100',
    categories: [{ key: 'mazbata', title: 'Kapalı E-Tebliğ Mazbatası', items: rows }] }] });
  assert.equal(t.dugme('secim-yeni').textContent, 'Yeni (1)');
  t.dugme('secim-yeni').events.click[0]();
  assert.equal(t.agac.secili(a2), true); assert.equal(t.agac.secili(a1), false); assert.equal(t.agac.secili(ek(a1)), false);
  const { anahtar } = require('../src/extension/indirme-agaci.js');
  assert.equal(anahtar(a1), `${a1.k}\n2031/100\n1`); assert.equal(anahtar(ek(a2)), `${a1.k}|ek|0\n2031/100\n2`);
  assert.equal(anahtar(satir('1', 'Dilekçe')), '1|01.10.2026|Dilekçe\n2031/100');
});

const durumOf = (o = {}) => ({ inen: new Set(o.inen), alinamaz: new Set(o.alinamaz), onceAtlanan: new Set(o.onceAtlanan), belirsiz: o.belirsiz || 0 });

test('İnmemişler: kayıtla hazır seçilir, klasör ve satır metinle anlatır, elle değişiklik kayıt yenilenince korunur', async () => {
  const t = kur(), l = liste(), dugme = t.dugme('secim-inmemis'), ortak = { satirlar: l.rows, klasorler: klasorler(l), onSecim: true };
  t.agac.guncelle({ ...ortak }); assert.equal(dugme.hidden, true);
  t.agac.guncelle({ ...ortak, durum: durumOf({ inen: [l.dilekce], onceAtlanan: [l.rapor] }) });
  assert.equal(dugme.hidden, false); assert.equal(dugme.textContent, 'İnmemişler (2)'); assert.equal(dugme.attrs['aria-pressed'], 'true');
  assert.equal(t.agac.tumu(), false); assert.equal(t.agac.secili(l.dilekce), false); assert.equal(t.agac.secili(l.ek), true);
  assert.match(t.bul(2, 'Dilekçe').textContent, /tümü inmiş/); assert.match(t.bul(2, 'Bilirkişi').textContent, /2 inmemiş/);
  t.tikla(t.bul(2, 'Dilekçe').querySelector('.ti-ok'));
  assert.match(t.bul(3, 'Dilekçe').textContent, /daha önce indirildi/);
  t.tikla(t.bul(3, 'Dilekçe')); assert.equal(t.agac.secili(l.dilekce), true); assert.equal(dugme.attrs['aria-pressed'], 'false');
  t.agac.guncelle({ ...ortak, durum: durumOf({ inen: [l.dilekce, l.rapor, l.ek] }) });
  assert.equal(t.agac.secili(l.dilekce), true, 'elle seçilen kalır'); assert.equal(t.agac.secili(l.rapor), false);
  t.agac.yenile(); t.agac.guncelle({ ...ortak, durum: durumOf({ inen: l.rows }) }); assert.equal(t.agac.hepsiInmis(), true);
  t.agac.guncelle({ ...ortak, kismi: true, durum: durumOf({ inen: l.rows }) }); assert.equal(t.agac.hepsiInmis(), false, 'kısmi listede hepsi inmiş denmez');
  t.agac.guncelle({ ...ortak, durum: null }); assert.equal(t.agac.tumu(), true, 'kayıt silinince tümü seçilir');
});

test('İnmemişler: seçime dokunulduysa ya da yarım plan varsa hazır seçilmez; kimliksiz ek alınmaz ve ayrıca sayılır', async () => {
  const t = kur(), l = liste(), ortak = { satirlar: l.rows, klasorler: klasorler(l), son20: [l.rapor] };
  t.agac.guncelle({ ...ortak, onSecim: false, durum: durumOf({ inen: [l.dilekce] }) }); assert.equal(t.agac.tumu(), true);
  await t.dugme('secim-son20').click();
  t.agac.guncelle({ ...ortak, onSecim: true, durum: durumOf({ inen: [l.dilekce], alinamaz: [l.ek], belirsiz: 1 }) }); assert.equal(t.agac.secim().mod, 'dahil');
  await t.dugme('secim-inmemis').click();
  assert.equal(t.dugme('secim-sayi').textContent, 'Seçili: 1 evrak + 0 ek / toplam 3. 1 evrak daha önce indirildiği için atlanıyor. 1 ek için UYAP kimlik vermiyor; indirilemez. 1 satır ayırt edilemediği için inmemiş sayılıyor.');
  assert.equal(t.agac.hepsiInmis(), false);
});

test('İnmemişler: ekler kapalıyken indirilmemiş gizli ek "tümü inmiş" sözüne girmez; tamlığı bilinmeyen listede hepsi denmez', () => {
  const t = kur(), l = liste(), ortak = { satirlar: l.rows, klasorler: klasorler(l), onSecim: true, durum: durumOf({ inen: [l.rapor, l.dilekce] }) };
  t.agac.guncelle({ ...ortak, ekler: false });
  assert.match(t.bul(1, 'Dosya').textContent, /evraklar inmiş, 1 ek inmemiş/); assert.match(t.bul(2, 'Dilekçe').textContent, /tümü inmiş/);
  assert.equal(t.agac.ozet().gizliEk, 1); assert.equal(t.agac.ozet().kalan, 0);
  t.agac.guncelle({ ...ortak, supheli: true, durum: durumOf({ inen: l.rows }) });
  assert.equal(t.agac.hepsiInmis(), false); assert.match(t.bul(1, 'Dosya').textContent, /görünenlerin tümü inmiş/);
});

test('liste yenilenince elle seçilen satır kalkmışsa uyarı durur; ilgisiz işaret silmez, hazır seçim siler', () => {
  const t = kur(), l = liste(), yeni = { ...l, rows: [l.rapor, l.ek] };
  const agac = (x, rows) => t.agac.guncelle({ satirlar: rows, klasorler: () => klasorler(x)().map(d => ({ ...d, categories: d.categories.map(c => ({ ...c, items: c.items.filter(i => rows.includes(i)) })) })) });
  agac(l, l.rows); t.dugme('secim-temizle').events.click[0](); t.tikla(t.bul(2, 'Dilekçe'));
  agac(yeni, yeni.rows); t.tikla(t.bul(2, 'Bilirkişi'));
  assert.equal(t.agac.uyari(), true); assert.equal(t.agac.degisti(), true); assert.equal(t.agac.uyari(), false);
  agac(l, l.rows); t.dugme('secim-temizle').events.click[0](); t.tikla(t.bul(2, 'Dilekçe')); agac(yeni, yeni.rows.slice());
  t.dugme('secim-tumu').events.click[0](); assert.equal(t.agac.uyari(), false);
});
