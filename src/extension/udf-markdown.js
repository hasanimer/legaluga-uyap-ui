'use strict';
// UDF evrakının Markdown kopyası. Girdi udf.js'in oku() ile kurduğu düz JS modelidir (bölümler, üst/alt bilgi, paragraf,
// tablo, resim); çıktı GitHub Flavored Markdown metni ve Markdown'ın karşılayamadığı öğeler için uyarılardır.
// Saf işlevdir: DOM'a, ağa ve depolamaya dokunmaz. Görseller dosyaya gömülmez, yerine metin yer tutucusu yazılır.
// Belge metni Markdown sözdizimi olarak yorumlanmasın diye kaçırılır. Ham HTML yalnız alt çizgide ve Markdown işaretinin
// çalışamadığı bitişik noktalamada sabit stil etiketi (<b>, <i>, <s>, <u>) olarak üretilir.
(() => {
  if (!globalThis.UHD || globalThis.UHD.udfMarkdown) return;

  // Ortalı + kalın satırın başlık sayılabileceği en uzun metin. Mahkeme ve daire başlıkları bu sınırın altında
  // kalır; ortalanmış uzun gerekçe paragrafları kalmaz.
  const BASLIK_MAKS_UZUNLUK = 80;
  // İç içe liste girintisi: 3 boşluk hem "- " hem "1. " işaretinin altında geçerlidir.
  const LISTE_GIRINTI = '   ';
  const LISTE_MAKS_DERINLIK = 6;
  const VARSAYILAN_PUNTO = 12;
  const GORSEL = '*(UDF belgesindeki görsel)*';
  const SAYFA_SONU = '---';
  const ILETI = Object.freeze({
    GORSEL_ATLANDI: 'Görseller dosyaya gömülmedi; yerlerine metin yer tutucusu yazıldı.',
    UST_ALT_BILGI_ATLANDI: 'Üst/alt bilgi çıktıya alınmadı.',
    YERLESIM_TABLOSU_DUZLESTIRILDI: 'Kenarlıksız yerleşim tabloları düz metne çevrildi.',
    BIRLESIK_HUCRE_BOLUNDU: 'Birleştirilmiş hücreler ayrı sütunlara bölündü.',
    SEKME_HIZASI_KAYBOLDU: 'Sekmeyle yapılan hizalamalar düz boşluğa indirgendi.',
    BELGE_KESILDI: 'Belge görüntüleyicinin sınırında kesildi; Markdown kopyası eksik olabilir.'
  });

  // Satır içi Markdown anlamı taşıyan karakterler kaçırılır. < ve > ham HTML ya da alıntı olmasın diye listededir;
  // & yalnız bir HTML varlığına benzediğinde (&amp; gibi) kaçırılır.
  const kacis = metin => metin.replace(/([\\`*_[\]<>~])/g, '\\$1').replace(/&(?=#?[A-Za-z0-9]{1,32};)/g, '\\&');

  // Satır başında blok anlamı kazanan desenler (başlık, liste, alt çizgili başlık, yatay çizgi) etkisizleştirilir:
  // evrak metni "1. Alacaklının adı" gibi numaralı paragraflarla doludur. Her desen satır başına bağlıdır ve tek
  // geçişte biter; uzun boşluk dizisinde karesel süre almaz.
  const satirBasiKacisi = satir => satir
    .replace(/^(\s*)(#{1,6})(\s|$)/, '$1\\$2$3')
    .replace(/^(\s*)([-+])(\s)/, '$1\\$2$3')
    .replace(/^(\s*)(\d{1,9})([.)])(\s|$)/, '$1$2\\$3$4')
    .replace(/^(\s*)(=+|-+)(\s*)$/, '$1\\$2$3');
  const satirlariKacir = metin => metin.split('\n').map(satirBasiKacisi).join('\n');

  // Markdown'a yansıyan stil: kalın, italik, altı çizili, üstü çizili. Punto, yazı tipi ve renk taşınmaz.
  const stilAnahtari = st => (st && st.kalin ? 'k' : '') + (st && st.italik ? 'i' : '') + (st && st.alti ? 'a' : '') + (st && st.ustu ? 'u' : '');
  // CommonMark'ın noktalama sınıfı (Unicode P ve S). Vurgu işaretinin iç yanında noktalama, dış yanında harf ya da
  // rakam varsa işaret vurguyu açamaz ya da kapatamaz.
  const NOKTALAMA = /[\p{P}\p{S}]/u;
  const sozcukKarakteri = ch => !!ch && !/\s/.test(ch) && !NOKTALAMA.test(ch);

  function baglam(secenekler) {
    const sayac = new Map();
    return {
      ustAltBilgi: !(secenekler && secenekler.ustAltBilgiDahil === false),
      // Hücre ve üst/alt bilgi içeriği tek satıra ya da alıntıya yazılır; orada başlık işareti üretilmez.
      satirIci: false,
      // Yazılan son liste maddesinin düzeyi; liste dışında -1.
      listeDuzeyi: -1,
      uyar(kod) {
        const x = sayac.get(kod);
        if (x) x.adet++;
        else sayac.set(kod, { kod, mesaj: ILETI[kod], adet: 1 });
      },
      uyarilar: () => [...sayac.values()].map(x => ({ ...x }))
    };
  }

  // Modelin parçaları yazı dizisine çevrilir: sekme "\t" metni olur (aşağıda boşluğa iner), resim ayrı kalır.
  // Aynı Markdown stilindeki ardışık parçalar birleşir; UYAP tek bir kalın ibareyi çoğu zaman birçok parçaya böler,
  // her birini ayrı ** ile sarmak **H-****1-** gibi belirsiz vurgu dizileri üretir. Birleşen yazının puntosu görünür
  // parçalarının en büyüğüdür: başlık kararı parçaların sırasına bağlı kalmaz.
  function yazilar(parcalar) {
    const out = [];
    for (const p of Array.isArray(parcalar) ? parcalar : []) {
      if (!p) continue;
      if (p.t === 'resim') { out.push({ resim: true }); continue; }
      const yazi = p.t === 'sekme' ? '\t' : p.t === 'metin' ? String(p.yazi ?? '') : '';
      if (!yazi) continue;
      const anahtar = stilAnahtari(p.stil);
      const punto = p.t === 'metin' && yazi.trim() ? (Number.isFinite(p.stil && p.stil.punto) ? p.stil.punto : VARSAYILAN_PUNTO) : -Infinity;
      const onceki = out[out.length - 1];
      if (onceki && !onceki.resim && onceki.anahtar === anahtar) { onceki.yazi += yazi; onceki.punto = Math.max(onceki.punto, punto); }
      else out.push({ yazi, anahtar, punto, stil: p.stil || {} });
    }
    return out;
  }

  // Stil işaretleri yazının baş/son boşluğunun DIŞINDA kalır: "** **" vurgu değildir, ekranda ham yıldız kalır.
  // Baş/son ayrımı trim ile doğrusal yapılır (tembel düzenli ifade uzun boşlukta karesel süre alır).
  // html: işaret yerine sabit etiket yazılır (bitişik noktalamada Markdown işareti çalışmaz).
  function satirStili(metin, st, duz, html) {
    const govde = metin.trim();
    if (!govde) return metin ? ' ' : '';
    const bas = metin.length - metin.trimStart().length;
    const on = metin.slice(0, bas), arka = metin.slice(bas + govde.length);
    if (duz) return on + govde + arka;
    let c = govde;
    if (st.kalin) c = html ? `<b>${c}</b>` : `**${c}**`;
    if (st.italik) c = html ? `<i>${c}</i>` : `*${c}*`;
    if (st.ustu) c = html ? `<s>${c}</s>` : `~~${c}~~`;
    // Markdown'da alt çizgi yok; sessizce düşmesin diye GFM'nin kabul ettiği sabit etiketle korunur.
    if (st.alti) c = `<u>${c}</u>`;
    return on + c + arka;
  }

  // Satır sonu stil işaretinin içinde kalmaz, her satır ayrı sarılır: farklı stildeki komşuların arasındaki "\n" yazısı
  // boşluğa inmez, boş satır vurguyu iki paragrafa bölmez.
  const stilUygula = (metin, st, duz, html = false) => (metin.includes('\n')
    ? metin.split('\n').map(s => satirStili(s, st, duz, html)).join('\n')
    : satirStili(metin, st, duz, html));

  function yaziMetni(y, ctx) {
    let ham = y.yazi;
    if (ham.includes('\t')) { ctx.uyar('SEKME_HIZASI_KAYBOLDU'); ham = ham.replace(/\t+/g, ' '); }
    return kacis(ham);
  }

  // Yazılar önce Markdown işaretiyle yazılır. Noktalamayla başlayan ya da biten stilli yazının dışa bakan ucu boşluksuz
  // bir harf ya da rakama değiyorsa işaret vurgu sayılmaz ("**DAVACI:**Sentetik" ekranda ham yıldız kalır); o yazı
  // etiketle yeniden yazılır. Etiketin uçları da noktalama olduğundan komşuların kararı değişmez.
  function paragrafIcerigi(p, ctx, duz = false) {
    const ys = yazilar(p.parcalar);
    const metinler = ys.map(y => (y.resim ? '' : yaziMetni(y, ctx)));
    const out = ys.map((y, i) => {
      if (y.resim) { ctx.uyar('GORSEL_ATLANDI'); return GORSEL; }
      return stilUygula(metinler[i], y.stil, duz);
    });
    if (!duz) {
      ys.forEach((y, i) => {
        const m = metinler[i];
        if (!m || !(y.stil.kalin || y.stil.italik || y.stil.ustu)) return;
        const onceki = i > 0 ? out[i - 1].slice(-1) : '', sonraki = i + 1 < out.length ? out[i + 1].charAt(0) : '';
        const acilis = NOKTALAMA.test(m.charAt(0)) && sozcukKarakteri(onceki);
        const kapanis = NOKTALAMA.test(m.slice(-1)) && sozcukKarakteri(sonraki);
        if (acilis || kapanis) out[i] = stilUygula(m, y.stil, duz, true);
      });
    }
    return out.join('').trim();
  }

  // Başlık düzeyi. Punto eşiği tek başına yetmez (evrak gövdesi çoğunlukla 9-14 punto); ortalı + kalın kısa satır
  // mahkeme ve daire başlıklarını yakalar.
  function baslikDuzeyi(p) {
    if (p.liste) return null;
    const gorunur = yazilar(p.parcalar).filter(y => !y.resim && y.yazi.trim());
    if (!gorunur.length) return null;
    const uzunluk = gorunur.map(y => y.yazi).join('').trim().length;
    const punto = Math.max(...gorunur.map(y => y.punto));
    if (punto >= 20) return 1;
    if (punto >= 16) return 2;
    if (!gorunur.every(y => y.stil.kalin)) return null;
    if (p.hiza === 'center' && uzunluk <= BASLIK_MAKS_UZUNLUK) return 2;
    if (punto >= 14 && uzunluk <= BASLIK_MAKS_UZUNLUK) return 3;
    return null;
  }

  function paragrafYaz(p, ctx) {
    const duzey = ctx.satirIci ? null : baslikDuzeyi(p);
    if (duzey !== null) {
      // Başlıkta kalın işareti tekrarlanmaz; satır sonu içeren boşluk dizisi tek boşluğa iner. Sondaki # dizisi
      // başlığın kapanış işareti sayılmasın diye kaçırılır.
      const baslik = paragrafIcerigi(p, ctx, true)
        .replace(/\s+/g, b => (b.includes('\n') ? ' ' : b))
        .replace(/(\s)(#+)$/, '$1\\$2');
      return baslik ? `${'#'.repeat(duzey)} ${baslik}` : '';
    }
    // Paragraf içi satır sonu sert satır sonu (iki boşluk + \n) olur: imza bloğu gibi çok satırlı alanlar korunur.
    // Satır sonu içeren boşluk dizisi tek sert satır sonuna iner: yalnız boşluklu satır Markdown'da paragrafı böler,
    // liste maddesinin devamını listeden çıkarır. Desen her boşluk dizisini bir kez tüketir; çıktı satır başı kaçışından
    // geçer (her satır blok başlatabilir).
    const icerik = satirlariKacir(paragrafIcerigi(p, ctx).replace(/\s+/g, x => (x.includes('\n') ? '  \n' : x)));
    if (!icerik) return '';
    if (!p.liste) return icerik;
    // Düzey önceki maddenin bir altını geçmez: üst maddesi olmayan girintili madde 4+ boşlukla kod bloğuna düşerdi.
    // Hücrede madde tek satırda kalır, girintisizdir.
    const listeDuzeyi = ctx.satirIci ? 0 : Math.min(Math.max(Number(p.liste.duzey) || 0, 0), LISTE_MAKS_DERINLIK, ctx.listeDuzeyi + 1);
    ctx.listeDuzeyi = listeDuzeyi;
    const girinti = LISTE_GIRINTI.repeat(listeDuzeyi);
    return `${girinti}${p.liste.tur === 'numara' ? '1.' : '-'} ${icerik}`;
  }

  // Hücre içeriği tek satıra iner; | kaçırılır. İçteki tablo hücre metinlerine düzleşir.
  function hucreMetni(hucre, ctx) {
    if (!hucre) return '';
    const onceki = ctx.satirIci;
    ctx.satirIci = true;
    try {
      return (Array.isArray(hucre.bloklar) ? hucre.bloklar : []).map(b => blokYaz(b, ctx)).filter(Boolean).join(' ')
        .replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
    } finally { ctx.satirIci = onceki; }
  }

  // Kenarlıksız tablo evrakta veri değil yerleşim aracıdır; tabloya çevirmek ilk satırı sahte başlık yapar.
  // Her satır hücre metinleriyle tek satır olur.
  function yerlesimYaz(t, ctx) {
    ctx.uyar('YERLESIM_TABLOSU_DUZLESTIRILDI');
    return t.satirlar.map(satir => (Array.isArray(satir) ? satir : []).map(h => hucreMetni(h, ctx)).filter(Boolean).join(' '))
      .filter(Boolean).map(satirBasiKacisi).join('\n\n');
  }

  // Kenarlıklı tablo GFM tablosu olur; ilk satır başlık satırıdır. colSpan boş sütunlarla, rowSpan alttaki satırlarda
  // boş hücreyle doldurulur; sütun hizası korunur.
  function tabloYaz(t, ctx) {
    const satirlar = Array.isArray(t.satirlar) ? t.satirlar : [];
    if (!satirlar.length) return '';
    if (ctx.satirIci) return satirlar.map(s => (Array.isArray(s) ? s : []).map(h => hucreMetni(h, ctx)).filter(Boolean).join(' ')).filter(Boolean).join(' ');
    if (!t.kenar) return yerlesimYaz(t, ctx);
    const kalan = [];   // sütun → üstteki rowSpan'in daha kaplayacağı satır sayısı
    const izgara = satirlar.map(satir => {
      const out = [];
      let k = 0;
      const atla = () => { while (kalan[k] > 0) { kalan[k]--; out.push(''); k++; } };
      for (const h of Array.isArray(satir) ? satir : []) {
        atla();
        const cs = Math.max(1, Number(h && h.cs) || 1), rs = Math.max(1, Number(h && h.rs) || 1);
        if (cs > 1 || rs > 1) ctx.uyar('BIRLESIK_HUCRE_BOLUNDU');
        out.push(hucreMetni(h, ctx));
        for (let i = 0; i < cs; i++) {
          if (i) out.push('');
          if (rs > 1) kalan[k + i] = rs - 1;
        }
        k += cs;
      }
      atla();
      for (let i = k; i < kalan.length; i++) if (kalan[i] > 0) kalan[i]--;
      return out;
    });
    const genislik = Math.max(...izgara.map(s => s.length));
    if (!genislik) return '';
    const satir = s => `| ${Array.from({ length: genislik }, (_, i) => s[i] ?? '').join(' | ')} |`;
    return [satir(izgara[0]), satir(Array(genislik).fill('---')), ...izgara.slice(1).map(satir)].join('\n');
  }

  function blokYaz(b, ctx) {
    if (!b) return '';
    if (b.t === 'p') return paragrafYaz(b, ctx);
    if (b.t === 'tablo') return tabloYaz(b, ctx);
    if (b.t === 'resim') { ctx.uyar('GORSEL_ATLANDI'); return GORSEL; }
    return '';
  }

  // Ardışık liste maddeleri tek satır sonuyla birleşir; yoksa GFM listeyi gevşek sayar, her maddeyi paragrafa sarar.
  function bloklariYaz(bloklar, ctx, parcalar) {
    // Liste sayfa sonunda, üst/alt bilgide ve liste dışı her blokta biter (hücredeki maddeler de saymaz).
    ctx.listeDuzeyi = -1;
    for (const b of Array.isArray(bloklar) ? bloklar : []) {
      const liste = !!(b && b.t === 'p' && b.liste);
      if (!liste) ctx.listeDuzeyi = -1;
      const metin = blokYaz(b, ctx);
      if (!liste) ctx.listeDuzeyi = -1;
      if (metin) parcalar.push({ metin, liste });
    }
    ctx.listeDuzeyi = -1;
  }

  function birlestir(parcalar) {
    let out = '';
    parcalar.forEach((p, i) => { out += i === 0 ? p.metin : (p.liste && parcalar[i - 1].liste ? '\n' : '\n\n') + p.metin; });
    return out;
  }

  // Üst/alt bilgi alıntı bloğu olur; kapalıysa uyarı üretilir.
  function ekBilgiYaz(bloklar, etiket, ctx) {
    if (!Array.isArray(bloklar) || !bloklar.length) return '';
    if (!ctx.ustAltBilgi) { ctx.uyar('UST_ALT_BILGI_ATLANDI'); return ''; }
    const onceki = ctx.satirIci;
    ctx.satirIci = true;
    const parcalar = [];
    try { bloklariYaz(bloklar, ctx, parcalar); } finally { ctx.satirIci = onceki; }
    const govde = birlestir(parcalar);
    return govde ? `> **${etiket}:** ${govde.split('\n').join('\n> ')}` : '';
  }

  // model: udf.oku() sonucu. secenekler.ustAltBilgiDahil: false ise üst/alt bilgi yazılmaz (varsayılan: yazılır).
  function donustur(model, secenekler = {}) {
    const ctx = baglam(secenekler);
    const parcalar = [];
    const ust = ekBilgiYaz(model && model.ust, 'Üst bilgi', ctx);
    if (ust) parcalar.push({ metin: ust, liste: false });
    const govdeBasi = parcalar.length;
    const bolumler = model && Array.isArray(model.bolumler) ? model.bolumler : [];
    for (const bolum of bolumler) {
      // Sayfa sonu yatay çizgi olur; boş bölümler tek çizgiye iner, gövdenin başında ve sonunda çizgi yazılmaz.
      if (parcalar.length > govdeBasi && parcalar[parcalar.length - 1].metin !== SAYFA_SONU) parcalar.push({ metin: SAYFA_SONU, liste: false });
      bloklariYaz(bolum, ctx, parcalar);
    }
    while (parcalar.length > govdeBasi && parcalar[parcalar.length - 1].metin === SAYFA_SONU) parcalar.pop();
    const alt = ekBilgiYaz(model && model.alt, 'Alt bilgi', ctx);
    if (alt) parcalar.push({ metin: alt, liste: false });
    if (model && model.kesildi) ctx.uyar('BELGE_KESILDI');
    const markdown = birlestir(parcalar).trim();
    return { markdown: markdown ? markdown + '\n' : '', uyarilar: ctx.uyarilar() };
  }

  globalThis.UHD.udfMarkdown = Object.freeze({ donustur, ILETI });
})();
