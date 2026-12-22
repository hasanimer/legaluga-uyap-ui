'use strict';
/* global module */
// Toplu indir sekmesinin seçim ağacı: dosya klasörü → UYAP tür klasörü → evrak → evrakın ekleri. UYAP'a istek yapmaz;
// satırları ve klasörleri dosya ekranı verir, seçim yalnız bu ekranda tutulur, hiçbir yere yazılmaz.
// Seçim modeli { mod: 'haric' | 'dahil', keys }: 'haric' kümedekiler dışında her şeyi seçer. Varsayılan 'haric' ve boş küme
// "tüm evraklar"dır; tam liste sonradan gelince yeni satırlar da seçili sayılır. 'dahil' yalnız kümedekileri seçer.
// İnmemişler ('haric' + inmemis): daha önce indirildiği bilinenler ile UYAP'ın kimlik vermediği ekler dışında her şey. Dondurulmuş liste
// değildir: liste ya da indirme kaydı değişince yeniden hesaplanır; elle işaretlenenler ayrıca tutulur (elle: anahtar → seçili mi).
// Anahtar dosya ekranının paket anahtarıdır (evrak anahtarı + satır sonu + dosya grubu; aynı bilgili evrak grubundaki satırda
// ve onun eklerinde ayrıca satır sonu + gruptaki sıra).
(() => {
  'use strict';
  if (globalThis.UHDIndirmeAgaci) return;
  const anahtar = x => x.k + '\n' + x.dosya + (x.grupSira ? '\n' + x.grupSira : '');
  const ekMi = x => !!(x?.ana || x?.yetimEk);

  // Satır bu seçimde mi? kayit: { inen, alinamaz } (UHDBulkDownload.inenDurumu); yalnız İnmemişler kullanır.
  const inmemisMi = (kayit, x) => !(kayit?.inen.has(x) || kayit?.alinamaz.has(x));
  function secimde({ mod, keys, inmemis, elle }, kayit, x) {
    const a = anahtar(x);
    return inmemis ? elle.get(a) ?? inmemisMi(kayit, x) : keys.has(a) !== (mod === 'haric');
  }
  const satirSecili = (s, x) => !(ekMi(x) && !s.ekler) && secimde(s, s.durum, x);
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
    s.dokunuldu = true;
    for (const x of rows) if (s.inmemis) { if (inmemisMi(s.durum, x) === on) s.elle.delete(anahtar(x)); else s.elle.set(anahtar(x), on); }
    else { if ((s.mod === 'haric') === on) s.keys.delete(anahtar(x)); else s.keys.add(anahtar(x)); }
  }
  const gorunurMu = (s, n) => !s.sorgu.length || (n.tur === 'klasor' ? n.gorunur.size > 0 : n.klasor.gorunur.has(n));
  // Aramada klasörler ve ekli evraklar açık görünür; kullanıcının açıp kapattığı durum arama bitince geri gelir.
  const acikMi = (s, n) => s.sorgu.length ? true : s.acik.has(n.key);

  function dugum(s, tur, key, level, ek = {}) {
    const n = { tur, key, level, id: `${s.kimlik}-a${++s.sayac}`, cocuklar: [], yapraklar: [], gizli: [], gorunur: new Set(), ...ek };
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
      if (ekMi(x) && !s.ekler) { klasor.gizli.push(x); kok.gizli.push(x); s.gizli.push(x); continue; }
      const ust = x.ana ? evraklar.get(anahtar(x.ana)) : null;
      const n = dugum(s, x.ana ? 'ek' : 'evrak', anahtar(x), ust ? 4 : 3, { row: x, parent: ust || klasor, klasor, yol });
      (ust || klasor).cocuklar.push(n);
      if (!ust && !x.ana) evraklar.set(n.key, n);
      klasor.yapraklar.push(n); kok.yapraklar.push(n); s.yapraklar.push(n);
    }
    return klasor;
  }
  function kur(s, klasorler) {
    s.kokler = []; s.yapraklar = []; s.gizli = []; s.idler.clear(); s.ekleri = new Map(); s.yaprakKeys = new Set();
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
  // Ekler kapalıyken ağaçta görünmeyen, indirildiği de bilinmeyen ekler: "hepsi inmiş" sözü onları kapsamaz.
  const gizliEk = (s, gizli) => s.durum ? gizli.filter(x => !s.durum.inen.has(x)).length : 0;
  function inmisMetni(s, n, kalan) {
    if (kalan < 0) return '';
    if (kalan) return ` · ${s.fmtNum(kalan)} inmemiş`;
    const gizli = gizliEk(s, n.gizli);
    return gizli ? ` · evraklar inmiş, ${s.fmtNum(gizli)} ek inmemiş` : s.kismi || s.supheli ? ' · görünenlerin tümü inmiş' : ' · tümü inmiş';
  }
  function etiket(s, n) {
    if (n.tur === 'klasor') {
      const ek = n.yapraklar.filter(y => y.row.ana).length;
      const kalan = s.durum ? n.yapraklar.filter(y => !s.durum.inen.has(y.row)).length : -1;
      return [n.title, `${s.fmtNum(n.yapraklar.length - ek)} evrak${ek ? ` · ${s.fmtNum(ek)} ek` : ''}${inmisMetni(s, n, kalan)}`];
    }
    const x = n.row, kayit = s.durum?.inen.has(x) ? 'daha önce indirildi' : s.durum?.onceAtlanan.has(x) ? 'önceki indirmede alınamadı' : '';
    return [`${ekMi(x) ? 'Ek: ' : ''}${x.tur || 'Evrak'}`, [x.onay, x.no ? `No ${x.no}` : '', x.gonderen, n.cocuklar.length ? `${s.fmtNum(n.cocuklar.length)} ek` : '', kayit].filter(Boolean).join(' · ')];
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
    // Canlı bölge yalnız metin değişince yazılır; ekran okuyucu her çizimde yinelemez.
    const yazi = !s.kaynak ? 'İndirilecek sayı evrak listesi alınınca gösterilir.'
      : `Seçili: ${s.fmtNum(seciliEvrak)}${secArti} evrak + ${s.fmtNum(seciliEk)}${secArti} ek / toplam ${s.fmtNum(evrak + ek)}${arti}.${inmemisNotu(s)}${s.not ? ' ' + s.not : ''}`;
    if (s.sayi.textContent !== yazi) s.sayi.textContent = yazi;
  }
  // İnmemişler seçiliyken neyin neden dışarıda kaldığı. "Diskte var" denmez: ZIP sonradan silinmiş olabilir.
  function inmemisNotu(s) {
    if (!s.inmemis || !s.durum) return '';
    const say = kosul => { const y = s.yapraklar.filter(n => kosul(n.row)), ek = y.filter(n => n.row.ana).length;
      return y.length ? [y.length - ek && `${s.fmtNum(y.length - ek)} evrak`, ek && `${s.fmtNum(ek)} ek`].filter(Boolean).join(' ve ') : ''; };
    const atlanan = say(x => s.durum.inen.has(x) && !satirSecili(s, x)), kimliksiz = say(x => s.durum.alinamaz.has(x) && !s.durum.inen.has(x) && !satirSecili(s, x));
    return (atlanan && ` ${atlanan} daha önce indirildiği için atlanıyor.`) + (kimliksiz && ` ${kimliksiz} için UYAP kimlik vermiyor; indirilemez.`) +
      (s.durum.belirsiz ? ` ${s.fmtNum(s.durum.belirsiz)} satır ayırt edilemediği için inmemiş sayılıyor.` : '');
  }
  // Hiç inmemiş belge kalmadığı ancak liste tamsa ve her satır ayırt edilebiliyorsa söylenir.
  // Ekler kapalıysa söz yalnız evraklar içindir; indirilmemiş gizli ekleri çağıran ayrıca yazar (ozet).
  const hepsiInmis = s => !!(s.inmemis && s.durum && !s.kismi && !s.supheli && !s.durum.belirsiz && s.yapraklar.length && s.yapraklar.every(y => s.durum.inen.has(y.row)));
  // Gizlenecek düğme odaktaysa odak "Tümünü seç"e geçer.
  function gizle(s, dugme, on) {
    const odakta = on && !dugme.hidden && dugme.getRootNode?.()?.activeElement === dugme;
    dugme.hidden = on;
    if (odakta) s.dugmeler[0].focus?.();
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
    gizle(s, s.yeniDugme, !yeniVar.length);
    s.yeniDugme.textContent = `Yeni (${s.fmtNum(yeniVar.filter(x => !x.ana).length)})`;
    gizle(s, s.inmemisDugme, !s.durum || !s.kaynak);
    s.inmemisDugme.textContent = `İnmemişler (${s.fmtNum(s.durum ? s.yapraklar.filter(y => inmemisMi(s.durum, y.row)).length : 0)}${s.kismi ? '+' : ''})`;
    s.inmemisDugme.setAttribute('aria-pressed', String(s.inmemis && !s.elle.size));
  }
  const yeniSecilebilir = s => s.yeni ? s.yeni.filter(x => s.yaprakKeys?.has(anahtar(x))) : [];
  function degisti(s) { cizimSync(s); if (typeof s.onChange === 'function') s.onChange(); }
  function sec(s, n) {
    if (s.kilitli || !n) return;
    const rows = satirlari(s, n);
    isaretle(s, s.ekler ? rows : rows.flatMap(x => [x, ...(s.ekleri.get(anahtar(x)) || [])]), durum(s, n) !== 'true');
    degisti(s);
  }
  function hazirSecim(s, mod, rows, inmemis = false) {
    if (s.kilitli) return;
    s.mod = mod; s.keys.clear(); s.elle.clear(); s.inmemis = inmemis; s.dokunuldu = true; s.degisen = false;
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
  // Elle seçilen satır yeni listede aynı belge olmayabilir: aynı bilgili gruba evrak eklenmiş, ek listesi değişmiş (iz farklı) ya da satır
  // listeden kalkmıştır. Karşılığı bulunamayan seçim sessizce düşmez.
  function secimDegisti(s, yeniler) {
    const secilen = new Set([...s.keys, ...s.elle.keys()]);
    if (!secilen.size || !s.kaynak || !yeniler) return false;
    const yeni = new Map(yeniler.map(x => [anahtar(x), x])), iz = x => s.iz?.(x) || '';
    return s.kaynak.some(x => { if (!secilen.has(anahtar(x))) return false;
      const y = yeni.get(anahtar(x)); return !y || iz(x) !== iz(y); });
  }
  // Kayıt varsa ve kullanıcı seçime dokunmadıysa ekran İnmemişler seçili açılır; kayıt silinince seçim "tümü"ne döner.
  function onSecim(s, on) {
    // Kayıt bu listeye uymuyorsa seçim "tümü"ne döner; elle kaldırılan işaretler korunur.
    if (!s.durum) { if (s.inmemis) { s.inmemis = false; for (const [a, secili] of s.elle) if (!secili) s.keys.add(a); s.elle.clear(); } } else if (on && !s.dokunuldu) s.inmemis = true;
  }
  function guncelle(s, o = {}) {
    const ekler = o.ekler !== false, ekDegisti = ekler !== s.ekler;
    s.ekler = ekler;
    s.son20 = Array.isArray(o.son20) ? o.son20 : []; s.yeni = Array.isArray(o.yeni) ? o.yeni : null;
    s.kismi = !!o.kismi; s.supheli = !!o.supheli;
    const durumDegisti = (o.durum || null) !== s.durum, listeAyni = o.satirlar === s.kaynak;
    s.durum = o.durum || null; onSecim(s, !!o.onSecim);
    s.not = typeof o.not === 'function' ? o.not() : typeof o.not === 'string' ? o.not : '';   // hazır seçim uygulandıktan sonra hesaplanır
    if (listeAyni && !ekDegisti) return durumDegisti ? ciz(s) : cizimSync(s);
    if (!listeAyni && secimDegisti(s, o.satirlar)) s.degisen = true;
    s.kaynak = o.satirlar || null;
    kur(s, s.kaynak && typeof o.klasorler === 'function' ? o.klasorler() : []);
    ciz(s);
  }

  function create(/** @type {{ el?: (tag: string, attrs?: any, ...children: any[]) => any, kimlik?: string,
    fmtNum?: (n: number) => string, norm?: (v: string) => string, onChange?: () => void, iz?: (x: any) => string | null }} */
    { el, kimlik = 'agac', fmtNum = n => String(n), norm = v => String(v || '').toLocaleLowerCase('tr-TR'), onChange, iz } = {}) {
    if (typeof el !== 'function') throw new TypeError('Seçim ağacı için öğe üreticisi gerekli.');
    const s = { el, kimlik, fmtNum, norm, onChange, iz, mod: 'haric', inmemis: false, elle: new Map(), durum: null, dokunuldu: false, degisen: false, kilitli: false, ekler: true, kaynak: null, kokler: [], yapraklar: [], gizli: [],
      son20: [], yeni: null, kismi: false, supheli: false, not: '', sorgu: [], odak: null, sira: [], sayac: 0, ekleri: new Map(), yaprakKeys: new Set(),
      keys: new Set(), acik: new Set(), gorulen: new Set(), dom: new Map(), idler: new Map() };
    const ara = el('input', { type: 'search', class: 'ti-agac-ara', 'data-zip': 'agac-ara', placeholder: 'Ağaçta ara (seçimi değiştirmez)',
      'aria-label': 'İndirme ağacında ara', autocomplete: 'off', spellcheck: 'false' });
    const dugme = (zip, text, title) => el('button', { type: 'button', class: 'chip', 'data-zip': zip, title }, text);
    const tumunu = dugme('secim-tumu', 'Tümünü seç'), temizle = dugme('secim-temizle', 'Seçimi temizle');
    const son20 = dugme('secim-son20', 'Son 20', 'En yeni 20 evrakı ve eklerini seçer.');
    s.inmemisDugme = dugme('secim-inmemis', 'İnmemişler', 'Bu eklentiyle ZIP olarak indirildiği bilinmeyen evrakları ve eklerini seçer.');
    s.yeniDugme = dugme('secim-yeni', 'Yeni', 'Yalnız yeni evrakları ve eklerini seçer.');
    s.dugmeler = [tumunu, temizle, son20, s.inmemisDugme, s.yeniDugme];
    s.agac = el('div', { class: 'ti-agac', role: 'tree', 'aria-label': 'İndirilecek evraklar', 'aria-multiselectable': 'true', tabindex: '0', 'data-zip': 'agac' });
    s.bos = el('p', { class: 'dp-muted', 'data-zip': 'agac-bos' });
    s.sayi = el('p', { class: 'dp-muted', 'data-zip': 'secim-sayi', role: 'status', 'aria-live': 'polite' });
    const root = el('div', { class: 'ti-agac-kap' }, el('div', { class: 'ti-agac-arac' }, ...s.dugmeler, ara), s.bos, s.agac, s.sayi);
    tumunu.addEventListener('click', () => hazirSecim(s, 'haric', []));
    temizle.addEventListener('click', () => hazirSecim(s, 'dahil', []));
    son20.addEventListener('click', () => hazirSecim(s, 'dahil', s.son20));
    s.inmemisDugme.addEventListener('click', () => hazirSecim(s, 'haric', [], true));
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
      // kismi: listenin kalanı henüz alınmadı; supheli: liste tek yanıtla geldi ama UYAP tamlığını bildirmedi.
      // durum: indirilenler kaydı (yoksa null); onSecim: İnmemişler hazır seçilebilir (yarım plan yok).
      guncelle: o => guncelle(s, o),
      secili: x => satirSecili(s, x),
      secim: () => ({ mod: s.mod, keys: [...s.keys], ...(s.inmemis ? { inmemis: true, elle: [...s.elle] } : {}) }),
      tumu: () => s.mod === 'haric' && !s.inmemis && s.keys.size === 0,
      hepsiInmis: () => hepsiInmis(s),
      // Boş seçimin nedeni için: işareti kaldırılmış inmemiş satır, ekler kapalı olduğu için görünmeyen inmemiş ek, tamlığı bilinmeyen liste.
      ozet: () => ({ kalan: s.yapraklar.filter(y => inmemisMi(s.durum, y.row)).length, gizliEk: gizliEk(s, s.gizli), supheli: s.kismi || s.supheli }),
      // Liste yenilenince elle seçilen bir satırın karşılığı değiştiyse uyarı kullanıcı başlatana ya da hazır seçim yapana dek durur;
      // degisti bir kez true döner: indirme başlatılmaz, seçim denetlenir.
      uyari: () => s.degisen,
      degisti() { const d = s.degisen; s.degisen = false; return d; },
      odakla() { s.agac.focus?.({ preventScroll: true }); },
      // İndirme bitti: seçim yeniden kayıttan kurulur (yarım plan varken de; elle yapılan seçim "tümü"ne dönmez).
      yenile() { s.dokunuldu = s.degisen = false; s.inmemis = true; s.mod = 'haric'; s.keys.clear(); s.elle.clear(); },
      kilitle(on) { if (s.kilitli !== !!on) { s.kilitli = !!on; cizimSync(s); } }
    };
  }
  const api = { create, anahtar, secimde };
  globalThis.UHDIndirmeAgaci = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
