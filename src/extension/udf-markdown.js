'use strict';
// UDF evrakının Markdown kopyası. Girdi udf.js'in oku() ile kurduğu düz JS modelidir (bölümler, üst/alt bilgi, paragraf,
// tablo, resim); çıktı GitHub Flavored Markdown metni ve Markdown'ın karşılayamadığı öğeler için uyarılardır.
// Saf işlevdir: DOM'a, ağa ve depolamaya dokunmaz. Görseller dosyaya gömülmez, yerine metin yer tutucusu yazılır.
// Belge metni Markdown sözdizimi olarak yorumlanmasın diye kaçırılır. Ham HTML yalnız alt çizgide ve Markdown işaretinin
// çalışamadığı bitişik noktalamada sabit stil etiketi (<b>, <i>, <s>, <u>), numarası atlayan ya da başa dönen listede
// sabit boş yorum (<!-- -->) olarak üretilir.
(() => {
  if (!globalThis.UHD || globalThis.UHD.udfMarkdown) return;

  // Ortalı + kalın satırın başlık sayılabileceği en uzun metin. Mahkeme ve daire başlıkları bu sınırın altında
  // kalır; ortalanmış uzun gerekçe paragrafları kalmaz.
  const BASLIK_MAKS_UZUNLUK = 80;
  // İç içe liste girintisi: 3 boşluk hem "- " hem "1. " işaretinin altında geçerlidir; "10. " gibi uzun işarette boyu kadardır.
  const LISTE_GIRINTI = 3;
  const LISTE_MAKS_DERINLIK = 6;
  // Markdown görüntüleyicisi sıralı listede yalnız ilk numarayı okur, sonrakileri birer artırır. Numara öncekinin bir
  // fazlası değilse araya giren boş yorum listeyi böler (CommonMark'ın önerdiği yol); numara evraktaki gibi görünür.
  const LISTE_AYRACI = '<!-- -->';
  const VARSAYILAN_PUNTO = 12;
  const GORSEL = '*(UDF belgesindeki görsel)*';
  const SAYFA_SONU = '---';
  // Kötü niyetli UDF'ye karşı sınırlar: tablo, görüntüleyicinin de çizdiği en çok 64 sütunla yazılır (udf.js
  // SINIR.sutun); toplam çıktı 4 MiB karakteri aşınca kalan içerik yazılmaz. Çeviri UYAP sekmesinde eş zamanlı
  // çalışır; sınırsız tablo genişletmesi sekmeyi dakikalarca dondurup belleği tüketebiliyordu.
  const SUTUN_SINIRI = 64;
  const CIKTI_SINIRI = 4 * 1024 * 1024;
  const ILETI = Object.freeze({
    GORSEL_ATLANDI: 'Görseller dosyaya gömülmedi; yerlerine metin yer tutucusu yazıldı.',
    UST_ALT_BILGI_ATLANDI: 'Üst/alt bilgi çıktıya alınmadı.',
    YERLESIM_TABLOSU_DUZLESTIRILDI: 'Kenarlıksız yerleşim tabloları düz metne çevrildi.',
    BIRLESIK_HUCRE_BOLUNDU: 'Birleştirilmiş hücreler ayrı sütunlara bölündü.',
    SEKME_HIZASI_KAYBOLDU: 'Sekmeyle yapılan hizalamalar düz boşluğa indirgendi.',
    BELGE_KESILDI: 'Belge görüntüleyicinin ya da Markdown kopyasının boyut sınırında kesildi; kopya eksik olabilir.'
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
      // Her düzeydeki son maddenin altına yazılacak iç listenin girintisi (karakter).
      listeGirintileri: [],
      // Her düzeydeki son numaralı maddeden sonra görüntüleyicinin vereceği işaret ("3."); son madde numarasızsa ''.
      siradakiIsaretler: [],
      // Yazılan maddeden önce boş satır gerekir (bkz. paragrafYaz).
      ayriMadde: false,
      // Toplam çıktı bütçesi: harca() bütçe yetmezse false döner ve çıktı kesilmiş sayılır.
      kalan: CIKTI_SINIRI,
      kesildi: false,
      // hucreMetni iç içe düzeyi: | kaçışı ve boşluk sıkıştırma yalnız en dıştaki hücrede yapılır.
      hucreDerinlik: 0,
      harca(n) {
        if (this.kesildi || n > this.kalan) { this.kesildi = true; return false; }
        this.kalan -= n;
        return true;
      },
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

  // Numaralı maddenin işareti evraktaki gibi yazılır: "3." ve "3)" Markdown listesidir; harf, Romen rakamı ve tireli sayı
  // ("a)", "II.", "1-") değildir, madde metninin başında kalır. Hücrede liste olmadığından işaret yalındır.
  function listeIsareti(liste, ctx) {
    if (liste.tur !== 'numara') return '-';
    const isaret = String(liste.isaret || '1.');
    return ctx.hucreDerinlik || /^\d{1,9}[.)]$/.test(isaret) ? isaret : `- ${isaret}`;
  }

  // Maddenin aynı düzeydeki önceki maddeye bağlanışı: ayri, önüne boş satır gerekir; ayrac, liste bölünür.
  // Farklı ayraçlı numara ("2." ardından "3)") ve madde işaretinden sonraki numara zaten yeni liste başlatır.
  function numaraBaglantisi(isaret, duzey, ctx) {
    const numarali = /^\d/.test(isaret), yeniListe = duzey > ctx.listeDuzeyi;
    const siradaki = yeniListe ? '' : ctx.siradakiIsaretler[duzey];
    ctx.siradakiIsaretler[duzey] = numarali ? `${parseInt(isaret, 10) + 1}${isaret.slice(-1)}` : '';
    if (!numarali) return { ayri: false, ayrac: false };
    const ayrac = !!siradaki && siradaki !== isaret && siradaki.slice(-1) === isaret.slice(-1);
    // 1'den başlamayan iç liste, üst maddenin paragrafını boş satır olmadan bölemez; numara üst maddenin metnine karışırdı.
    return { ayri: ayrac || (duzey > 0 && yeniListe && parseInt(isaret, 10) !== 1), ayrac };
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
    const isaret = listeIsareti(p.liste, ctx);
    // Hücrede madde tek satırda kalır; liste kurmaz, gövdedeki listenin durumunu değiştirmez.
    if (ctx.hucreDerinlik) return `${isaret} ${icerik}`;
    // Düzey önceki maddenin bir altını geçmez: üst maddesi olmayan girintili madde 4+ boşlukla kod bloğuna düşerdi.
    const listeDuzeyi = ctx.satirIci ? 0 : Math.min(Math.max(Number(p.liste.duzey) || 0, 0), LISTE_MAKS_DERINLIK, ctx.listeDuzeyi + 1);
    const girinti = ' '.repeat(ctx.listeGirintileri.slice(0, listeDuzeyi).reduce((n, g) => n + g, 0));
    const { ayri, ayrac } = numaraBaglantisi(isaret, listeDuzeyi, ctx);
    ctx.ayriMadde = ayri;
    ctx.listeDuzeyi = listeDuzeyi;
    ctx.listeGirintileri[listeDuzeyi] = Math.max(LISTE_GIRINTI, isaret.startsWith('-') ? 0 : isaret.length + 1);
    return `${ayrac ? `${girinti}${LISTE_AYRACI}\n\n` : ''}${girinti}${isaret} ${icerik}`;
  }

  // Hücre içeriği tek satıra iner; | kaçırılır. İçteki tablo hücre metinlerine düzleşir. İç içe hücre ham metin
  // döner: boşluk sıkıştırma ve | kaçışı en dıştaki hücrede bir kez yapılır (her düzeyde yinelemek kaçışı katlayıp
  // iç içe tablolarda çıktıyı düzey sayısı kadar büyütüyordu).
  function hucreMetni(hucre, ctx) {
    if (!hucre) return '';
    const onceki = ctx.satirIci;
    ctx.satirIci = true;
    ctx.hucreDerinlik++;
    try {
      const ham = (Array.isArray(hucre.bloklar) ? hucre.bloklar : []).map(b => blokYaz(b, ctx)).filter(Boolean).join(' ');
      return ctx.hucreDerinlik > 1 ? ham : ham.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
    } finally { ctx.hucreDerinlik--; ctx.satirIci = onceki; }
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
    // colSpan modelin sütun sayısı içinde açılır; rowSpan yüzünden o sayıyı aşan hücre yine yazılır (görüntüleyici ve
    // PDF de yazar). Satır, kötü niyetli girdiye karşı hiçbir durumda SUTUN_SINIRI'ni aşmaz.
    const sutun = Math.min(SUTUN_SINIRI, Math.max(1, Math.trunc(Number(t.sutun)) || SUTUN_SINIRI));
    // 1. geçiş yalnız sayılarla yerleşimi kurar (hücre → sütun, satır genişliği); hücre metni burada üretilmez.
    const kalan = [];   // sütun → üstteki rowSpan'in daha kaplayacağı satır sayısı
    const yerlesim = satirlar.map(satir => {
      const hucreler = [];
      let k = 0;
      const atla = () => { while (k < SUTUN_SINIRI && kalan[k] > 0) { kalan[k]--; k++; } };
      for (const h of Array.isArray(satir) ? satir : []) {
        atla();
        if (k >= SUTUN_SINIRI) { ctx.uyar('BELGE_KESILDI'); break; }
        const csHam = Math.max(1, Number(h && h.cs) || 1), rs = Math.max(1, Number(h && h.rs) || 1);
        if (csHam > 1 || rs > 1) ctx.uyar('BIRLESIK_HUCRE_BOLUNDU');
        const cs = Math.min(csHam, Math.max(1, sutun - k), SUTUN_SINIRI - k);
        hucreler.push([h, k]);
        if (rs > 1) for (let i = 0; i < cs; i++) kalan[k + i] = rs - 1;
        k += cs;
      }
      atla();
      for (let i = k; i < kalan.length; i++) if (kalan[i] > 0) kalan[i]--;
      return { hucreler, genislik: k };
    });
    const genislik = Math.min(SUTUN_SINIRI, yerlesim.reduce((m, y) => Math.max(m, y.genislik), 0));
    if (!genislik) return '';
    const satir = hucreler => {
      const s = Array(genislik).fill('');
      for (const [h, k] of hucreler) s[k] = hucreMetni(h, ctx);
      return `| ${s.join(' | ')} |`;
    };
    // 2. geçiş: satırlar bütçe yettikçe, tam satır olarak yazılır ve burada harcanır (bloklariYaz yeniden saymaz);
    // bütçe bitince kalan hücrelerin metni üretilmez. Başlık ve ayraç sığmazsa tablo hiç yazılmaz.
    const out = [];
    for (const s of [satir(yerlesim[0].hucreler), `| ${Array(genislik).fill('---').join(' | ')} |`]) {
      if (!ctx.harca(s.length + 1)) return '';
      out.push(s);
    }
    for (let i = 1; i < yerlesim.length; i++) {
      const s = satir(yerlesim[i].hucreler);
      if (!ctx.harca(s.length + 1)) break;
      out.push(s);
    }
    return out.join('\n');
  }

  function blokYaz(b, ctx) {
    if (!b) return '';
    if (b.t === 'p') return paragrafYaz(b, ctx);
    if (b.t === 'tablo') return tabloYaz(b, ctx);
    if (b.t === 'resim') { ctx.uyar('GORSEL_ATLANDI'); return GORSEL; }
    return '';
  }

  // Bütçeye sığmayan metin kalan bütçe kadar, varsa son tam satırında kesilir; sonda eşi kalmayan kaçış işareti atılır.
  function kirp(metin, ctx) {
    let out = metin.slice(0, ctx.kalan);
    const satirSonu = out.lastIndexOf('\n');
    if (satirSonu > 0) out = out.slice(0, satirSonu);
    if (/(^|[^\\])(\\\\)*\\$/.test(out)) out = out.slice(0, -1);
    ctx.kalan = 0;
    ctx.kesildi = true;
    return out;
  }

  // Ardışık liste maddeleri tek satır sonuyla birleşir; yoksa GFM listeyi gevşek sayar, her maddeyi paragrafa sarar.
  function bloklariYaz(bloklar, ctx, parcalar) {
    // Liste sayfa sonunda, üst/alt bilgide ve yazılan liste dışı her blokta biter.
    ctx.listeDuzeyi = -1;
    for (const b of Array.isArray(bloklar) ? bloklar : []) {
      // Bloklar arası ayraç (en çok 2 karakter) önceden ayrılır; bloğun kendi harcadığı (tablo satırları) yeniden sayılmaz.
      if (!ctx.harca(2)) break;
      const once = ctx.kalan;
      const liste = !!(b && b.t === 'p' && b.liste);
      let metin = blokYaz(b, ctx);
      // Yazılmayan boş paragraf listeyi bitirmez: maddeler çıktıda yine tek liste olarak birleşir.
      if (!liste && metin) ctx.listeDuzeyi = -1;
      if (metin && !ctx.kesildi && !ctx.harca(Math.max(0, metin.length - (once - ctx.kalan)))) metin = kirp(metin, ctx);
      if (metin) parcalar.push({ metin, liste, ayri: liste && ctx.ayriMadde });
      if (ctx.kesildi) break;
    }
    ctx.listeDuzeyi = -1;
  }

  function birlestir(parcalar) {
    let out = '';
    parcalar.forEach((p, i) => { out += i === 0 ? p.metin : (p.liste && !p.ayri && parcalar[i - 1].liste ? '\n' : '\n\n') + p.metin; });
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
    if (!govde) return '';
    // Alıntı öneki (başlık ve satır başına "> ") da bütçeden düşer; sığmazsa alıntı son tam satırında kesilir.
    const alinti = `> **${etiket}:** ${govde.split('\n').join('\n> ')}`;
    const ek = alinti.length - govde.length;
    if (ctx.harca(ek)) return alinti;
    ctx.kalan += govde.length;
    return kirp(alinti, ctx);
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
      if (ctx.kesildi) break;
      // Sayfa sonu yatay çizgi olur; boş bölümler tek çizgiye iner, gövdenin başında ve sonunda çizgi yazılmaz.
      if (parcalar.length > govdeBasi && parcalar[parcalar.length - 1].metin !== SAYFA_SONU) {
        if (!ctx.harca(SAYFA_SONU.length + 2)) break;
        parcalar.push({ metin: SAYFA_SONU, liste: false });
      }
      bloklariYaz(bolum, ctx, parcalar);
    }
    while (parcalar.length > govdeBasi && parcalar[parcalar.length - 1].metin === SAYFA_SONU) parcalar.pop();
    const alt = ekBilgiYaz(model && model.alt, 'Alt bilgi', ctx);
    if (alt) parcalar.push({ metin: alt, liste: false });
    if ((model && model.kesildi) || ctx.kesildi) ctx.uyar('BELGE_KESILDI');
    const markdown = birlestir(parcalar).trim();
    return { markdown: markdown ? markdown + '\n' : '', uyarilar: ctx.uyarilar() };
  }

  globalThis.UHD.udfMarkdown = Object.freeze({ donustur, ILETI });
})();
