'use strict';
// PDF evrakının Markdown kopyası. Girdi, PDF.js'in sayfa sayfa verdiği metin öğelerinin (yazı, konum, punto, kalınlık)
// düz JS dökümüdür; çıktı Markdown metni ya da üretilmeme nedeninin kodudur. Saf işlevdir: DOM'a, ağa ve depolamaya
// dokunmaz; belgeyi PDF.js ile okumak işçinin işidir. Görseller aktarılmaz, OCR yapılmaz.
// Kurallar pdf2md betiğinden (MIT, aynı yazar) uyarlanmıştır: satırlar taban çizgisinden kurulur, gövde stili en çok
// karakter taşıyan punto+kalınlıktır, başlık düzeyi puntoya ve kalınlığa göre verilir, sayfalarda yinelenen üst/alt
// bilgi atılır, satırlar paragrafa toplanır, belge metni Markdown sözdizimi sayılmasın diye kaçırılır.
// Güvenli taraf üretmemektir: taranmış (bir sayfası bile metin katmansız), çok sütunlu, tablo yoğun, sağdan sola ya da
// döndürülmüş metinli belge çevrilmez; çıktı PDF.js'in verdiği gövde metnini eksiksiz taşımıyorsa da üretilmez.
(() => {
  if (globalThis.UHD?.pdfMarkdown) return;

  const SINIR = Object.freeze({ sayfa: 300, metin: 2 * 1024 * 1024 });
  const BANT = 0.12;            // sayfanın üst ve alt kuşağı: üst/alt bilgi burada aranır
  const GOVDE_AZ = 5;           // bu kadar karakterden azı metin sayılmaz
  const GORSEL_SAYFA = 100;     // sayfanın yarısını kaplayan görselin yanında bundan az metin: görsel sayfası
  const SIMGE_FONT = ['opensymbol', 'symbol', 'wingdings', 'webdings', 'zapfdingbats', 'dingbats'];
  const MADDE_IMI = '•▪◦■●○‣⁃∙◆◇▸►✓➢❖';
  const BAGLI = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\uFB05': 'st', '\uFB06': 'st' };
  const ATLAMA = /^[[(]?\s*(?:…|\.{3,})\s*[\])]?$/;          // tek başına duran atlama işareti
  const SAYFA_NO = /^(?:sayfa|page|s\.|p\.)?\s*[-–—]?\s*\d+\s*(?:[/|]\s*\d+)?\s*[-–—]?$/i;
  const CUMLE_SONU = /[.:;!?…]['"”’)\]]?$/;
  const HARF = /[\p{L}\p{N}]/u;
  const SAGDAN_SOLA = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

  const sayi = v => typeof v === 'number' && Number.isFinite(v);
  const puntoAnahtari = punto => Math.round(punto * 2) / 2;
  const stilAnahtari = satir => `${satir.punto}${satir.kalin ? 'b' : ''}`;
  const ozelAlan = ch => ch >= '\uE000' && ch <= '\uF8FF';
  const bagliAc = metin => metin.replace(/[\uFB00-\uFB06]/g, ch => BAGLI[ch]);
  const ortanca = liste => {
    const s = [...liste].sort((a, b) => a - b), n = s.length;
    return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
  };
  // En çok ağırlık toplayan anahtar; eşitlikte ilk görülen.
  function enCok(sayac) {
    let secilen = null, en = -1;
    for (const [anahtar, n] of sayac) if (n > en) { secilen = anahtar; en = n; }
    return secilen;
  }
  const arttir = (sayac, anahtar, n = 1) => sayac.set(anahtar, (sayac.get(anahtar) || 0) + n);

  // ---------------------------------------------------------------- PDF.js yardımcıları (işçi kullanır)

  // Kalınlık ve eğiklik yazı tipi adından çıkar; PDF.js'in bayrakları gömülü yazı tiplerinde boş kalır.
  function yaziTipi(font) {
    const ad = [font?.name, font?.loadedName].filter(x => typeof x === 'string').join(' ').slice(0, 400);
    const kucuk = ad.toLowerCase();
    return {
      kalin: font?.bold === true || font?.black === true || /bold|black|heavy|[-_, ]demi/i.test(ad),
      egik: font?.italic === true || /italic|oblique/i.test(ad),
      simge: SIMGE_FONT.some(x => kucuk.includes(x))
    };
  }
  // PDF.js metin öğesi → sayfanın sol üst köşesine göre konum (y aşağı doğru artar). gorunum: viewport.transform.
  function ogeKur(oge, gorunum, stil) {
    const m = oge?.transform, g = gorunum;
    if (typeof oge?.str !== 'string' || !oge.str || !Array.isArray(m) || !Array.isArray(g)) return null;
    const a = g[0] * m[0] + g[2] * m[1], b = g[1] * m[0] + g[3] * m[1];
    const c = g[0] * m[2] + g[2] * m[3], d = g[1] * m[2] + g[3] * m[3];
    const uzun = Math.hypot(a, b) || 1;
    return {
      m: oge.str, x: g[0] * m[4] + g[2] * m[5] + g[4], y: g[1] * m[4] + g[3] * m[5] + g[5], en: Math.abs(oge.width) || 0,
      boy: Math.hypot(c, d), dondu: Math.abs(a / uzun - 1) > 0.05 || Math.abs(b / uzun) > 0.05,
      kalin: stil?.kalin === true, egik: stil?.egik === true, simge: stil?.simge === true
    };
  }
  const carp = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
  // İşleç listesindeki görseller: adet ve sayfaya oranla kapladıkları alan (şeritlere bölünmüş tarama toplanır).
  // Görsel birim kareyi geçerli dönüşümle boyar; alanı dönüşümün determinantıdır.
  function gorselOlc(fnArray, argsArray, OPS, sayfaAlani) {
    const tek = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
    const diger = new Set([OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintImageMaskXObjectGroup,
      OPS.paintInlineImageXObjectGroup, OPS.paintSolidColorImageMask, OPS.shadingFill].filter(x => x !== undefined));
    const yigin = [];
    let ctm = [1, 0, 0, 1, 0, 0], adet = 0, alan = 0;
    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i], args = argsArray[i];
      if (fn === OPS.save) yigin.push(ctm);
      else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) ctm = yigin.pop() || ctm;
      else if (fn === OPS.transform && args?.length >= 6 && [...args].slice(0, 6).every(sayi)) ctm = carp(ctm, args);
      else if (fn === OPS.paintFormXObjectBegin) {
        yigin.push(ctm);
        const mat = args?.[0];
        if (mat?.length >= 6 && [...mat].slice(0, 6).every(sayi)) ctm = carp(ctm, mat);
      } else if (tek.has(fn)) { adet++; alan += Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]); }
      else if (diger.has(fn)) adet++;
    }
    return { adet, oran: sayfaAlani > 0 ? Math.min(1, alan / sayfaAlani) : 0 };
  }

  // ---------------------------------------------------------------- satır kurma

  const parcaKur = o => {
    const boy = Math.max(0.5, o.boy);
    return { x0: o.x, x1: o.x + Math.max(0, o.en), y0: o.y - 0.9 * boy, y1: o.y + 0.25 * boy, taban: o.y, boy,
      m: o.m, bos: !o.m.trim(), kalin: o.kalin === true, egik: o.egik === true, simge: o.simge === true };
  };
  // Üst/alt simge (küçük punto, kaymış taban çizgisi) satırının içinde durur. Satıra dikeyde yalnız kısmen değen ve
  // yatayda metnin üstüne binen parça ayrı satırdır (ör. dipnot işareti ile hemen altındaki alt bilgi).
  function simgeMi(satir, p, buyuk, kucuk, kayma) {
    if (!(kucuk <= 0.8 * buyuk && kayma <= 0.6 * buyuk)) return false;
    const ortak = Math.min(satir.y1, p.y1) - Math.max(satir.y0, p.y0);
    if (ortak <= 0) return false;
    const kismi = ortak < 0.8 * Math.min(satir.y1 - satir.y0, p.y1 - p.y0);
    return !(kismi && satir.parcalar.some(q => Math.min(q.x1, p.x1) - Math.max(q.x0, p.x0) > 2));
  }
  function satirBul(satirlar, p) {
    for (let i = satirlar.length - 1; i >= Math.max(0, satirlar.length - 6); i--) {
      const satir = satirlar[i];
      const buyuk = Math.max(satir.boy, p.boy), kucuk = Math.min(satir.boy, p.boy), kayma = Math.abs(satir.taban - p.taban);
      if (kayma <= 0.3 * kucuk || simgeMi(satir, p, buyuk, kucuk, kayma)) return satir;
    }
    return null;
  }
  // Satırdaki geniş boşlukla ayrılmış metin öbekleri: yan yana blok (sütun, tablo hücresi) aramak içindir.
  function obekler(satir) {
    const cikti = [], esik = Math.max(12, 1.5 * satir.boy);
    for (const p of satir.parcalar.filter(q => !q.bos).sort((a, b) => a.x0 - b.x0)) {
      const son = cikti.at(-1);
      if (son && p.x0 - son.x1 <= esik) { son.x1 = Math.max(son.x1, p.x1); son.n += p.m.trim().length; }
      else cikti.push({ x0: p.x0, x1: p.x1, y0: satir.y0, y1: satir.y1, boy: satir.boy, n: p.m.trim().length });
    }
    return cikti;
  }
  // Taban çizgileri hizalanmayan iki sütun: satırlar yan yana gelmez ama sayfayı bir oluk böler.
  function olukVar(genis) {
    const gerek = Math.max(8, 0.3 * genis.length);
    if (genis.length < 2 * gerek) return false;
    const boy = ortanca(genis.map(p => p.boy));
    const adaylar = [...new Set(genis.map(p => Math.round(p.x0)))].sort((a, b) => a - b).slice(1);
    for (const g of adaylar) {
      const sag = genis.filter(p => p.x0 >= g - 1), sol = genis.filter(p => p.x1 <= g - 6);
      if (sag.length < gerek || sol.length < gerek || genis.length - sol.length - sag.length > 0.05 * genis.length) continue;
      const ortak = Math.min(Math.max(...sol.map(p => p.y1)), Math.max(...sag.map(p => p.y1))) -
        Math.max(Math.min(...sol.map(p => p.y0)), Math.min(...sag.map(p => p.y0)));
      if (ortak > 8 * boy) return true;
    }
    return false;
  }
  // Sayfadaki öğeler görsel satırlara toplanır; döndürülmüş metin ayrılır, yan yana blok ve tablo satırı sayılır.
  function sayfaSatirlari(sayfa) {
    const parcalar = [], dondurulmus = [];
    for (const o of sayfa.ogeler) {
      if (o.dondu) { if (o.m.trim()) dondurulmus.push(o.m.trim()); } else parcalar.push(parcaKur(o));
    }
    parcalar.sort((a, b) => a.taban - b.taban || a.x0 - b.x0);
    const satirlar = [];
    for (const p of parcalar) {
      const ev = satirBul(satirlar, p);
      if (!ev) satirlar.push({ y0: p.y0, y1: p.y1, taban: p.taban, boy: p.boy, parcalar: [p] });
      else {
        ev.parcalar.push(p);
        if (p.boy > ev.boy && !p.bos) Object.assign(ev, { taban: p.taban, boy: p.boy, y0: p.y0, y1: p.y1 });
      }
    }
    satirlar.sort((a, b) => a.taban - b.taban);
    let bolunmus = 0, hucreli = 0;
    const genis = [];
    for (const satir of satirlar) {
      const o = obekler(satir);
      if (o.some((x, i) => i && x.n >= 12 && o[i - 1].n >= 12)) bolunmus++;
      if (o.length >= 3) hucreli++;
      genis.push(...o.filter(x => x.n >= 12));
    }
    const dolu = satirlar.filter(s => s.parcalar.some(p => !p.bos)).length;
    return { satirlar, dondurulmus,
      cokSutun: bolunmus >= Math.max(4, 0.3 * dolu) || olukVar(genis),
      tablo: hucreli >= 5 || (hucreli >= 3 && hucreli >= 0.3 * dolu) };
  }

  // Satırın parçaları soldan sağa birleşir: simge yazı tipindeki satır başı işareti madde imi olur, aralık boşluk olur.
  function parcalariBirlestir(satir, atilan) {
    const parcalar = [];
    let x1 = null, madde = false, x0 = null;
    for (const p of [...satir.parcalar].sort((a, b) => a.x0 - b.x0)) {
      const son = parcalar.at(-1);
      if (p.bos) { if (son && !/\s$/.test(son.m)) parcalar.push({ ...son, m: ' ' }); continue; }
      const m = bagliAc(p.m);
      if (p.simge && !parcalar.length && m.trim().length <= 2) { madde = true; atilan.push(m.trim()); continue; }
      const boslukEsigi = son ? Math.max(1.2, 0.12 * Math.min(son.boy, p.boy)) : 1.2;
      if (son && p.x0 - x1 > boslukEsigi && !/\s$/.test(son.m) && !/^\s/.test(m)) parcalar.push({ ...son, m: ' ' });
      if (x0 === null) x0 = p.x0;
      parcalar.push({ m, boy: p.boy, kalin: p.kalin, egik: p.egik });
      x1 = p.x1;
    }
    return { parcalar, madde, x0, x1 };
  }
  // Satır başındaki madde imi karakteri (• ya da özel kullanım alanı) metinden ayrılır.
  function maddeImiAyir(parcalar) {
    const metin = parcalar.map(s => s.m).join(''), kirpik = metin.trimStart();
    if (!kirpik || !(MADDE_IMI.includes(kirpik[0]) || ozelAlan(kirpik[0])) || !(kirpik.length === 1 || /\s/.test(kirpik[1]))) return false;
    let kes = metin.length - kirpik.length + 1;
    for (const s of parcalar) { const al = Math.min(kes, s.m.length); s.m = s.m.slice(al); kes -= al; }
    return true;
  }
  function satirKur(ham, sayfaNo, sayfaBoyu, atilan) {
    const b = parcalariBirlestir(ham, atilan);
    let parcalar = b.parcalar;
    const madde = maddeImiAyir(parcalar) || b.madde;
    parcalar = parcalar.filter(s => s.m);
    const yumusak = parcalar.map(s => s.m).join('').trimEnd().endsWith('\xad');   // satır sonu yumuşak tire: sözcük sürüyor
    for (const s of parcalar) s.m = s.m.replaceAll('\xad', '');
    parcalar = parcalar.filter(s => s.m);
    const metin = parcalar.map(s => s.m).join('');
    const gorunen = parcalar.filter(s => s.m.trim());
    const satir = { sayfa: sayfaNo, y0: ham.y0, y1: ham.y1, taban: ham.taban, madde, parcalar, metin: metin.trim(), yumusak,
      boslukBiter: /[ \u00A0]$/.test(metin) && !yumusak, konum: sayfaBoyu > 0 ? ((ham.y0 + ham.y1) / 2) / sayfaBoyu : 0.5,
      punto: 0, kalin: false, x0: 0, x1: 0 };
    if (gorunen.length) {
      const puntolar = new Map();
      for (const s of gorunen) arttir(puntolar, puntoAnahtari(s.boy), s.m.trim().length);
      Object.assign(satir, { punto: enCok(puntolar), kalin: gorunen.every(s => s.kalin), x0: b.x0, x1: b.x1 });
    }
    return satir;
  }

  // ---------------------------------------------------------------- üst/alt bilgi

  const kenarAnahtari = metin => metin.replace(/\s+/g, ' ').replace(/\d+/g, '#').trim();
  // Sayfanın üst ve alt kuşağında, gövdeden boşlukla (ya da küçük puntoyla) ayrılmış satır öbekleri.
  function kenarObekleri(satirlar, aralik, govdePunto) {
    const dolu = satirlar.filter(s => s.metin), gerek = aralik ? 0.6 * aralik : 6, cikti = [];
    for (const [dizi, kusakta] of [[dolu, s => s.konum < BANT], [[...dolu].reverse(), s => s.konum > 1 - BANT]]) {
      const obek = [];
      for (let i = 0; i < Math.min(4, dizi.length); i++) {
        const s = dizi[i], sonraki = dizi[i + 1];
        if (!kusakta(s)) break;
        obek.push(s);
        const bosluk = sonraki ? Math.max(sonraki.y0, s.y0) - Math.min(sonraki.y1, s.y1) : 0;
        const yapisik = !!sonraki && Math.abs(sonraki.punto - govdePunto) <= 0.4 && s.punto < govdePunto - 0.4;
        if (!sonraki || bosluk > gerek || yapisik) { cikti.push(...obek); break; }
      }
    }
    return cikti;
  }
  // Yinelenen üst/alt bilgi satırları. Üç sayfadan kısa belgede yalnız sayfa numarası atılır. Sayfa başına düşen
  // numaralı başlıklar ("KARAR 7") üst bilgiye benzer: başlık stilinde, üstte ve rakamı değişen satırlar atılmaz.
  function kenarBul(sayfalar, govde, aralik) {
    const gorulen = new Map(), at = new Set();
    for (const satirlar of sayfalar) {
      for (const s of kenarObekleri(satirlar, aralik, govde.punto)) {
        if (s.metin.length >= 200) continue;
        const k = kenarAnahtari(s.metin);
        if (!gorulen.has(k)) gorulen.set(k, []);
        gorulen.get(k).push(s);
      }
    }
    if (sayfalar.length < 3) {
      for (const liste of gorulen.values()) for (const s of liste) if (SAYFA_NO.test(s.metin)) at.add(s);
      return at;
    }
    const gerek = Math.max(3, 0.3 * sayfalar.length);
    for (const liste of gorulen.values()) {
      if (new Set(liste.map(s => s.sayfa)).size < gerek) continue;
      const baslikGibi = liste.filter(s => s.punto > govde.punto + 0.4 || (s.kalin && !govde.kalin));
      const degisir = new Set(liste.map(s => s.metin)).size > 1;
      if (degisir && baslikGibi.length > liste.length / 2 && liste[0].konum < 0.5 && !liste.every(s => SAYFA_NO.test(s.metin))) continue;
      for (const s of liste) at.add(s);
    }
    return at;
  }

  // ---------------------------------------------------------------- yapı çıkarımı

  function govdeStili(satirlar) {
    const sayac = new Map(), ornek = new Map();
    for (const s of satirlar) {
      if (!s.metin) continue;
      const k = stilAnahtari(s);
      arttir(sayac, k, s.metin.length);
      if (!ornek.has(k)) ornek.set(k, { punto: s.punto, kalin: s.kalin, anahtar: k });
    }
    return ornek.get(enCok(sayac)) || { punto: 11, kalin: false, anahtar: '11' };
  }
  // Yazı stili → başlık düzeyi: gövdeden büyük punto ya da gövde puntosunda tümü kalın kısa satır. Büyük punto üst düzeydir.
  function baslikEslemesi(satirlar, govde) {
    const stiller = new Map();
    for (const s of satirlar) {
      const k = stilAnahtari(s);
      if (!s.metin || k === govde.anahtar || s.metin.length > 200) continue;
      if (s.punto > govde.punto + 0.4 || (s.kalin && Math.abs(s.punto - govde.punto) <= 0.4)) stiller.set(k, s);
    }
    const sirali = [...stiller].sort((a, b) => b[1].punto - a[1].punto || Number(b[1].kalin) - Number(a[1].kalin));
    return new Map(sirali.map(([k], i) => [k, Math.min(6, i + 1)]));
  }
  function kabaAralik(sayfalar) {
    const bosluklar = [];
    for (const satirlar of sayfalar) {
      const dolu = satirlar.filter(s => s.metin);
      for (let i = 1; i < dolu.length; i++) {
        const d = dolu[i].taban - dolu[i - 1].taban;
        if (d > 0 && d < 40) bosluklar.push(d);
      }
    }
    return ortanca(bosluklar);
  }
  function geometri(satirlar, govde) {
    const g = satirlar.filter(s => s.metin && stilAnahtari(s) === govde.anahtar);
    if (!g.length) return { sol: 0, sag: 0, en: 1, aralik: 0, boslukOrani: 0, doluOrani: 0 };
    const uclar = g.map(s => s.x1).sort((a, b) => a - b);
    const sag = uclar[Math.min(uclar.length - 1, Math.floor(0.97 * uclar.length))];
    const sollar = new Map();
    for (const s of g) arttir(sollar, Math.round(s.x0));
    const sol = enCok(sollar), en = Math.max(1, sag - sol), bosluklar = [];
    for (let i = 1; i < g.length; i++) {
      const d = g[i].taban - g[i - 1].taban;
      if (g[i].sayfa === g[i - 1].sayfa && d > 0 && d < 4 * g[i - 1].punto) bosluklar.push(d);
    }
    return { sol, sag, en, aralik: ortanca(bosluklar),
      boslukOrani: g.filter(s => s.boslukBiter).length / g.length,
      // iki yana yaslı metinde satır uçları sağ kenarda dar bir bantta toplanır
      doluOrani: g.filter(s => s.x1 >= sag - 0.012 * en).length / g.length };
  }
  const paragrafKipi = geo => geo.boslukOrani > 0.5 ? 'bosluk' : geo.doluOrani > 0.55 ? 'kenar' : 'aralik';
  function sagdanSolaOrani(satirlar) {
    let toplam = 0, rtl = 0;
    for (const s of satirlar) {
      for (const ch of s.metin) {
        if (!/\p{L}/u.test(ch)) continue;
        toplam++;
        if (SAGDAN_SOLA.test(ch)) rtl++;
      }
    }
    return toplam ? rtl / toplam : 0;
  }

  // ---------------------------------------------------------------- Markdown kaçışı ve blok kurma

  // Satır içi Markdown anlamı taşıyan karakterler kaçırılır; sözcük içindeki '_' vurgu açmadığı için kalır.
  // & yalnız bir HTML varlığına benzediğinde kaçırılır.
  const kacis = metin => metin.replace(/[\\*<`[~]/g, '\\$&').replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
    .replace(/&(?=#?[A-Za-z0-9]{1,32};)/g, '\\&');
  // Satır başında blok anlamı kazanan desenler (numaralı liste, madde, başlık, alıntı, yatay çizgi) etkisizleştirilir.
  const basiKoru = metin => metin.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2').replace(/^([-+])(?=\s|$)/, '\\$1')
    .replace(/^(#{1,6})(?=\s|$)/, '\\$1').replace(/^>/, '\\>').replace(/^([-=])(?=[-=]*\s*$)/, '\\$1');
  // CommonMark vurgusu harf ya da rakamla başlayıp bitmeli: baştaki ve sondaki noktalama ile boşluk işaretin dışında kalır.
  function vurgula(metin, isaret) {
    let bas = 0, son = metin.length;
    while (bas < son && !HARF.test(metin[bas])) bas++;
    while (son > bas && !HARF.test(metin[son - 1])) son--;
    const cekirdek = metin.slice(bas, son);
    return kacis(metin.slice(0, bas)) + (cekirdek ? `${isaret}${kacis(cekirdek)}${[...isaret].reverse().join('')}` : '') + kacis(metin.slice(son));
  }
  function yaz(parcalar, tabanKalin) {
    const birlesik = [];
    for (const s of parcalar) {
      const isaret = (s.kalin && !tabanKalin ? '**' : '') + (s.egik ? '*' : ''), son = birlesik.at(-1);
      if (son && son.isaret === isaret) son.m += s.m;
      else birlesik.push({ m: s.m, isaret });
    }
    return birlesik.map(x => x.isaret ? vurgula(x.m, x.isaret) : kacis(x.m)).join('').replace(/[ \t\u00A0]+/g, ' ').trim();
  }

  function blokKurucu(esleme, govde, geo, kip) {
    const bloklar = [];
    let cur = null, onceki = null;
    const { sag, en } = geo;
    const bosalt = () => {
      if (!cur) return;
      const dusuk = cur.duzey > 0 && cur.parcalar.reduce((n, s) => n + s.m.length, 0) > 250;   // başlık olamayacak kadar uzun
      const duzey = dusuk ? 0 : cur.duzey;
      let metin = yaz(cur.parcalar, duzey > 0 || dusuk || govde.kalin);
      if (dusuk && metin) metin = `**${metin}**`;
      if (metin) {
        // sondaki '#' başlık kapanışı sayılmasın
        metin = duzey ? metin.replace(/(^|\s)(#+)$/, '$1\\$2') : basiKoru(metin);
        bloklar.push({ duzey, madde: cur.madde, metin, sayfa: cur.sayfa });
      }
      cur = null;
    };
    // Önceki gövde satırı bu satırda sürüyor mu?
    const surer = satir => {
      if (onceki.yumusak) return true;
      const dolu = onceki.x1 >= sag - 0.03 * en;
      if (cur.madde) {
        if (satir.x0 < cur.x0 - 6) return false;                 // liste maddesinden sola dönüş: yeni paragraf
        return kip === 'bosluk' ? onceki.boslukBiter : onceki.x1 >= sag - 0.2 * en;
      }
      // Boşlukla bitmeyen dolu satır yalnız tire ya da eğik çizgiden bölünmüşse sürer.
      if (kip === 'bosluk') return onceki.boslukBiter || (dolu && '-–/'.includes(onceki.metin.at(-1)));
      const girinti = satir.x0 > onceki.x0 + 6;
      if (kip === 'kenar') return dolu && !girinti;
      return !girinti && !(onceki.x1 < sag - 0.2 * en && CUMLE_SONU.test(onceki.metin));
    };
    // Sonraki satırın ilk sözcüğü önceki satıra sığıyorduysa satır bilerek kırılmıştır: ardışık iki ayrı başlık.
    const ayriBaslik = satir => {
      const sozcuk = satir.metin.split(/\s+/)[0], harfEni = (satir.x1 - satir.x0) / Math.max(1, satir.metin.length);
      return !onceki.yumusak && !onceki.boslukBiter && onceki.x1 - onceki.x0 < 0.6 * en &&
        onceki.x1 + harfEni * (sozcuk.length + 1) < sag - 0.02 * en;
    };
    const ekle = (satir, duzey, yeni, atlama) => {
      if (yeni) {
        bosalt();
        cur = { duzey, madde: satir.madde && !duzey, parcalar: [], sayfa: satir.sayfa, atlama, x0: satir.x0 };
      } else {
        const son = cur.parcalar.at(-1);
        // yumuşak tire ve sözcük içi tireden bölünmüş satır ("B-" + "Blok") boşluksuz birleşir
        const bitisik = onceki.yumusak || (duzey === 0 && /[\p{L}\p{N}_]-$/u.test(son.m));
        if (!bitisik && !/[ \u00A0]$/.test(son.m)) cur.parcalar.push({ ...son, m: ' ' });
      }
      cur.parcalar.push(...satir.parcalar.map(s => ({ ...s })));
    };
    // Büyük puntolu satırların aralığı da büyüktür: eşik satırın puntosuyla ölçeklenir.
    const buyukBosluk = satir => {
      if (!onceki || onceki.sayfa !== satir.sayfa || !(geo.aralik > 0)) return false;
      const olcek = govde.punto ? Math.max(1, satir.punto / govde.punto) : 1;
      return satir.taban - onceki.taban > 1.25 * geo.aralik * olcek;
    };
    const satirIsle = satir => {
      if (!satir.metin) { bosalt(); onceki = null; return; }
      let duzey = satir.metin.length > 200 ? 0 : esleme.get(stilAnahtari(satir)) || 0;
      const atlama = ATLAMA.test(satir.metin);
      const kesin = !cur || satir.madde || buyukBosluk(satir) || atlama || cur.atlama;
      // Paragrafı sürdüren başlık stilindeki satır başlık değildir; sayfa başındaki büyük puntolu satır bunun dışındadır.
      if (duzey && !kesin && cur.duzey === 0 && surer(satir) &&
        (Math.abs(satir.punto - govde.punto) <= 0.4 || onceki.sayfa === satir.sayfa)) duzey = 0;
      let yeni = kesin || duzey !== cur.duzey;
      if (!yeni) yeni = duzey ? ayriBaslik(satir) : !surer(satir);
      ekle(satir, duzey, yeni, atlama);
      onceki = satir;
    };
    return { satirIsle, bitir: () => { bosalt(); return bloklar; } };
  }
  function birlestir(bloklar) {
    let cikti = '', oncekiMadde = false;
    for (const b of bloklar) {
      cikti += (cikti ? (b.madde && oncekiMadde ? '\n' : '\n\n') : '') + (b.duzey ? `${'#'.repeat(b.duzey)} ` : b.madde ? '- ' : '') + b.metin;
      oncekiMadde = b.madde;
    }
    return cikti ? `${cikti}\n` : '';
  }

  // ---------------------------------------------------------------- metin kaybı denetimi

  // Karşılaştırma boşluk, madde imi, yumuşak tire ve biçim karakteri gözetmez; bağlı harfler açılır.
  const temiz = metin => [...bagliAc(metin).normalize('NFKC')].filter(ch => !/\s/.test(ch) && !MADDE_IMI.includes(ch) && !ozelAlan(ch) && !/\p{Cf}/u.test(ch)).join('');
  // Üretilen Markdown'ın düz metni: başlık ve liste öneki, vurgu yıldızları ve kaçış eğik çizgileri çıkar.
  function duzMetin(markdown) {
    let cikti = '';
    for (const satir of markdown.split('\n')) {
      const govde = satir.replace(/^#{1,6} /, '').replace(/^- /, '');
      for (let i = 0; i < govde.length; i++) {
        const ch = govde[i];
        if (ch === '\\' && i + 1 < govde.length) cikti += govde[++i];
        else if (ch !== '*') cikti += ch;
      }
      cikti += '\n';
    }
    return cikti;
  }
  function sayim(metin, isaret, sayac) {
    for (const ch of metin) {
      const n = (sayac.get(ch) || 0) + isaret;
      if (n) sayac.set(ch, n); else sayac.delete(ch);
    }
    return sayac;
  }
  // İki bağımsız denetim: (1) çıktı, tutulan satırların metnini aynı sırayla eksiksiz taşır; (2) PDF.js'in verdiği ham
  // öğelerden bilerek atılanlar (döndürülmüş metin, üst/alt bilgi, simge madde imi) düşülünce kalan karakterler çıktıdakilerle
  // sayıca aynıdır. Biri tutmazsa Markdown üretilmez.
  function eksiksizMi(markdown, tutulan, ham, atilan) {
    const cikti = temiz(duzMetin(markdown));
    if (cikti !== temiz(tutulan.join('\n'))) return false;
    const sayac = sayim(temiz(ham.join('\n')), 1, new Map());
    sayim(temiz(atilan.join('\n')), -1, sayac);
    sayim(cikti, -1, sayac);
    return sayac.size === 0;
  }

  // ---------------------------------------------------------------- belge

  function girdiHata(belge) {
    const sayfalar = belge?.sayfalar;
    if (!Array.isArray(sayfalar) || !sayfalar.length) return 'md-gecersiz';
    if (sayfalar.length > SINIR.sayfa) return 'md-sayfa-siniri';
    let karakter = 0;
    for (const s of sayfalar) {
      if (!s || !sayi(s.boy) || !(s.boy > 0) || !Array.isArray(s.ogeler)) return 'md-gecersiz';
      for (const o of s.ogeler) {
        if (!o || typeof o.m !== 'string' || !o.m || ![o.x, o.y, o.en, o.boy].every(sayi)) return 'md-gecersiz';
        karakter += o.m.length;
        if (karakter > SINIR.metin) return 'md-metin-siniri';
      }
    }
    return null;
  }
  // Taranmış sayfa: görsel taşıyan ama gövdesinde metin olmayan sayfa (kenardaki damga ya da sayfa numarası metin
  // katmanı sayılmaz) ve yarısından çoğu görsel olup çok az metin taşıyan sayfa. Görselsiz boş sayfa taranmış değildir.
  function taranmisMi(sayfa, satirlar) {
    if (!(sayfa.gorsel > 0)) return false;
    let toplam = 0, govde = 0;
    for (const s of satirlar) {
      toplam += s.metin.length;
      if (s.konum >= BANT && s.konum <= 1 - BANT) govde += s.metin.length;
    }
    return govde < GOVDE_AZ || (sayfa.gorselOran >= 0.5 && toplam < GORSEL_SAYFA);
  }
  function sayfalariOku(belge) {
    const d = { sayfalar: [], ham: [], atilan: [], dondurulmus: [], taranmis: [], cokSutun: [], tablo: [] };
    belge.sayfalar.forEach((sayfa, i) => {
      const no = i + 1, s = sayfaSatirlari(sayfa);
      const satirlar = s.satirlar.map(ham => satirKur(ham, no, sayfa.boy, d.atilan));
      d.sayfalar.push(satirlar);
      d.dondurulmus.push(...s.dondurulmus);
      for (const o of sayfa.ogeler) d.ham.push(o.m);
      if (taranmisMi(sayfa, satirlar)) d.taranmis.push(no);
      if (s.cokSutun) d.cokSutun.push(no);
      if (s.tablo) d.tablo.push(no);
    });
    return d;
  }
  // Üretimi engelleyen belge düzeyi nedenler; sıra önemlidir (taranmış belge öteki ölçülerden önce reddedilir).
  function engel(d, n) {
    const tum = d.sayfalar.flat(), karakter = tum.reduce((t, s) => t + s.metin.length, 0);
    const donuk = d.dondurulmus.reduce((t, m) => t + m.length, 0);
    if (d.taranmis.length) return { kod: d.taranmis.length > 0.5 * n ? 'md-taranmis' : 'md-kismen-taranmis', sayfalar: d.taranmis };
    if (!karakter && !donuk) return { kod: 'md-bos' };
    if (donuk > Math.max(200, 0.02 * (karakter + donuk))) return { kod: 'md-dondurulmus' };
    if (d.cokSutun.length > 0.2 * n) return { kod: 'md-cok-sutun', sayfalar: d.cokSutun };
    if (d.tablo.length > 0.3 * n) return { kod: 'md-tablo', sayfalar: d.tablo };
    if (sagdanSolaOrani(tum) > 0.1) return { kod: 'md-rtl' };
    return null;
  }
  /**
   * belge: { sayfalar: [{ boy, gorsel, gorselOran, ogeler: [{ m, x, y, en, boy, kalin, egik, simge, dondu }] }] }
   * Başarı: { markdown, uyarilar: [{ kod, adet?, sayfalar? }] }. Üretilmediyse: { kod, sayfalar? } (kod 'md-' ile başlar).
   */
  function donustur(belge) {
    const girdiKod = girdiHata(belge);
    if (girdiKod) return { kod: girdiKod };
    const d = sayfalariOku(belge), n = d.sayfalar.length;
    const ret = engel(d, n);
    if (ret) return ret;
    const tum = d.sayfalar.flat();
    const kenar = kenarBul(d.sayfalar, govdeStili(tum), kabaAralik(d.sayfalar));
    const tutulan = tum.filter(s => !kenar.has(s));
    const govde = govdeStili(tutulan), geo = geometri(tutulan, govde);
    const kurucu = blokKurucu(baslikEslemesi(tutulan, govde), govde, geo, paragrafKipi(geo));
    for (const s of tutulan) kurucu.satirIsle(s);
    const markdown = birlestir(kurucu.bitir());
    if (!markdown) return { kod: 'md-bos' };
    const atilan = [...d.atilan, ...d.dondurulmus, ...[...kenar].map(s => s.metin)];
    if (!eksiksizMi(markdown, tutulan.map(s => s.metin), d.ham, atilan)) return { kod: 'md-metin-kaybi' };
    const uyarilar = [];
    if (kenar.size) uyarilar.push({ kod: 'ust-alt', adet: kenar.size });
    if (d.dondurulmus.length) uyarilar.push({ kod: 'dondurulmus', adet: d.dondurulmus.length });
    if (d.cokSutun.length) uyarilar.push({ kod: 'yan-yana', sayfalar: d.cokSutun });
    if (d.tablo.length) uyarilar.push({ kod: 'tablo', sayfalar: d.tablo });
    return { markdown, uyarilar };
  }

  const api = Object.freeze({ SINIR, GOVDE_AZ, GORSEL_SAYFA, yaziTipi, ogeKur, gorselOlc, donustur });
  globalThis.UHD = { ...(globalThis.UHD || {}), pdfMarkdown: api };
})();
