'use strict';
/* global module */
// Araç, taşınmaz ve alacaklı olunan icra dosyası sorgusunun kartı. UYAP'a istek yapmaz: düğme dosya ekranının verdiği sorgula()
// işlevini çağırır, sonucu ve iletiyi dosya ekranı bildirir. Kart depoya da erişmez: saklanan son sonuçları dosya ekranı yukle() ile verir.
(() => {
  if (globalThis.UHDMalvarligi) return;

  const TURLER = Object.freeze({
    arac: { ad: 'araç', dugme: 'Araçları sorgula', baslik: 'Araçlar (EGM)', yok: 'UYAP bu borçlu için araç kaydı bildirmedi.' },
    tasinmaz: { ad: 'taşınmaz', dugme: 'Taşınmazları sorgula', baslik: 'Taşınmazlar (TAKBİS)', yok: 'UYAP bu borçlu için taşınmaz kaydı bildirmedi.' },
    icra: { ad: 'icra dosyası', dugme: 'İcra dosyalarını sorgula', baslik: 'Alacaklı olduğu icra dosyaları', yok: 'UYAP bu borçlunun alacaklı olduğu icra dosyası bildirmedi.' }
  });
  // UYAP il kodu plaka koduyla aynıdır: dizideki sıra + 1.
  const ILLER = Object.freeze(('Adana,Adıyaman,Afyonkarahisar,Ağrı,Amasya,Ankara,Antalya,Artvin,Aydın,Balıkesir,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,' +
    'Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Isparta,' +
    'Mersin,İstanbul,İzmir,Kars,Kastamonu,Kayseri,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Kahramanmaraş,Mardin,Muğla,Muş,' +
    'Nevşehir,Niğde,Ordu,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Tekirdağ,Tokat,Trabzon,Tunceli,Şanlıurfa,Uşak,Van,Yozgat,Zonguldak,Aksaray,' +
    'Bayburt,Karaman,Kırıkkale,Batman,Şırnak,Bartın,Ardahan,Iğdır,Yalova,Karabük,Kilis,Osmaniye,Düzce').split(','));
  const ILK_YIL = 1990, ACIK_KAYIT = 10;

  const birlestir = (...parca) => parca.filter(Boolean).join(' · ');
  const buyukHarf = s => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
  // Kayıt → [kalın başlık, dolu alanların ayrıntısı]. Boş alan yazılmaz.
  const SATIR = {
    arac: k => [k.plaka || 'Plaka bildirilmedi', birlestir(k.marka, k.model, k.tip, k.renk, k.cins)],
    tasinmaz: k => [k.ada || k.parsel ? `Ada ${k.ada || '-'} / Parsel ${k.parsel || '-'}` : 'Ada ve parsel bildirilmedi',
      birlestir([k.il, k.ilce, k.mahalle].filter(Boolean).join(' / '), k.mevki, k.nitelik, k.yuzolcumu && `Yüzölçümü: ${k.yuzolcumu}`, k.bolumTipi,
        k.kat && `Kat: ${k.kat}`, k.bolumNo && `Bağımsız bölüm: ${k.bolumNo}`, k.arsaPay && k.arsaPayda && `Arsa payı: ${k.arsaPay}/${k.arsaPayda}`, k.mudurluk)],
    icra: k => [birlestir(k.birim, k.dosyaNo), birlestir(k.dosyaTuru, k.takipTuru, k.takipYolu, k.takipSekli, k.durum && `Durum: ${k.durum}`,
      k.acilis && `Açılış: ${k.acilis}`, k.kapanis && `Kapanış: ${k.kapanis}`)]
  };
  const suzgecYazisi = ({ il, yil }) => birlestir(il && ILLER[il - 1], yil && `${yil} yılı`);

  // Sayılar: { dosya, borclu }. Kayıt yeri açmak için en eski sonuçları silinen dosyalar ve (aynı dosyada) borçlular.
  const SONUCLAR = 'araç, taşınmaz ve icra dosyası sonuçları';
  const eskiler = ({ dosya, borclu }) => `${[dosya && `en eski ${dosya} dosyanın`, borclu && `bu dosyadaki en eski ${borclu} borçlunun`].filter(Boolean).join(' ve ')} ${SONUCLAR}`;
  // yer: { kesin, olasi } — sonuç kaydedilince silinecek ve (sonuç uzunsa) silinebilecek eski sonuçlar; null: denetlenemedi.
  function yerYazisi(yer) {
    if (yer === undefined) return '';
    if (!yer) return ' Kayıt yeri denetlenemedi; sonuç kaydedilemeyebilir.';
    const { kesin, olasi } = yer, belli = kesin.dosya || kesin.borclu;
    if (!belli) return olasi.dosya ? ` Kayıt yeri dolmak üzere: en çok ${olasi.dosya} eski dosyanın ${SONUCLAR} silinebilir; vazgeçerseniz silinmez.` : '';
    const uzunsa = olasi.dosya > kesin.dosya ? `, sonuç uzunsa en çok ${olasi.dosya} dosyanınki silinebilir` : '';
    return ` Kayıt yeri dolu: ${eskiler(kesin)} silinecek${uzunsa}; vazgeçerseniz silinmez.`;
  }
  // Onay penceresinin metni. bilgi: { hak: { kalan, limit } | null, charged, chargedFiles, tutar, yer }.
  function onayMetni(tur, borclu, bilgi) {
    const metin = sorguOnayi(tur, borclu, bilgi);
    return { ...metin, ileti: metin.ileti + yerYazisi(bilgi.yer) };
  }
  function sorguOnayi(tur, borclu, { hak, charged, chargedFiles, tutar }) {
    const { ad } = TURLER[tur];
    if (charged) {
      return { baslik: `Ücretli ${ad} sorgusu başlatılsın mı?`, onay: 'Ücretli sorguyu başlat',
        ileti: `Borçlu: ${borclu.label}. UYAP bu sorgu için ${tutar} ücret bildiriyor (${chargedFiles} dosya).` };
    }
    return { baslik: `${buyukHarf(ad)} sorgusu başlatılsın mı?`, onay: 'Sorguyu başlat',
      ileti: `Borçlu: ${borclu.label}. UYAP şu an ücret bildirmiyor. Sorgu, dosyanın ücretsiz sorgu hakkından düşebilir.${hak ? ` Kalan hak: ${hak.kalan}/${hak.limit}.` : ''}` };
  }

  function hataMetni(error) {
    if (error?.name === 'AbortError') return 'Durduruldu. İstek UYAP’a ulaştıysa sorgu hakkı düşmüş olabilir.';
    if (/^API_/.test(error?.code || '')) return error.message;
    return 'Sorgu tamamlanamadı. Otomatik tekrar yapılmadı; UYAP ekranını kontrol edin.';
  }

  // sonuc: { kayitlar, toplam (null: daha çok kayıt olabilir, sayısı bilinmiyor), sorguTarihi }.
  function ozetYazisi({ sonuc: { kayitlar, toplam, sorguTarihi }, suzgec }) {
    const sayi = kayitlar.length;
    const adet = toplam === null ? `ilk ${sayi} kayıt` : toplam > sayi ? `${toplam} kaydın ilk ${sayi} tanesi` : `${sayi} kayıt`;
    return birlestir(adet, suzgec, `Son güncelleme: ${sorguTarihi.replaceAll('/', '.')}`);
  }

  // Uzun listenin ilk ACIK_KAYIT satırı açık, kalanı kapalı gelir.
  function kayitSatirlari(el, tur, { kayitlar, toplam }) {
    const sayi = kayitlar.length, not = yazi => el('p', { class: 'dp-muted' }, yazi);
    if (!sayi) return [not(TURLER[tur].yok)];
    const satirlar = kayitlar.map(kayit => {
      const [ad, ayrinti] = SATIR[tur](kayit);
      return el('div', { class: 'ek-banka-kayit' }, el('b', null, ad), el('span', { class: 'dp-muted' }, ayrinti));
    });
    const kalan = satirlar.splice(ACIK_KAYIT);
    return [...satirlar, ...(kalan.length ? [el('details', { class: 'ek-banka-help' }, el('summary', null, `Kalan ${kalan.length} kaydı göster`), ...kalan)] : []),
      ...(toplam === null || toplam > sayi ? [not(`Listenin devamı için UYAP ekranını kullanın.${tur === 'icra' ? ' İl veya yıl seçerek listeyi daraltabilirsiniz.' : ''}`)] : [])];
  }

  function secimler(el) {
    const secenek = (deger, yazi) => el('option', { value: String(deger) }, yazi);
    const iller = ILLER.map((ad, i) => [i + 1, ad]).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'tr'));
    const buYil = new Date().getFullYear();
    return {
      il: el('select', { 'data-mal': 'il' }, secenek('', 'Tüm iller'), ...iller.map(([kod, ad]) => secenek(kod, ad))),
      yil: el('select', { 'data-mal': 'yil' }, secenek('', 'Tüm yıllar'), ...Array.from({ length: buYil - ILK_YIL + 1 }, (_, i) => secenek(buYil - i, String(buYil - i))))
    };
  }

  // Bir sorgunun bölümü: başlık, son sorgunun özeti, düğme, ileti ve kayıtlar yan yana durur; hangi iletinin hangi sorguya ait olduğu bellidir.
  function bolumKur(el, tur, { baslat, durdur, ek = [] }) {
    const ozet = el('div', { class: 'dp-muted', 'data-mal-ozet': tur });
    const dugme = el('button', { type: 'button', class: 'chip', disabled: true, 'data-mal': tur, 'aria-label': TURLER[tur].dugme }, 'Sorgula');
    const stop = el('button', { type: 'button', class: 'chip', hidden: true, 'data-mal-stop': tur }, 'Durdur');
    const ileti = el('div', { class: 'dp-muted ek-banka-status', role: 'status', 'aria-live': 'polite', 'data-mal-ileti': tur });
    const kayitlar = el('div', { class: 'ek-banka-saved', 'data-mal-kayit': tur });
    dugme.addEventListener('click', baslat); stop.addEventListener('click', durdur);
    let cizilen = null;
    function ciz({ kapali, suruyor, gonderildi, kayit, bildirim, bos }) {
      dugme.disabled = kapali;
      stop.hidden = !suruyor || gonderildi; stop.disabled = gonderildi;   // gönderilmiş ücretli sorgu durdurulmaz
      const yazi = suruyor ? 'Sorgulanıyor…' : kayit ? 'Yeniden sorgula' : 'Sorgula';
      if (dugme.textContent !== yazi) dugme.textContent = yazi;
      dugme.setAttribute('aria-label', kayit ? `${TURLER[tur].baslik}: yeniden sorgula` : TURLER[tur].dugme);
      ozet.textContent = kayit ? ozetYazisi(kayit) : suruyor ? '' : bos;
      const metin = bildirim?.yazi || '';
      if (ileti.textContent !== metin) ileti.textContent = metin;
      ileti.setAttribute('data-hata', bildirim?.hata ? '1' : '0');
      // Ekran sık yeniden çizilir: sonuç değişmediyse açılmış liste ve seçilmiş metin yerinde kalır.
      if (cizilen !== kayit) { cizilen = kayit; kayitlar.replaceChildren(...(kayit ? kayitSatirlari(el, tur, kayit.sonuc) : [])); }
    }
    return { ciz, el: el('div', { class: 'ek-mal-bolum', role: 'group', 'aria-label': TURLER[tur].baslik, 'data-mal-bolum': tur },
      el('div', { class: 'ek-mal-bas' }, el('div', null, el('b', null, TURLER[tur].baslik), ozet), stop, dugme), ...ek, ileti, kayitlar) };
  }

  // sorgula(tur, { il, yil }): sorguyu başlatır. durdur(): süren sorguyu keser.
  function create({ el, sorgula, durdur }) {
    // Aynı anda tek sorgu yürür: ileti ve Durdur, düğmesine son basılan bölümde görünür.
    let aktif = '', bildirim = null, bosYazi = 'Henüz sorgulanmadı';
    const sonuclar = new Map(), anahtar = (borclu, tur) => `${borclu.key}|${tur}`, { il, yil } = secimler(el);
    const sakla = (borclu, tur, sonuc, secim) => sonuclar.set(anahtar(borclu, tur), { sonuc, suzgec: tur === 'icra' ? suzgecYazisi(secim) : '' });
    const kural = el('p', { class: 'dp-muted', 'data-mal': 'kural' });
    const suzgec = el('div', { class: 'ek-mal-suzgec' }, el('label', { class: 'ek-banka-field' }, 'İl', il), el('label', { class: 'ek-banka-field' }, 'Dosya yılı', yil), kural);
    const bildir = (yazi, hata = false) => { bildirim = yazi ? { yazi, hata } : null; };
    const bolumler = Object.keys(TURLER).map(tur => ({ tur, ...bolumKur(el, tur, { ek: tur === 'icra' ? [suzgec] : [], durdur: () => durdur(),
      baslat: () => { aktif = tur; bildir(''); return sorgula(tur, { il: Number(il.value), yil: Number(yil.value) }); } }) }));
    const secili = el('div', { class: 'dp-muted ek-banka-status', 'data-mal': 'secili' });

    // gonderildi: süren sorgunun ücretli isteği UYAP'a çıktı.
    function ciz({ mesgul, borclu, suruyor, gonderildi = false }) {
      const kapali = mesgul || !borclu;
      il.disabled = yil.disabled = kapali;
      secili.textContent = borclu ? `Seçili borçlu: ${borclu.label}` : 'Önce yukarıdan bir borçlu seçin.';
      kural.textContent = borclu?.turu === 1 ? 'Şirket ve kurumlarda il ya da dosya yılı seçmeniz gerekir.' : 'İsteğe bağlı; yalnız icra dosyası listesini daraltır.';
      for (const b of bolumler) {
        const benim = b.tur === aktif;
        b.ciz({ kapali, bos: borclu ? bosYazi : '', suruyor: suruyor && benim, gonderildi, bildirim: benim ? bildirim : null, kayit: borclu && sonuclar.get(anahtar(borclu, b.tur)) || null });
      }
    }
    return Object.freeze({
      el: el('div', { class: 'dp-card ek-banka-takip' }, el('h4', null, 'Araç, taşınmaz ve icra dosyası sorgusu'),
        el('p', { class: 'dp-muted' }, 'Her sorgudan önce kalan ücretsiz hak ya da ücret gösterilir ve onayınız istenir.'), secili, ...bolumler.map(b => b.el),
        el('details', { class: 'ek-banka-help' }, el('summary', null, 'Bu sorgular hakkında'),
          el('p', null, 'Son sonuç bu Chrome profilinde şifreli saklanır ve 90 gün sonra silinir. Liste, son güncelleme tarihindeki durumu gösterir; güncel durum için yeniden sorgulayın. Haciz talebi hazırlanmaz ve gönderilmez. Kayıt dönmemesi malvarlığı bulunmadığını kanıtlamaz.'))),
      ciz, bildir, onay: onayMetni,
      // belirsiz: gönderilen ücretli sorgunun sonucu kaydedilemeyebilir.
      adim: (tur, ad, belirsiz = false) => { aktif = tur; bildir(ad === 'sorgu' ? `${buyukHarf(TURLER[tur].ad)} sorgulanıyor…`
        : ad !== 'gonderildi' ? 'Sorgu uygunluğu ve ücret kontrol ediliyor…'
        : `Ücretli sorgu UYAP’a gönderildi; sonucu bekleniyor. ${belirsiz ? 'Sonuç kaydedilemeyebilir; gelene kadar bu ekranı kapatmayın.' : 'Ekranı kapatsanız da sonuç kaydedilir.'}`); },
      hata: error => bildir(hataMetni(error), error?.name !== 'AbortError'),
      // Onaylanan silme yapıldı: iletiyi gösterir ve döndürür (ekran kapandıysa sonraki açılışta okunur); silinen yoksa ''.
      silindi(silinen) {
        const metin = silinen.dosya || silinen.borclu ? `Kayıt yeri dolduğu için ${eskiler(silinen)} silindi.` : '';
        if (metin) bildir(metin);
        return metin;
      },
      // kayitlar: { borçlu anahtarı: { tür: saklanan sonuç } }; null: okunamadı. Bu ekranda yapılmış sorgunun yerini almaz.
      yukle(kayitlar) {
        if (!kayitlar) bosYazi = 'Kaydedilen sonuç okunamadı';
        for (const [key, turler] of Object.entries(kayitlar || {})) for (const [tur, kayit] of Object.entries(turler))
          if (!sonuclar.has(anahtar({ key }, tur))) sakla({ key }, tur, kayit, kayit.secim);
      },
      // sonuc null: kullanıcı onay vermedi; önceki sonuç yerinde kalır.
      sonuc(tur, borclu, sonuc, secim) {
        if (!sonuc) { aktif = tur; bildir('Sorgu başlatılmadı.'); return; }
        sakla(borclu, tur, sonuc, secim);
        bildir('');
      }
    });
  }

  const api = Object.freeze({ create, ILLER });
  globalThis.UHDMalvarligi = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
