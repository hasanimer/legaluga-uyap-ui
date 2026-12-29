'use strict';
/* global module */
// Karar künyesi ayıklayıcı: açılmış evrakın düz metnindeki Yargıtay, Danıştay, Anayasa Mahkemesi ve bölge adliye
// mahkemesi künyelerini yerelde bulur. DOM'a, ağa ve depolamaya dokunmaz; metin ve künye günlüğe yazılmaz.
// Dışarı yalnız disaAktar() alanları çıkar ve yalnız adres() ile kullanıcının tıkladığı bağlantının #k= parçasında taşınır.
// bul() ve ayikla() dizi döndürür. Dizinin sayılmayan `kesildi` özelliği, girdi SINIR.karakter sınırında kesildiği için
// listenin eksik olabileceğini bildirir (JSON'a ve yaymaya girmez; her zaman true/false tanımlıdır).
(() => {
  'use strict';
  if (globalThis.UHDKunye) return;   // arka plan içerik betiklerini yeniden yükleyebilir
  const SINIR = Object.freeze({ karakter: 2 * 1024 * 1024, secim: 300, adres: 10 });
  const ADRES_UZUNLUK = 4096;        // sunucu daha uzun #k= değerini reddeder
  // Katlanmış metinde en çok: mahkeme ile numara arası, aynı mahkemenin ardışık iki künyesi arası,
  // bölge mahkemesi adı ile ardından gelen çıplak daire ("… BAM'ın kapatılan 3. HD") arası.
  const PENCERE = 120, ZINCIR = 60, BAGLAM = 60;

  // ---- Katlama: her UTF-16 birimi en çok bir karaktere iner; konum[] ile özgün metindeki yeri korunur.
  const OZEL = { 'ı': 'i', '’': "'", '‘': "'", '´': "'", 'ʼ': "'", '′': "'", '“': '"', '”': '"', '„': '"', '«': '"', '»': '"' };
  const onbellek = new Map();
  // -1 boşluk, 0 atlanır (birleşik işaret, sıfır genişlikli karakter, yumuşak tire), 126 (~) tanınmayan işaret.
  function katlaKod(ch) {
    let k = onbellek.get(ch);
    if (k !== undefined) return k;
    if (/\s|[\u0080-\u009f]/.test(ch)) k = -1;
    else if (/[\u0300-\u036f\u00ad\u200b-\u200d\u2060]/.test(ch)) k = 0;
    else if (/[\u2010-\u2015\u2212]/.test(ch)) k = 45;
    else {
      let c = ch.toLocaleLowerCase('tr-TR');
      c = OZEL[c] || c;
      if (c.length !== 1 || c.charCodeAt(0) > 127) c = (OZEL[c] || c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')).toLowerCase();
      k = c.length === 1 && c.charCodeAt(0) < 128 ? c.charCodeAt(0) : 126;
      if (k <= 32) k = -1;
    }
    onbellek.set(ch, k);
    return k;
  }
  const harf = c => c >= 97 && c <= 122;
  // Büyük/küçük harf denetimi yerel ayarla yavaştır; karakter başına bir kez hesaplanır.
  const harfDurumu = new Map();
  function durum(ch) {
    let d = harfDurumu.get(ch);
    if (d === undefined) {
      d = ch !== ch.toLocaleUpperCase('tr-TR') ? 1 : ch !== ch.toLocaleLowerCase('tr-TR') ? 2 : 0;
      harfDurumu.set(ch, d);
    }
    return d;
  }
  const kucuk = ch => !!ch && durum(ch) === 1;
  const buyuk = ch => !!ch && durum(ch) === 2;

  // Küçük harfe, Türkçe harfleri ASCII'ye katlar; boşlukları teke indirir (iki satır sonu paragraf: \n),
  // satır sonundaki hece tiresini ("Dai-\nresi") birleştirir. konum[j], katlanmış j. karakterin özgün yeridir.
  function hazirla(metin) {
    const n = metin.length, kod = new Uint16Array(n), konum = new Uint32Array(n + 1);
    let j = 0, bosluk = -1, satir = 0, yumusak = false;
    for (let i = 0; i < n; i++) {
      const c = metin.charCodeAt(i);
      const k = c < 128 ? (c <= 32 || c === 127 ? -1 : c >= 65 && c <= 90 ? c + 32 : c === 96 ? 39 : c) : katlaKod(metin[i]);
      if (k === -1) {
        if (bosluk < 0) { bosluk = i; satir = 0; }
        if (c === 10 || c === 0x2028 || c === 0x2029 || (c === 13 && metin.charCodeAt(i + 1) !== 10)) satir++;
        continue;
      }
      if (k === 0) { if (c === 0xad) yumusak = true; continue; }
      if (bosluk >= 0) {
        let bitisik = false;
        if (satir && j > 1 && kucuk(metin[i]) && harf(k)) {
          if (kod[j - 1] === 45 && harf(kod[j - 2]) && kucuk(metin[konum[j - 2]])) { j--; bitisik = true; }
          else if (yumusak && harf(kod[j - 1]) && kucuk(metin[konum[j - 1]])) bitisik = true;
        }
        if (!bitisik && j) { kod[j] = satir > 1 ? 10 : 32; konum[j++] = bosluk; }
        bosluk = -1;
      }
      yumusak = false;
      kod[j] = k; konum[j++] = i;
    }
    konum[j] = n;
    let duz = '';
    for (let a = 0; a < j; a += 8192) duz += String.fromCharCode.apply(null, kod.subarray(a, Math.min(j, a + 8192)));
    return { duz, konum };
  }

  // ---- Dilbilgisi (katlanmış metin üzerinde). Düzenli ifadeler iç içe belirsiz tekrar içermez; süre doğrusaldır.
  const S = '(?![a-z0-9])';                                   // sözcük sonu
  const EK = "[a-z]{0,8}(?:'[a-z]{1,8})?";                    // Dairesi'nin, Dairesince, Kurulunun
  const KEK = "(?:'[a-z]{1,8})?";                             // HD'nin
  const SIRA = '(?:(?:(?:on|yirmi) ?)?(?:birinci|ikinci|ucuncu|dorduncu|besinci|altinci|yedinci|sekizinci|dokuzuncu)|onuncu|yirminci)';
  const NO = `\\d{1,2}(?: ?\\.|'? ?(?:inci|nci|uncu|ncu)${S})`;   // 3. · 3'üncü · 6 ncı
  const KAP = '(?:\\(kapatilan\\) )?';
  const YP = `(?:yargitay ${KAP}|yarg\\. ?|y\\. ?)`;
  const DP = `(?:danistay ${KAP}|dan\\. ?|d\\. ?)`;
  const kis = harfler => harfler.split('').join('\\.? ?') + `\\.?${S}${KEK}`;   // HGK, H.G.K., H. G. K.
  // Numaradan önce gelebilen karar tarihi ve esas etiketi: "12.03.2021 tarihli ve 2021/3 …", "Esas No: 2021/3 …".
  const TARIH_ON = '\\d{1,2}[./]\\d{1,2}[./]\\d{4}(?: (?:gun|tarihli|tarih))? ?,? ?(?:ve )?';
  const ESAS_ON = '(?:(?:esas(?: (?:no(?:su)?|numarasi|sayisi))?|e\\.?(?: ?no)?)\\.? ?:? ?)?(?:19|20)\\d{2} ?/';
  const NUMARA_ON = `(?:${TARIH_ON})?${ESAS_ON}`;
  // Sıra önemlidir: aynı yerde başlayan seçeneklerden ilk eşleşen alınır.
  const ANMA = [
    ['ibk', `${YP}?(?:ictiha(?:di|tlari|t) birlestirme (?:buyuk |hukuk |ceza )?genel kurulu${EK}|y?${kis('ibbgk')}|y?${kis('ibgk')}|y?${kis('ibk')})`],
    ['hgk', `${YP}?(?:hukuk genel kurulu${EK}|y?${kis('hgk')})`],
    ['cgk', `${YP}?(?:ceza genel kurulu${EK}|y?${kis('cgk')})`],
    ['hdbk', `${YP}?(?:hukuk daireleri baskanlar kurulu${EK}|y?${kis('hdbk')})`],
    ['cdbk', `${YP}?(?:ceza daireleri baskanlar kurulu${EK}|y?${kis('cdbk')})`],
    ['bgk', `${YP}?buyuk genel kurul${EK}`],
    ['dibk', `(?:danistay ${KAP}ictiha(?:tlari|di|t) birlestirme kurulu${EK}|ictihatlari birlestirme kurulu${EK}|danistay ${kis('ibk')}|${kis('dibk')})`],
    ['iddk', `${DP}?(?:ida(?:ri|re) dava daireleri (?:genel )?kurulu${EK}|${kis('iddk')})`],
    ['vddk', `${DP}?(?:vergi dava daireleri (?:genel )?kurulu${EK}|${kis('vddk')})`],
    ['dd', `(?:danistay ${KAP}(?:${NO}|${SIRA})|(?:d|dan)\\. ?\\d{1,2} ?\\.) ?d(?:aire(?:si)?${EK}|\\.?${S}${KEK})`],
    ['bim', `(?:bolge idare mahkemesi${EK}|${kis('bim')})(?: ${KAP}(?:(?:${NO}|${SIRA}) ?)?(?:ida(?:ri|re)|vergi) dava daire(?:si|leri (?:genel )?kurulu)${EK}| (?:${kis('iddk')}|${kis('vddk')}))?`],
    ['bam', `(?:[a-z]+${KEK} )?(?:bolge adliye mahkemesi${EK}|bam${S}${KEK})(?: ${KAP}(?:${NO}|${SIRA}) ?(?:(?:hukuk|ceza) dairesi${EK}|[hc]\\.? ?d\\.?${S}${KEK}))?`],
    ['yd', `(?:${YP}|y(?=\\d))?(?:(?:${NO}|${SIRA}) ?(?:hukuk|ceza) dairesi${EK}|\\d{1,2} ?\\.? ?[hc]\\.? ?d\\.?${S}${KEK})`],
    ['aym', `(?:t\\.? ?c\\.? )?(?:anayasa mahkemesi${EK}|aym${S}${KEK})`],
    // Başka bir yargı yeri: aradaki numaralar onundur; önceki Yargıtay/Danıştay anmasıyla eşleştirilmez.
    // Adı anılmadan çekimli yazılan mahkeme ("mahkemece", "yerel mahkemenin", "Mahkemenizin") de yalnız numaranın hemen
    // önündeyken böyledir; "Dairesi'nin, mahkemece verilen karara ilişkin … E." atfında numara dairenindir.
    ['engel', `[a-z]*(?:(?:mahkemesi|mahkemeleri|mudurlugu|savciligi|hakimligi|noterligi|icra dairesi|hakem heyeti|baskanligi'?n[ae])${EK}|` +
      `mahkeme(?:ce|nin|niz|miz)${EK}(?= ?(?:(?:esas(?: (?:no(?:su)?|numarasi|sayisi))?|e\\.?(?: ?no)?)\\.? ?:? ?)?(?:19|20)\\d{2} ?/))`],
    // Denetlenen alt derece kararı: "yerel mahkeme kararı (2021/100 E. …)", "istinaf dairesinin 12.03.2021 tarihli ve 2021/3 E. …".
    // Engel değildir: yalnız hemen ardındaki numara alt derecenindir (altDereceNumarasi), sonrakiler yine dairenindir.
    ['alt', `(?:istinaf daire(?:si|sinin|since)|(?:yerel mahkeme|ilk derece(?: mahkeme)?) kararinin)(?= ?\\(? ?${NUMARA_ON})|` +
      `(?:yerel mahkeme|ilk derece(?: mahkeme)?|istinaf(?: dairesi)?) karar${EK}(?= ?[(:] ?${NUMARA_ON})|` +
      // Yalın "mahkeme 2021/100 E." ve araya karar tarihi giren "Mahkememizin 12.03.2021 tarihli ve 2021/100 E." (mahkemeninMi).
      `ilk derece(?= ?\\(? ?${NUMARA_ON})|(?:(?:yuksek|yuce|ust|yerel|ilk derece) )?mahkeme(?:(?= ?\\(? ?${NUMARA_ON})|(?:ce|nin|niz|miz)${EK}(?= ?\\(? ?${TARIH_ON}${ESAS_ON}))`]
  ];
  // Yönelme eki ("Dairesine", "Daire'ye", "Kuruluna", "HGK'ya", "BAŞKANLIĞI'NA") dilekçenin gönderildiği yeri gösterir;
  // ardındaki "ESAS NO … KARAR NO …" alt mahkemenin dosyasıdır, künye değildir. AYM'ye "yapılan başvuru" bundan ayrıktır;
  // "Dairesine ait", "HD'ye göre" de atfın kendisidir.
  const YONELME = /(?:(?:si|su|lu)'?n|'?y|kurul'?)[ae]$/;
  // Bağlaç yalnız hemen ardından numara gelirse atıftır: "Dairesine ait olduğundan", "ait görülmekle" görevi anlatır.
  const ATIF_BAGLACI = new RegExp(`^ (?:ait|gore|nazaran|atfen|binaen|dayanarak) ${NUMARA_ON}`);
  const ANMA_RE = new RegExp(`(?<![a-z0-9])(?:${ANMA.map(([, kaynak]) => `(${kaynak})`).join('|')})`, 'g');
  const NUM = '((?:19|20)\\d{2} ?/ ?(?:\\d{1,2}-)?\\d{1,7})(?!\\.?[0-9])';   // "2010/ 21.01.2010" sıra numarası değildir
  const E_ON = '(?:esas(?: (?:no(?:su)?|numarasi|sayisi))?|e\\.?(?: ?no)?)\\.? ?:? ?';
  const K_ON = '(?:karar(?: (?:no(?:su)?|numarasi|sayisi))?|k\\.?(?: ?no)?)\\.? ?:? ?';
  const E_SON = ` ?(?:esas|e)${S}\\.?`, K_SON = ` ?(?:karar|k)${S}\\.?`;
  const ARA = ' ?(?:[,;/-] ?)?(?:(?:ve|ile) )?';   // "E./K.", "E. - K.", "E. ve K."
  // Tam E./K. çifti önce denenir. 1-2: etiket sonda · 3-4: etiket önde · 5-6: AYM başvurusu · 7-8: yalnız esas.
  const GRUP_RE = new RegExp(`(?<![a-z0-9])(?:${NUM}${E_SON}${ARA}${NUM}${K_SON}|${E_ON}${NUM}${ARA}${K_ON}${NUM}|` +
    `(?:b\\.? ?no|basvuru (?:no|numarasi))\\.? ?:? ?${NUM}|${NUM} (?:basvuru numarali|numarali basvuru|sayili basvuru)|` +
    `${NUM}${E_SON}|${E_ON}${NUM}(?![a-z0-9/-]))`, 'g');
  // Hukuk Genel Kurulu esasında dosyanın önceki dairesi ayraçla yazılabilir: "2017/(19)11-944".
  const AYRACLI_GRUP_RE = new RegExp(GRUP_RE.source.replaceAll('\\d{1,2}-', '(?:\\(\\d{1,2}\\) ?)?\\d{1,2}-'), 'g');
  // Bozuk veya sınırda kesilmiş karar numarası, tek esaslı bir atfa indirgenmez. Bakış sınırlıdır; başka atfın K.'sine uzanmaz.
  const EKSIK_KARAR = new RegExp(`^${ARA}(?:${K_ON}(?![a-z])|[0-9]{4} ?/ ?[^,;()\\n]{1,30}${K_SON})`);
  // "E. sayılı dosyası", "esas sırasına kayıtlı" görülen dosyayı anlatır; karar atfı değildir.
  const DOSYA_ESASI = /^[ )"'.,:;-]{0,8}(?:(?:sayili|numarali|nolu|no'?lu|esas(?: (?:numarasi|sayisi|no))?|ile|olarak) ){0,3}(?:dava )?(?:dosya[a-z]*|dava[a-z]*|sira[a-z]*|kayd[a-z]*|kayit[a-z]*|derdest[a-z]*|gorulmekte)(?![a-z])/;
  const DOSYA_ON = /(?:^| )dosya(?: (?:no|numarasi))? ?[:.]? ?$/;
  const TARIH = '(?<![0-9])(?<![0-9][./])(\\d{1,2})[./](\\d{1,2})[./](\\d{4})(?![0-9])';
  const TARIH_RE = new RegExp(TARIH, 'g');
  // Numara ile tarih arasında en çok üç bağlayıcı. Nokta yalnız kısaltmadan (K.T., T.) sonra geçer; "kararı. 12.05.2011"
  // yeni cümledir. "kararı ve/ile <tarih>" başka bir belgeyi, "<tarih> tarihinde" başka bir olayı (tebliğ) anlatır;
  // "tarihinde verilen/verdiği" ise kararın kendi tarihidir; araya oylama zarfı ("oybirliğiyle", "oy çokluğu ile") girebilir.
  const T_ARA = '[ ,;:()-]{0,4}';
  const OYLAMA = '(?: oy ?(?:birligi(?:yle| ile)|coklugu(?:yla| ile)))?';
  const SONRA_TARIH_RE = new RegExp(`^(?:${T_ARA}(?:(?:kararlari|karari|ilami)(?![a-z])(?!${T_ARA}(?:ve|ile)(?![a-z]))|` +
    `(?:sayili|ve|ile|tarihli|tarihinde|tarihi|tarih|karar tarihi)(?![a-z])|(?:k\\.? ?t|t)(?![a-z])\\.?)){0,3}${T_ARA}${TARIH}(?! tarihinde(?![a-z])(?!${OYLAMA} (?:veril|verdi|karar)))`);
  const SIRA_RE = new RegExp(`(\\d{1,2})|(${SIRA})`);
  const BIRLER = { birinci: 1, ikinci: 2, ucuncu: 3, dorduncu: 4, besinci: 5, altinci: 6, yedinci: 7, sekizinci: 8, dokuzuncu: 9 };
  const KISALTMA = new Set(['yarg', 'prof', 'mahk']);   // nokta ve büyük harfle sürse de cümle sonu sayılmaz
  const BAM_ILLERI = new Map([['adana', 'Adana'], ['ankara', 'Ankara'], ['antalya', 'Antalya'], ['bursa', 'Bursa'], ['denizli', 'Denizli'],
    ['diyarbakir', 'Diyarbakır'], ['erzurum', 'Erzurum'], ['gaziantep', 'Gaziantep'], ['istanbul', 'İstanbul'], ['izmir', 'İzmir'],
    ['kayseri', 'Kayseri'], ['konya', 'Konya'], ['sakarya', 'Sakarya'], ['samsun', 'Samsun'], ['tekirdag', 'Tekirdağ'], ['trabzon', 'Trabzon'], ['van', 'Van']]);
  const KURUL = {
    ibk: ['YARGITAY', 'İçtihadı Birleştirme Büyük Genel Kurulu'], hgk: ['YARGITAY', 'Hukuk Genel Kurulu'], cgk: ['YARGITAY', 'Ceza Genel Kurulu'],
    hdbk: ['YARGITAY', 'Hukuk Daireleri Başkanlar Kurulu'], cdbk: ['YARGITAY', 'Ceza Daireleri Başkanlar Kurulu'], bgk: ['YARGITAY', 'Büyük Genel Kurul'],
    dibk: ['DANISTAY', 'İçtihatları Birleştirme Kurulu'], iddk: ['DANISTAY', 'İdari Dava Daireleri Kurulu'], vddk: ['DANISTAY', 'Vergi Dava Daireleri Kurulu']
  };

  // Daire numarası rakamla ("3.") ya da yazıyla ("Üçüncü", "On İkinci") yazılabilir; dönüş { no, son }.
  function daireNo(yazi) {
    const m = SIRA_RE.exec(yazi);
    if (!m) return null;
    let no;
    if (m[1]) no = Number(m[1]);
    else {
      let s = m[2].replace(/ /g, '');
      if (s === 'onuncu') no = 10;
      else if (s === 'yirminci') no = 20;
      else {
        no = 0;
        if (s.startsWith('yirmi')) { no = 20; s = s.slice(5); } else if (s.startsWith('on')) { no = 10; s = s.slice(2); }
        no += BIRLER[s];
      }
    }
    return { no, son: m.index + m[0].length };
  }
  const cezaMi = kalan => /ceza|(?:^|[^a-z])c\.? ?d(?![a-z])/.test(kalan);

  // Eşleşen anma metnini yargı yerine çevirir. engel: bu anmadan sonraki numaralar künye sayılmaz.
  function anmaCoz(tur, yazi) {
    if (KURUL[tur]) {
      const a = { mahkeme: KURUL[tur][0], daire: KURUL[tur][1] };
      if ((tur === 'iddk' || tur === 'vddk') && !/^(?:danistay|dan\.|d\.)/.test(yazi)) a.ciplak = true;
      return a;
    }
    if (tur === 'aym') return { mahkeme: 'AYM' };
    if (tur === 'engel') return { engel: true };
    if (tur === 'alt') return { alt: true };
    if (tur === 'bim') return { engel: true, baglam: 'bim' };
    if (tur === 'bam') {
      const kelime = /^([a-z]+)(?:'[a-z]+)? (?:bolge|bam)/.exec(yazi);
      const il = kelime ? BAM_ILLERI.get(kelime[1]) : undefined;
      const d = daireNo(yazi.slice(kelime ? kelime[0].length : 0));
      if (!il || !d) return { engel: true, baglam: 'bam', il };
      const kalan = yazi.slice((kelime ? kelime[0].length : 0) + d.son);
      return { mahkeme: 'BAM', il, daire: `${d.no}. ${cezaMi(kalan) ? 'Ceza' : 'Hukuk'} Dairesi`, no: d.no, baglam: 'bam' };
    }
    const d = daireNo(yazi);
    if (!d) return { engel: true };
    if (tur === 'dd') return { mahkeme: 'DANISTAY', daire: `${d.no}. Daire`, no: d.no };
    const a = { mahkeme: 'YARGITAY', daire: `${d.no}. ${cezaMi(yazi.slice(d.son)) ? 'Ceza' : 'Hukuk'} Dairesi`, no: d.no };
    if (!/^(?:yargitay|yarg\.|y\.|y\d)/.test(yazi)) a.ciplak = true;
    return a;
  }
  function olmayanDaire(a) {
    if (a.no === undefined) return false;
    if (a.no === 0) return true;
    return a.mahkeme === 'YARGITAY' ? a.no > 23 : a.mahkeme === 'DANISTAY' ? a.no > 17 : false;
  }

  // Katlanmış [a, b) aralığında cümle ya da paragraf bitiyor mu? Kısaltma noktaları (E., HD., Y., 3.) bitiş sayılmaz.
  function cumleSonu(duz, konum, metin, a, b) {
    for (let i = a; i < b; i++) {
      const c = duz.charCodeAt(i);
      if (c === 10 || c === 33 || c === 63) return true;
      if (c !== 46 || duz.charCodeAt(i + 1) !== 32 || i + 2 >= b || !harf(duz.charCodeAt(i + 2)) || !buyuk(metin[konum[i + 2]])) continue;
      let w = i;
      while (w > 0 && harf(duz.charCodeAt(w - 1))) w--;
      if (i - w > 3 && !KISALTMA.has(duz.slice(w, i))) return true;
    }
    return false;
  }

  function anmalariBul(duz, konum, metin) {
    const anmalar = [], altlar = [];
    ANMA_RE.lastIndex = 0;
    for (let m; (m = ANMA_RE.exec(duz));) {
      let t = 1;
      while (m[t] === undefined) t++;
      const a = anmaCoz(ANMA[t - 1][0], m[0]);
      a.b = m.index; a.s = m.index + m[0].length;
      if (a.alt) { a.istinaf = m[0].startsWith('istinaf'); a.mahkemeSozu = /mahkeme(?! ?karar)/.test(m[0]) ? m[0] : ''; altlar.push(a); continue; }
      if (a.mahkeme && a.mahkeme !== 'AYM' && YONELME.test(m[0]) && !ATIF_BAGLACI.test(duz.slice(a.s, a.s + 80))) a.engel = true;
      // "Bölge Adliye/İdare Mahkemesi ... 3. Hukuk Dairesi": yargı yeri belirtilmemiş daire o bağlama aittir.
      const p = anmalar[anmalar.length - 1];
      if (a.ciplak && p?.baglam && a.b - p.s <= BAGLAM && !cumleSonu(duz, konum, metin, p.s, a.b)) {
        if (p.baglam === 'bam' && p.il && a.mahkeme === 'YARGITAY' && a.no !== undefined) { a.mahkeme = 'BAM'; a.il = p.il; a.baglam = 'bam'; }
        else a.engel = true;
      }
      anmalar.push(a);
    }
    return { anmalar, altlar };
  }

  const numara = s => s.replace(/ /g, '').replace(/([/()-])0+(?=\d)/g, '$1');
  // Aynı karar "2017/(19)11-944" diye de "2017/11-944" diye de anılır; resmî kayıt ayraçsızdır. Ayraç yalnız yazımda kalır.
  const ayracsiz = esasNo => esasNo.replace(/\(\d{1,2}\)/, '');
  function tarihOku(g, a, y) {
    const gun = Number(g), ay = Number(a), yil = Number(y);
    const d = new Date(Date.UTC(yil, ay - 1, gun));
    if (yil < 1900 || yil > 2100 || d.getUTCFullYear() !== yil || d.getUTCMonth() !== ay - 1 || d.getUTCDate() !== gun) return null;
    return `${y}-${String(ay).padStart(2, '0')}-${String(gun).padStart(2, '0')}`;
  }
  // Mahkeme ile numara arasındaki son tarih ("…'nin 21.01.2010 tarihli, 2010/119 E. …").
  function oncekiTarih(duz, a, b) {
    if (b <= a) return null;
    const parca = duz.slice(a, b);
    let son = null;
    TARIH_RE.lastIndex = 0;
    for (let m; (m = TARIH_RE.exec(parca));) son = { b: a + m.index, s: a + m.index + m[0].length, iso: tarihOku(m[1], m[2], m[3]) };
    return son;
  }
  // Numaradan hemen sonra gelen tarih ("…K., T. 21.01.2010", "…K. sayılı ve 21.01.2010 tarihli").
  function sonrakiTarih(duz, s) {
    const m = SONRA_TARIH_RE.exec(duz.slice(s, s + 80));
    if (!m) return null;
    const uzunluk = m[1].length + m[2].length + m[3].length + 2;
    return { b: s + m[0].length - uzunluk, s: s + m[0].length, iso: tarihOku(m[1], m[2], m[3]) };
  }

  // Alan sırası sabittir: mahkeme, daire, il?, esasNo, kararNo, tarih?, hatali?, bas, son, ham, anahtar, sayi?
  function kunyeKur(alan, bas, son, ham) {
    const k = { mahkeme: alan.mahkeme, daire: alan.daire };
    if (alan.il) k.il = alan.il;
    k.esasNo = alan.esasNo; k.kararNo = alan.kararNo;
    if (alan.tarih) k.tarih = alan.tarih;
    if (alan.hatali) k.hatali = alan.hatali;
    k.bas = bas; k.son = son; k.ham = ham;
    k.anahtar = [k.mahkeme, k.daire, k.il || '', ayracsiz(k.esasNo), k.kararNo || ''].join('|');
    if (alan.sayi !== undefined) k.sayi = alan.sayi;
    return k;
  }

  // Numara, hemen önünde anılan alt derece kararının mı? Bölge mahkemesinin "istinaf kararı (…)" kendi kararıdır; ayraçtaki
  // "… sayılı ilamıyla", "… sayılı kararıyla" da denetleyen dairenindir.
  const DENETLEYENIN = /^ ?sayili (?:ilam|karariyla|karari ile)/;
  // Adı anılmadan yazılan mahkemenin ("mahkemece 15.03.2020 tarihli ve 2019/1 E. …") önündeki numara kimin?
  // - "Yüksek/Yüce Mahkeme" yalnız bölge adliye mahkemesinden sonra başka yargı yeridir (Yargıtay); "Üst Mahkeme" hep anılan yargı
  //   yeridir. Anayasa Mahkemesinden sonra yalın "Mahkeme" de odur. "Mahkemenize" kararın sunulduğu yerdir.
  // - Tamlayan ("Mahkememizin … sayılı kararı") sahibi söyler; bozma, onama ve kaldırma kararı, adıyla yazılan üst mahkeme kararı ve
  //   uyulan "ilama", "ilamda belirtilen" ayrıktır.
  // - Ötekilerde mahkeme cümlenin öznesidir: numara uyduğu, direndiği ya da değerlendirdiği üst mahkeme kararının da olabilir. "sayılı"
  //   yazılmışsa numara yalnız mahkemenin karar verdiği açıkça anlatılıyorsa onundur; tanınmayan yazımda anılan üst mahkemede kalır.
  const ARDI = "^[ )]{0,2}(?:(?:sayili|numarali|nolu|no'?lu) )?(?:ve )?(?:\\d{1,2}[./]\\d{1,2}[./]\\d{4} (?:gunlu|tarihli|tarih) )?";
  const USTUN_SOZU = '(?:duzelt[a-z]{1,8} )?(?:bozma|onama|kaldirma)(?![a-z]* (?:sonra|once|uzerine|uyma karar))';
  const DAIRE_ADI = "(?:\\d{1,2} ?\\.? ?(?:(?:hukuk |ceza )?daire|[hc]\\.? ?d(?![a-z]))|(?:hukuk|ceza) genel kurulu|ida(?:ri|re) dava daire|vergi dava daire|[hc]gk|iddk|vddk)[a-z']{0,10}";
  const USTUN_ADI = "(?:[a-z]{3,12} )?(?:yargitay|danistay|bam|bolge (?:adliye|idare) mahkemesi|istinaf|anayasa mahkemesi|aym)[a-z']{0,8}";
  const USTUN_KARARI = new RegExp(ARDI + '(?:(?:kismen|kismi|usulden|esastan|daire) ){0,2}' +
    '(?:' + USTUN_SOZU + '|(?:' + USTUN_ADI + '(?: ' + DAIRE_ADI + ')?|' + DAIRE_ADI + ') (?:' + USTUN_SOZU + '|ilam|karar))');
  const UYULAN = new RegExp(ARDI + '(?:(?:ilam|karar)a (?:karsi )?(?:uy|diren)|ilamda (?:belirtilen|isaret|gosterilen|aciklanan))');
  const SAYILI = /^[ )]{0,2}(?:sayili|numarali|nolu|no'?lu) |^ ilam/;
  const DEGIL = '(?![^.;]{0,30}(?:boz|onan|onam|kaldir|isaret|belirtilen|gosterilen|vurgulan))';
  const KENDI_KARARI = new RegExp(ARDI + '(?:direnme|hukum|(?:bozma|kaldirma|iade)[a-z]* (?:ilami |karari )?sonra[a-z]* (?:verilen |kurulan )?(?:karar|hukum)|' +
    '(?:ilam|karar)(?:i?yla|la|i? ile)(?![a-z])' + DEGIL + '|(?:(?:gerekceli|nihai|yeni|son|ilk|iptal|ret|red|kabul) )?karar(?:i|ini|lar[a-z]*)? (?:ver|tesis|kur|olustur|yaz|al(?:di|in)))');
  const KENDI_KARARINDA = new RegExp(ARDI + 'kararinda');
  function mahkemeninMi(soz, a, ardi) {
    if (/^ust |(?:niz|miz)e$/.test(soz)) return false;
    if (/^yu(?:ksek|ce) /.test(soz)) return a.mahkeme === 'BAM';
    if (a.mahkeme === 'AYM' && /^mahkeme(?:ce|nin)?$/.test(soz)) return false;
    if (USTUN_KARARI.test(ardi) || UYULAN.test(ardi)) return false;
    if (/[nz]in$/.test(soz) || !SAYILI.test(ardi)) return true;
    return KENDI_KARARI.test(ardi) || (!soz.endsWith('ce') && KENDI_KARARINDA.test(ardi));
  }
  function altDereceNumarasi(duz, alt, a, gb, gs) {
    if (!alt || /[0-9]{4} ?\//.test(duz.slice(alt.s, gb))) return false;
    if (alt.mahkemeSozu) return mahkemeninMi(alt.mahkemeSozu, a, duz.slice(gs, gs + 120));
    return !(alt.istinaf && /^(?:BAM|BIM)$/.test(a.mahkeme)) && !DENETLEYENIN.test(duz.slice(gs, gs + 24));
  }
  // Karar numarasının yılı karar tarihinin yılıdır; aradaki başka yılın tarihi (dilekçe, bozma) künyeye bağlanmaz. Numaradan sonra
  // gelen başka yılın tarihi de öndeki böyle elendiyse ya da hemen ardından başka numara geliyorsa ("… K. ve 15.03.2021 tarihli
  // 2021/5 E.") bu künyenin değildir.
  const SIRADAKI_RE = new RegExp(`^ (?:tarihli|gunlu) ?,? ?(?:ve )?${NUMARA_ON}`);
  const BITISIK_RE = /^ ?(?:tarihli|gunlu|tarih|gun|t\.)?[ ,]*(?:ve )?$/;   // "31.12.2019 tarihli ve E:2018/12, K:2020/4" tarihi yine kararındır
  function kararTarihi(duz, bas, gb, gs, kararNo) {
    const yabanci = t => !!t?.iso && !!kararNo && t.iso.slice(0, 4) !== kararNo.slice(0, 4);
    const on = oncekiTarih(duz, bas, gb);
    if (on && (!yabanci(on) || BITISIK_RE.test(duz.slice(on.s, gb)))) return { tarih: on, once: true };
    const son = sonrakiTarih(duz, gs);
    return { tarih: yabanci(son) && (on || SIRADAKI_RE.test(duz.slice(son.s, son.s + 60))) ? null : son, once: false };
  }

  function tara(metin, duz, konum, anmalar, altlar, kalip = GRUP_RE) {
    const kayitlar = [];
    let ai = -1, di = -1, sonAlt = -1, onceki = null, tuketilen = 0;
    kalip.lastIndex = 0;
    for (let g; (g = kalip.exec(duz));) {
      const gb = g.index, gs = gb + g[0].length;
      while (ai + 1 < anmalar.length && anmalar[ai + 1].s <= gb) ai++;
      while (di + 1 < altlar.length && altlar[di + 1].s <= gb) di++;
      const a = anmalar[ai], alt = di > sonAlt ? altlar[di] : null;
      sonAlt = di;
      const zincir = !!onceki && onceki.anma === a;
      const bas = zincir ? onceki.s : a?.s;
      const bireysel = g[5] || g[6];
      const tekEsas = g[7] || g[8];
      onceki = null;
      if (!a || a.engel || gb - bas > (zincir ? ZINCIR : PENCERE) || cumleSonu(duz, konum, metin, bas, gb)) continue;
      if (bireysel && a.mahkeme !== 'AYM') continue;
      if (tekEsas && (a.mahkeme === 'AYM' || (a.ciplak && a.mahkeme === 'YARGITAY') ||
        EKSIK_KARAR.test(duz.slice(gs, gs + 80)) || DOSYA_ESASI.test(duz.slice(gs, gs + 80)) || DOSYA_ON.test(duz.slice(bas, gb)))) continue;
      if (!bireysel && altDereceNumarasi(duz, alt, a, gb, gs)) { onceki = { anma: a, s: gs }; tuketilen = gs; continue; }
      const alan = { mahkeme: a.mahkeme, daire: a.daire, il: a.il };
      if (a.mahkeme === 'AYM') alan.daire = bireysel ? 'Bireysel başvuru' : 'Norm denetimi';
      alan.esasNo = numara(bireysel || g[1] || g[3] || tekEsas);
      alan.kararNo = bireysel || tekEsas ? null : numara(g[2] || g[4]);
      const { tarih, once } = kararTarihi(duz, Math.max(bas, tuketilen), gb, gs, alan.kararNo);
      const bitis = tarih && !once ? tarih.s : gs;
      if (tarih?.iso) alan.tarih = tarih.iso;
      if (olmayanDaire(a)) alan.hatali = 'olmayan_daire';
      else if (tarih && !tarih.iso) alan.hatali = 'gecersiz_tarih';
      // Zincirdeki ikinci künye ("… K. ve 2011/5 E., 2011/9 K.") yalnız kendi numarasını (ve tarihini) işaretler.
      const nb = zincir ? (once ? tarih.b : gb) : a.b;
      kayitlar.push({ ai, alan, nb, gb, gs, s: bitis, tarih });
      onceki = { anma: a, s: bitis };
      tuketilen = bitis;
    }
    return kayitlar;
  }

  // ---- Hukuk Genel Kurulunun ayraçlı esas numarası: "2017/(19)11-944 E., 2021/123 K.". Yayımlanan okuma (GRUP_RE) böyle numarayı tanımaz; metin
  // bir kez de onu tanıyan kalıpla taranır ve yalnız ayraçlı çiftler eklenir. Yayımlanan künyelerin mahkemesi, numaraları ve tarihi hiç
  // değişmez; yalnız ayraçlı künyeyi de içine alan yeri kendi numarasına (ve tarihine) daralır. Ayraçlı künyeye tarih yazılmaz: komşusunun olabilir.
  // Yazım yalnız Hukuk Genel Kurulunundur: adı sonda yazılan kararın numarası, önce anılan başka kurula bağlanmaz ("CGK ve … sayılı HGK kararı").
  // Bir anmanın ayraçlı çiftleri, numaraların sırası şaşmadan okunabiliyorsa eklenir (siraSaglam); kuşkuda hiçbiri eklenmez.
  const AYRACLI = /\/ ?\(\d{1,2}\) ?\d{1,2}-\d/, YIL = /(?:19|20)\d{2} ?\//;
  const ayracliMi = no => !!no && no.includes('(');
  // okunan: anmanın son ayraçlı çiftine dek ikinci okumadaki künyeleri, eskiler: aynı anmanın yayımlanan künyeleri.
  function siraSaglam(duz, a, okunan, eskiler) {
    let bas = a.s, ei = 0;
    for (const { alan, gb, gs } of okunan) {
      // Kararsız esas çiftleri kaydırabilir ("E, K E, K E" ile "E K, E K, E" aynı yazılır); karar davadan önce verilemez.
      if (!alan.kararNo || ayracliMi(alan.kararNo) || alan.kararNo.slice(0, 4) < alan.esasNo.slice(0, 4)) return false;
      if (YIL.test(duz.slice(bas, gb))) return false;   // arada okunmayan numara var
      // Yayımlanan okuma aynı numaraları başka çift olarak aldıysa sıra belirsizdir.
      if (eskiler[ei]?.gb < gs && eskiler[ei++].gb !== gb) return false;
      bas = gs;
    }
    return true;
  }
  function ayraclilariEkle(duz, anmalar, kayitlar, ikinci) {
    const sonuc = [];
    let ki = 0;
    for (let i = 0, j; i < ikinci.length; i = j) {
      const { ai } = ikinci[i], a = anmalar[ai];
      let son = i;
      for (j = i; ikinci[j]?.ai === ai; j++) if (ayracliMi(ikinci[j].alan.esasNo)) son = j + 1;
      if (son === i || a.daire !== 'Hukuk Genel Kurulu') continue;
      while (kayitlar[ki]?.ai < ai) sonuc.push(kayitlar[ki++]);
      const okunan = ikinci.slice(i, son), bas = ki;
      while (kayitlar[ki]?.ai === ai) ki++;
      const eskiler = kayitlar.slice(bas, ki);
      if (!siraSaglam(duz, a, okunan, eskiler)) { for (const k of eskiler) sonuc.push(k); continue; }
      let s = a.b, ei = 0;
      const eski = k => { sonuc.push(k.nb < s ? { ...k, nb: k.tarih?.b >= s && k.tarih.b < k.gb ? k.tarih.b : k.gb } : k); s = k.s; };
      for (const { alan: { mahkeme, daire, esasNo, kararNo }, gb, gs } of okunan) {
        if (!ayracliMi(esasNo)) { if (eskiler[ei]?.gb === gb) eski(eskiler[ei++]); continue; }
        sonuc.push({ ai, alan: { mahkeme, daire, esasNo, kararNo }, nb: s > a.b ? gb : a.b, gb, gs, s: gs, tarih: null });
        s = gs;
      }
      while (ei < eskiler.length) eski(eskiler[ei++]);
    }
    return sonuc.concat(kayitlar.slice(ki));
  }

  const isaretle = (dizi, kesildi) => Object.defineProperty(dizi, 'kesildi', { value: !!kesildi, enumerable: false });
  // Sınırdaki sözcük yarım kalmasın ("2010/47|8" yanlış numara olurdu): son boşlukta kesilir.
  function kes(metin) {
    let s = SINIR.karakter;
    const alt = s - 512;
    while (s > alt && !/\s/.test(metin[s])) s--;
    return metin.slice(0, s > alt ? s : SINIR.karakter);
  }

  // Metindeki her künye geçişi, metindeki sırasıyla.
  function bul(metin) {
    const sonuc = [];
    let kesildi = false;
    if (typeof metin === 'string' && metin) {
      if (metin.length > SINIR.karakter) { metin = kes(metin); kesildi = true; }
      const { duz, konum } = hazirla(metin), { anmalar, altlar } = anmalariBul(duz, konum, metin);
      let kayitlar = tara(metin, duz, konum, anmalar, altlar);
      if (AYRACLI.test(duz)) kayitlar = ayraclilariEkle(duz, anmalar, kayitlar, tara(metin, duz, konum, anmalar, altlar, AYRACLI_GRUP_RE));
      for (const { alan, nb, s } of kayitlar) {
        const kb = konum[nb], ks = konum[s - 1] + 1;
        sonuc.push(kunyeKur(alan, kb, ks, metin.slice(kb, ks)));
      }
    }
    return isaretle(sonuc, kesildi);
  }

  // Tekilleştirilmiş liste: ilk geçişin alanları ve konumu + sayi. İlk geçişte tarih yoksa sonraki geçişin tarihi alınır
  // (geçersiz yazılmış ilk tarihin "gecersiz_tarih" işareti de bu durumda kalkar). tekillestir(), bul() sonucunu yeniden
  // taramadan tekilleştirir (görüntüleyici her geçişi işaretler, listeyi tekilleştirir).
  function ayikla(metin) { return tekillestir(bul(metin)); }
  function tekillestir(hepsi) {
    const harita = new Map(), sira = [];
    for (const k of hepsi) {
      const ilk = harita.get(k.anahtar);
      if (!ilk) { const yeni = { ...k, sayi: 1 }; harita.set(k.anahtar, yeni); sira.push(yeni); continue; }
      ilk.sayi++;
      if (!ilk.tarih && k.tarih) { ilk.tarih = k.tarih; if (ilk.hatali === 'gecersiz_tarih') delete ilk.hatali; }
    }
    return isaretle(sira.map(k => kunyeKur(k, k.bas, k.son, k.ham)), hepsi.kesildi);
  }

  // ---- Yazımlar (sözleşme §4).
  const MAHKEMELER = new Set(['YARGITAY', 'DANISTAY', 'AYM', 'BAM']);
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const trTarih = iso => ISO.test(iso || '') ? iso.split('-').reverse().join('.') : '';
  const bireyselMi = k => k.mahkeme === 'AYM' && k.kararNo == null;
  const KISA = {
    'Hukuk Genel Kurulu': 'HGK', 'Ceza Genel Kurulu': 'CGK', 'Hukuk Daireleri Başkanlar Kurulu': 'HDBK', 'Ceza Daireleri Başkanlar Kurulu': 'CDBK',
    'Büyük Genel Kurul': 'BGK', 'İçtihadı Birleştirme Büyük Genel Kurulu': 'İBBGK', 'İdari Dava Daireleri Kurulu': 'İDDK',
    'Vergi Dava Daireleri Kurulu': 'VDDK', 'İçtihatları Birleştirme Kurulu': 'DİBK'
  };
  function kisaDaire(k) {
    const d = String(k.daire || ''), m = /^(\d{1,2})\. (?:(Hukuk|Ceza) )?Daire/.exec(d);
    const hc = m && (m[2] === 'Ceza' ? 'CD' : 'HD');
    if (k.mahkeme === 'YARGITAY') return m ? `Y. ${m[1]}. ${hc}` : KISA[d] || `Y. ${d}`;
    if (k.mahkeme === 'DANISTAY') return m ? `D. ${m[1]}. D.` : KISA[d] || `D. ${d}`;
    if (k.mahkeme === 'BAM') return `${k.il} BAM ${m ? `${m[1]}. ${hc}` : d}`;
    return 'AYM';
  }
  function kisaYazim(k) {
    if (!k || !MAHKEMELER.has(k.mahkeme)) return '';
    const parcalar = [kisaDaire(k)];
    if (bireyselMi(k)) parcalar.push(`B. No: ${k.esasNo}`);
    else { parcalar.push(`E. ${k.esasNo}`); if (k.kararNo != null) parcalar.push(`K. ${k.kararNo}`); }
    const t = trTarih(k.tarih);
    if (t) parcalar.push(t);
    return parcalar.join(' · ');
  }
  function tamYazim(k) {
    if (!k || !MAHKEMELER.has(k.mahkeme)) return '';
    const ad = k.mahkeme === 'YARGITAY' ? `Yargıtay ${k.daire}` : k.mahkeme === 'DANISTAY' ? `Danıştay ${k.daire}`
      : k.mahkeme === 'BAM' ? `${k.il} Bölge Adliye Mahkemesi ${k.daire}` : bireyselMi(k) ? 'Anayasa Mahkemesi' : 'Anayasa Mahkemesi (Norm denetimi)';
    const parcalar = [ad];
    if (bireyselMi(k)) parcalar.push(`B. No: ${k.esasNo}`);
    else { parcalar.push(`E. ${k.esasNo}`); if (k.kararNo != null) parcalar.push(`K. ${k.kararNo}`); }
    const t = trTarih(k.tarih);
    if (t) parcalar.push(`T. ${t}`);
    return parcalar.join(', ');
  }

  // ---- Sözleşme §2: dışarı çıkan tek biçim. ham, bas, son, sayi, anahtar asla eklenmez.
  function disaAktar(k) {
    if (!k || !MAHKEMELER.has(k.mahkeme) || typeof k.daire !== 'string' || typeof k.esasNo !== 'string') return null;
    const o = { mahkeme: k.mahkeme, daire: k.daire };
    if (k.mahkeme === 'BAM' && typeof k.il === 'string') o.il = k.il;
    o.esasNo = ayracsiz(k.esasNo);   // alıcılar "2017/11-944" biçimini tanır
    o.kararNo = typeof k.kararNo === 'string' ? k.kararNo : null;
    if (ISO.test(k.tarih || '')) o.tarih = k.tarih;
    if (k.hatali === 'olmayan_daire' || k.hatali === 'gecersiz_tarih') o.hatali = k.hatali;
    return o;
  }
  const ALFABE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64url(bayt) {
    let out = '';
    for (let i = 0; i < bayt.length; i += 3) {
      const n = (bayt[i] << 16) | ((bayt[i + 1] || 0) << 8) | (bayt[i + 2] || 0);
      out += ALFABE[n >> 18 & 63] + ALFABE[n >> 12 & 63];
      if (i + 1 < bayt.length) out += ALFABE[n >> 6 & 63];
      if (i + 2 < bayt.length) out += ALFABE[n & 63];
    }
    return out;
  }
  function un64url(s) {
    if (!/^[A-Za-z0-9_-]+$/.test(s) || s.length % 4 === 1) return null;
    const out = new Uint8Array(Math.floor(s.length * 3 / 4)), d = i => i < s.length ? ALFABE.indexOf(s[i]) : 0;
    let j = 0;
    for (let i = 0; i < s.length; i += 4) {
      const n = (d(i) << 18) | (d(i + 1) << 12) | (d(i + 2) << 6) | d(i + 3);
      out[j++] = n >> 16 & 255;
      if (i + 2 < s.length) out[j++] = n >> 8 & 255;
      if (i + 3 < s.length) out[j++] = n & 255;
    }
    return out;
  }
  // base64url(UTF-8 JSON {v:1,k:[…]}), dolgu (=) yok.
  function kodla(kunyeler) {
    const k = (Array.isArray(kunyeler) ? kunyeler : [kunyeler]).map(disaAktar).filter(Boolean);
    return b64url(new TextEncoder().encode(JSON.stringify({ v: 1, k })));
  }
  function coz(deger) {
    if (typeof deger !== 'string' || deger.length > ADRES_UZUNLUK + 3) return null;
    const bayt = un64url(deger.replace(/^#?(?:k=)?/, ''));
    if (!bayt) return null;
    try {
      const o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bayt));
      return o && o.v === 1 && Array.isArray(o.k) ? o : null;
    } catch { return null; }
  }
  // Kullanıcının tıklayacağı "Tam metni aç" adresi: seçili künye başta, ardından diğerleri belge sırasıyla, en çok 10.
  function adres(kunyeler, secili = 0) {
    const taban = globalThis.UHD?.BRAND?.kararBul;
    if (typeof taban !== 'string' || !taban || !Array.isArray(kunyeler) || !kunyeler.length) return null;
    let i = typeof secili === 'number' ? secili : kunyeler.indexOf(secili);
    if (!Number.isInteger(i) || i < 0 || i >= kunyeler.length) i = 0;
    // Karar arama alıcısı null kararNo'yu yalnız AYM bireysel başvurusunda kabul eder; tek esas yerel listede kalır.
    const uygun = k => disaAktar(k) && (typeof k.kararNo === 'string' || (bireyselMi(k) && k.daire === 'Bireysel başvuru'));
    if (!uygun(kunyeler[i])) return null;
    const liste = [kunyeler[i], ...kunyeler.filter((k, j) => j !== i && uygun(k))].slice(0, SINIR.adres);
    let deger = kodla(liste);
    while (deger.length > ADRES_UZUNLUK && liste.length > 1) { liste.pop(); deger = kodla(liste); }
    return deger.length > ADRES_UZUNLUK ? null : `${taban}#k=${deger}`;
  }

  // Resmî Danıştay formuna yalnız seçilen künyenin daire ve E/K alanları taşınır. Belge, alıntı ve dosya bilgisi yoktur.
  // Site URL parametrelerini okumaz; paketlenmiş özel içerik betiği #legaluga alanını doğrulayıp formu hazırlar.
  function resmiAdres(k) {
    const numaraDeseni = /^(?:19|20)\d{2}\/[1-9]\d{0,6}$/;
    const daire = /^(?:[1-9]|1[0-7])\. Daire$/;
    const kurullar = ['İdari Dava Daireleri Kurulu', 'Vergi Dava Daireleri Kurulu', 'İçtihatları Birleştirme Kurulu'];
    if (k?.mahkeme !== 'DANISTAY' || k.hatali || typeof k.daire !== 'string' || typeof k.esasNo !== 'string'
      || (k.kararNo !== null && typeof k.kararNo !== 'string') || (!daire.test(k.daire) && !kurullar.includes(k.daire))
      || !numaraDeseni.test(k.esasNo) || (k.kararNo !== null && !numaraDeseni.test(k.kararNo))) return null;
    const temiz = { mahkeme: 'DANISTAY', daire: k.daire, esasNo: k.esasNo, kararNo: k.kararNo };
    return `https://karararama.danistay.gov.tr/#legaluga=${kodla([temiz])}`;
  }

  const api = Object.freeze({ SINIR, bul, ayikla, tekillestir, kisaYazim, tamYazim, disaAktar, kodla, coz, adres, resmiAdres });
  globalThis.UHDKunye = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
