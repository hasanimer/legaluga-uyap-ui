'use strict';
/* global module */
// Toplu indir sekmesinin seçim ağacı: dosya klasörü → UYAP tür klasörü → evrak → evrakın ekleri. UYAP'a istek yapmaz;
// satırları ve klasörleri dosya ekranı verir, seçim yalnız bu ekranda tutulur, hiçbir yere yazılmaz.
// Seçim modeli { mod: 'haric' | 'dahil', keys }: 'haric' kümedekiler dışında her şeyi seçer. Varsayılan 'haric' ve boş küme
// "tüm evraklar"dır; tam liste sonradan gelince yeni satırlar da seçili sayılır. 'dahil' yalnız kümedekileri seçer.
// Anahtar dosya ekranının paket anahtarıdır (evrak anahtarı + satır sonu + dosya grubu; aynı bilgili evrak grubundaki satırda
// ve onun eklerinde ayrıca satır sonu + gruptaki sıra).
(() => {
  'use strict';
  if (globalThis.UHDIndirmeAgaci) return;
  const anahtar = x => x.k + '\n' + x.dosya + (x.grupSira ? '\n' + x.grupSira : '');
  const ekMi = x => !!(x?.ana || x?.yetimEk);

  const satirSecili = (s, x) => !(ekMi(x) && !s.ekler) && (s.mod === 'haric' ? !s.keys.has(anahtar(x)) : s.keys.has(anahtar(x)));
  function metin(s, n) {
    if (n.metin === undefined) n.metin = s.norm([n.row.tur, n.row.ana ? `ek ${n.row.ana.tur || ''}` : '', n.row.onay, n.row.no, n.row.gonderen, n.yol].filter(Boolean).join(' '));
    return n.metin;
  }
  const uyar = (s, n) => !s.sorgu.length || s.sorgu.every(w => metin(s, n).includes(w));
  // Düğümün seçimde sayılan satırları: klasörde aramaya uyanlar (arama yoksa hepsi), evrakta kendisi ve ekleri.
  const satirlari = (s, n) => n.tur === 'klasor' ? n.yapraklar.filter(y => !s.sorgu.length || n.gorunur.has(y)).map(y => y.row)
    : [n.row, ...n.cocuklar.map(c => c.row)];
  function durum(s, n) {
    const rows = satirlari(s, n);
    let on = 0;
    for (const x of rows) if (satirSecili(s, x)) on++;
    return rows.length && on === rows.length ? 'true' : on ? 'mixed' : 'false';
  }
  function isaretle(s, rows, on) {
    for (const x of rows) { if ((s.mod === 'haric') === on) s.keys.delete(anahtar(x)); else s.keys.add(anahtar(x)); }
  }
  const gorunurMu = (s, n) => !s.sorgu.length || (n.tur === 'klasor' ? n.gorunur.size > 0 : n.klasor.gorunur.has(n));
  // Aramada klasörler ve ekli evraklar açık görünür; kullanıcının açıp kapattığı durum arama bitince geri gelir.
  const acikMi = (s, n) => s.sorgu.length ? true : s.acik.has(n.key);

  function dugum(s, tur, key, level, ek = {}) {
    const n = { tur, key, level, id: `${s.kimlik}-a${++s.sayac}`, cocuklar: [], yapraklar: [], gorunur: new Set(), ...ek };
    s.idler.set(n.id, n);
    return n;
  }
  // Tür klasörünün evrak düğümleri; ek, ana evrakının düğümü altına girer (ana evrakı yoksa klasörde kendi satırındadır).
  function kategoriKur(s, kok, kat, yol) {
    const klasor = dugum(s, 'klasor', kat.key, 2, { title: kat.title, parent: kok }), evraklar = new Map();
    for (const x of kat.items) {
      // Ekler gizliyken de ana evraklarına bağlanır: evrak işaretlenince ekleri onu izler, "Ekleri de indir" sonradan açılsa da.
      if (x.ana) { const a = anahtar(x.ana); if (!s.ekleri.has(a)) s.ekleri.set(a, []); s.ekleri.get(a).push(x); }
      s.yaprakKeys.add(anahtar(x));
      if (ekMi(x) && !s.ekler) continue;
      const ust = x.ana ? evraklar.get(anahtar(x.ana)) : null;
      const n = dugum(s, x.ana ? 'ek' : 'evrak', anahtar(x), ust ? 4 : 3, { row: x, parent: ust || klasor, klasor, yol });
      (ust || klasor).cocuklar.push(n);
      if (!ust && !x.ana) evraklar.set(n.key, n);
      klasor.yapraklar.push(n); kok.yapraklar.push(n); s.yapraklar.push(n);
    }
    return klasor;
  }
  function kur(s, klasorler) {
    s.kokler = []; s.yapraklar = []; s.idler.clear(); s.ekleri = new Map(); s.yaprakKeys = new Set();
    for (const dosya of klasorler) {
      const kok = dugum(s, 'klasor', dosya.key, 1, { title: dosya.title });
      for (const kat of dosya.categories) {
        const klasor = kategoriKur(s, kok, kat, `${dosya.title} ${kat.title}`);
        if (klasor.yapraklar.length) kok.cocuklar.push(klasor);
      }
      if (!kok.yapraklar.length) continue;
      s.kokler.push(kok);
      if (!s.gorulen.has(kok.key)) { s.gorulen.add(kok.key); s.acik.add(kok.key); }
    }
    for (const n of s.kokler) suz(s, n);
  }
  // Aramaya uyan yapraklar; evrak uyarsa ekleri de, ek uyarsa ana evrakı da görünür.
  function suz(s, n) {
    n.gorunur.clear();
    if (n.tur !== 'klasor') return;
    for (const y of n.yapraklar) {
      const ust = y.tur === 'ek' && y.parent.tur === 'evrak' ? y.parent : null;
      if (uyar(s, y) || (ust && uyar(s, ust)) || y.cocuklar.some(c => uyar(s, c))) n.gorunur.add(y);
      if (ust && n.gorunur.has(y)) n.gorunur.add(ust);
    }
    for (const c of n.cocuklar) suz(s, c);
  }
  function etiket(s, n) {
    if (n.tur === 'klasor') {
      const ek = n.yapraklar.filter(y => y.row.ana).length;
      return [n.title, `${s.fmtNum(n.yapraklar.length - ek)} evrak${ek ? ` · ${s.fmtNum(ek)} ek` : ''}`];
    }
    const x = n.row;
    return [`${ekMi(x) ? 'Ek: ' : ''}${x.tur || 'Evrak'}`, [x.onay, x.no ? `No ${x.no}` : '', x.gonderen, n.cocuklar.length ? `${s.fmtNum(n.cocuklar.length)} ek` : ''].filter(Boolean).join(' · ')];
  }
  function dugumCiz(s, n) {
    const el = s.el, cocuklar = n.cocuklar.filter(c => gorunurMu(s, c)), acilir = cocuklar.length > 0, on = acilir && acikMi(s, n);
    const [ad, alt] = etiket(s, n);
    const kutu = el('input', { type: 'checkbox', class: 'ti-kutu', tabindex: '-1', 'aria-hidden': 'true' });
    const satir = el('div', { class: 'ti-dugum' + (n.tur === 'klasor' ? ' ti-klasor' : ''), role: 'treeitem', id: n.id, 'data-zip-dugum': n.key,
      'aria-level': String(n.level), 'aria-expanded': acilir ? String(on) : null, style: `padding-left:${(n.level - 1) * 16}px` },
    el('span', { class: 'ti-ok', 'aria-hidden': 'true' }, acilir ? (on ? '▾' : '▸') : ''), kutu,
    el('span', { class: 'ti-dugum-ad' }, ad, alt ? el('small', null, alt) : null));
    s.dom.set(n.id, { satir, kutu });
    s.sira.push(n);
    return el('div', { role: 'none' }, satir, on ? el('div', { role: 'group' }, ...cocuklar.map(c => dugumCiz(s, c))) : null);
  }
  function ciz(s) {
    const scroll = s.agac.scrollTop;
    s.dom.clear(); s.sira = [];
    s.agac.replaceChildren(...s.kokler.filter(n => gorunurMu(s, n)).map(n => dugumCiz(s, n)));
    s.agac.scrollTop = scroll;
    if (s.odak && !s.sira.some(n => n.id === s.odak)) s.odak = null;
    cizimSync(s);
  }
  function sayiYaz(s) {
    let evrak = 0, ek = 0, seciliEvrak = 0, seciliEk = 0;
    for (const y of s.yapraklar) {
      const on = satirSecili(s, y.row);
      if (y.row.ana) { ek++; if (on) seciliEk++; } else { evrak++; if (on) seciliEvrak++; }
    }
    const arti = s.kismi ? '+' : '', secArti = s.mod === 'haric' ? arti : '';
    s.sayi.textContent = !s.kaynak ? 'İndirilecek sayı evrak listesi alınınca gösterilir.'
      : `Seçili: ${s.fmtNum(seciliEvrak)}${secArti} evrak + ${s.fmtNum(seciliEk)}${secArti} ek / toplam ${s.fmtNum(evrak + ek)}${arti}.${s.not ? ' ' + s.not : ''}`;
  }
  function cizimSync(s) {
    for (const n of s.sira) {
      const d = s.dom.get(n.id), on = durum(s, n);
      d.satir.setAttribute('aria-checked', on);
      d.satir.setAttribute('aria-disabled', String(s.kilitli));
      d.satir.classList.toggle('odak', n.id === s.odak);
      d.kutu.checked = on === 'true'; d.kutu.indeterminate = on === 'mixed'; d.kutu.disabled = s.kilitli;
    }
    if (s.odak) s.agac.setAttribute('aria-activedescendant', s.odak); else s.agac.removeAttribute('aria-activedescendant');
    s.bos.hidden = !!s.yapraklar.length;
    s.bos.textContent = s.kaynak ? 'İndirilecek evrak yok.' : 'Evrak listesi alınınca klasörler burada gösterilir.';
    sayiYaz(s);
    for (const b of s.dugmeler) b.disabled = s.kilitli || !s.kaynak;
    // Yeni seçimi yalnız ağaçta bulunan evrakları sayar: listede bulunamayan yeni evrak indirilemez, sayıda vaat edilmez.
    const yeniVar = yeniSecilebilir(s);
    s.yeniDugme.hidden = !yeniVar.length;
    s.yeniDugme.textContent = `Yeni (${s.fmtNum(yeniVar.filter(x => !x.ana).length)})`;
  }
  const yeniSecilebilir = s => s.yeni ? s.yeni.filter(x => s.yaprakKeys?.has(anahtar(x))) : [];
  function degisti(s) { cizimSync(s); if (typeof s.onChange === 'function') s.onChange(); }
  function sec(s, n) {
    if (s.kilitli || !n) return;
    const rows = satirlari(s, n);
    isaretle(s, s.ekler ? rows : rows.flatMap(x => [x, ...(s.ekleri.get(anahtar(x)) || [])]), durum(s, n) !== 'true');
    degisti(s);
  }
  function hazirSecim(s, mod, rows) {
    if (s.kilitli) return;
    s.mod = mod; s.keys.clear();
    for (const x of rows) s.keys.add(anahtar(x));
    degisti(s);
  }
  function acKapa(s, n, on) {
    // Aramada bütün klasörler açık görünür; kullanıcının açık/kapalı tercihi arama sırasında değiştirilmez.
    if (!n?.cocuklar.length || s.sorgu.length) return;
    if (on) s.acik.add(n.key); else s.acik.delete(n.key);
    ciz(s);
  }
  function git(s, j) { s.odak = s.sira[Math.max(0, Math.min(s.sira.length - 1, j))].id; cizimSync(s); }
  // Ağaç tuşları (WAI-ARIA ağaç kalıbı): oklar gezinir, sağ/sol açar-kapatır ya da çocuğa/üste gider, Boşluk işaretler, Enter açar.
  // İşlenmeyen tuşta false döner; olayın varsayılan davranışı korunur.
  const TUSLAR = {
    ArrowDown: (s, i) => git(s, i < 0 ? 0 : i + 1),
    ArrowUp: (s, i) => git(s, i < 0 ? 0 : i - 1),
    Home: s => git(s, 0),
    End: s => git(s, s.sira.length - 1),
    ArrowRight: (s, i, n) => {
      if (!n) return false;
      if (n.cocuklar.some(c => gorunurMu(s, c)) && !acikMi(s, n)) acKapa(s, n, true);
      else if (acikMi(s, n) && n.cocuklar.length) git(s, i + 1);
      else return false;
    },
    ArrowLeft: (s, _i, n) => {
      if (!n) return false;
      if (n.cocuklar.some(c => gorunurMu(s, c)) && acikMi(s, n) && !s.sorgu.length) acKapa(s, n, false);
      else if (n.parent) { s.odak = n.parent.id; cizimSync(s); } else return false;
    },
    ' ': (s, _i, n) => n ? sec(s, n) : false,
    Enter: (s, _i, n) => n ? acKapa(s, n, !acikMi(s, n)) : false
  };
  function tusla(s, event) {
    const islem = Object.hasOwn(TUSLAR, event.key) ? TUSLAR[event.key] : null;
    if (!s.sira.length || !islem) return;
    const i = s.sira.findIndex(n => n.id === s.odak);
    if (islem(s, i, s.sira[i] || null) === false) return;
    event.preventDefault?.();
    s.dom.get(s.odak)?.satir.scrollIntoView?.({ block: 'nearest' });
  }
  function tikla(s, event) {
    let n = null;
    for (let d = event.target; d && d !== s.agac && !n; d = d.parent || d.parentNode) if (d.getAttribute?.('role') === 'treeitem') n = s.idler.get(d.getAttribute('id'));
    if (!n) return;
    s.odak = n.id;
    if (event.target?.classList?.contains('ti-ok')) acKapa(s, n, !acikMi(s, n));
    else { sec(s, n); cizimSync(s); }
    s.agac.focus?.({ preventScroll: true });
  }
  function guncelle(s, o = {}) {
    const ekler = o.ekler !== false, ekDegisti = ekler !== s.ekler;
    s.ekler = ekler;
    s.son20 = Array.isArray(o.son20) ? o.son20 : []; s.yeni = Array.isArray(o.yeni) ? o.yeni : null;
    s.kismi = !!o.kismi; s.not = typeof o.not === 'string' ? o.not : '';
    if (o.satirlar === s.kaynak && !ekDegisti) return cizimSync(s);
    s.kaynak = o.satirlar || null;
    kur(s, s.kaynak && typeof o.klasorler === 'function' ? o.klasorler() : []);
    ciz(s);
  }

  function create(/** @type {{ el?: (tag: string, attrs?: any, ...children: any[]) => any, kimlik?: string,
    fmtNum?: (n: number) => string, norm?: (v: string) => string, onChange?: () => void }} */
    { el, kimlik = 'agac', fmtNum = n => String(n), norm = v => String(v || '').toLocaleLowerCase('tr-TR'), onChange } = {}) {
    if (typeof el !== 'function') throw new TypeError('Seçim ağacı için öğe üreticisi gerekli.');
    const s = { el, kimlik, fmtNum, norm, onChange, mod: 'haric', kilitli: false, ekler: true, kaynak: null, kokler: [], yapraklar: [],
      son20: [], yeni: null, kismi: false, not: '', sorgu: [], odak: null, sira: [], sayac: 0, ekleri: new Map(), yaprakKeys: new Set(),
      keys: new Set(), acik: new Set(), gorulen: new Set(), dom: new Map(), idler: new Map() };
    const ara = el('input', { type: 'search', class: 'ti-agac-ara', 'data-zip': 'agac-ara', placeholder: 'Ağaçta ara (seçimi değiştirmez)',
      'aria-label': 'İndirme ağacında ara', autocomplete: 'off', spellcheck: 'false' });
    const dugme = (zip, text, title) => el('button', { type: 'button', class: 'chip', 'data-zip': zip, title }, text);
    const tumunu = dugme('secim-tumu', 'Tümünü seç'), temizle = dugme('secim-temizle', 'Seçimi temizle');
    const son20 = dugme('secim-son20', 'Son 20', 'En yeni 20 evrakı ve eklerini seçer.');
    s.yeniDugme = dugme('secim-yeni', 'Yeni', 'Yalnız yeni evrakları ve eklerini seçer.');
    s.dugmeler = [tumunu, temizle, son20, s.yeniDugme];
    s.agac = el('div', { class: 'ti-agac', role: 'tree', 'aria-label': 'İndirilecek evraklar', 'aria-multiselectable': 'true', tabindex: '0', 'data-zip': 'agac' });
    s.bos = el('p', { class: 'dp-muted', 'data-zip': 'agac-bos' });
    s.sayi = el('p', { class: 'dp-muted', 'data-zip': 'secim-sayi', role: 'status', 'aria-live': 'polite' });
    const root = el('div', { class: 'ti-agac-kap' }, el('div', { class: 'ti-agac-arac' }, ...s.dugmeler, ara), s.bos, s.agac, s.sayi);
    tumunu.addEventListener('click', () => hazirSecim(s, 'haric', []));
    temizle.addEventListener('click', () => hazirSecim(s, 'dahil', []));
    son20.addEventListener('click', () => hazirSecim(s, 'dahil', s.son20));
    s.yeniDugme.addEventListener('click', () => hazirSecim(s, 'dahil', yeniSecilebilir(s)));
    ara.addEventListener('input', () => {
      s.sorgu = s.norm(ara.value).split(/\s+/).filter(Boolean);
      for (const n of s.kokler) suz(s, n);
      ciz(s);
    });
    s.agac.addEventListener('click', event => tikla(s, event));
    s.agac.addEventListener('keydown', event => tusla(s, event));
    s.agac.addEventListener('focus', () => { if (!s.odak && s.sira.length) git(s, 0); });
    cizimSync(s);
    return {
      root,
      // satirlar: dosya ekranının tam listesi (kimliği değişince ağaç yeniden kurulur); klasorler: () => [{ key, title, categories }].
      guncelle: o => guncelle(s, o),
      secili: x => satirSecili(s, x),
      secim: () => ({ mod: s.mod, keys: [...s.keys] }),
      tumu: () => s.mod === 'haric' && s.keys.size === 0,
      kilitle(on) { if (s.kilitli !== !!on) { s.kilitli = !!on; cizimSync(s); } }
    };
  }
  const api = { create, anahtar };
  globalThis.UHDIndirmeAgaci = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
