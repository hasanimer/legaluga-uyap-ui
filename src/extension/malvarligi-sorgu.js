'use strict';
/* global module */
// Araç, taşınmaz ve alacaklı olunan icra dosyası sorgusunun kartı. UYAP'a istek yapmaz: düğme dosya ekranının verdiği sorgula()
// işlevini çağırır, sonucu ve iletiyi dosya ekranı bildirir. Sonuçlar yalnız kart açıkken bellekte durur, hiçbir yere yazılmaz.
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
  const ILK_YIL = 1990;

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

  // Onay penceresinin metni. bilgi: { hak: { kalan, limit } | null, charged, chargedFiles, tutar }.
  function onayMetni(tur, borclu, { hak, charged, chargedFiles, tutar }) {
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
  function sonucBolumu(el, tur, { kayitlar, toplam, sorguTarihi }, suzgec) {
    const sayi = kayitlar.length, eksik = toplam === null || toplam > sayi;
    const adet = toplam === null ? `ilk ${sayi} kayıt` : eksik ? `${toplam} kaydın ilk ${sayi} tanesi` : `${sayi} kayıt`;
    const not = yazi => el('p', { class: 'dp-muted' }, yazi);
    return el('div', { class: 'ek-mal-sonuc', 'data-mal-sonuc': tur }, el('b', null, TURLER[tur].baslik),
      not(birlestir(`Sorgu: ${sorguTarihi}`, suzgec, adet)), ...(sayi ? [] : [not(TURLER[tur].yok)]),
      ...kayitlar.map(kayit => {
        const [ad, ayrinti] = SATIR[tur](kayit);
        return el('div', { class: 'ek-banka-kayit' }, el('b', null, ad), el('span', { class: 'dp-muted' }, ayrinti));
      }),
      ...(eksik ? [not(`Listenin devamı için UYAP ekranını kullanın.${tur === 'icra' ? ' İl veya yıl seçerek listeyi daraltabilirsiniz.' : ''}`)] : []));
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

  function govde(el, { il, yil, dugmeler, stop, status, rows }) {
    const [arac, tasinmaz, icra] = dugmeler;
    return el('div', { class: 'dp-card ek-banka-takip' }, el('h4', null, 'Araç, taşınmaz ve icra dosyası sorgusu'),
      el('p', { class: 'dp-muted' }, 'Yukarıda seçtiğiniz borçlunun araç ve taşınmaz kayıtlarını ve alacaklı olduğu icra dosyalarını sorgulayın. Her sorgudan önce kalan ücretsiz hak ya da ücret gösterilir ve onayınız istenir.'),
      el('div', { class: 'ek-banka-eylem' }, arac, tasinmaz),
      el('div', { class: 'ek-mal-icra' }, el('label', { class: 'ek-banka-field' }, 'İl (isteğe bağlı)', il), el('label', { class: 'ek-banka-field' }, 'Dosya yılı (isteğe bağlı)', yil), icra),
      el('div', { class: 'ek-banka-eylem' }, stop), status, rows,
      el('details', { class: 'ek-banka-help' }, el('summary', null, 'Bu sorgular hakkında'),
        el('p', null, 'İl ve yıl yalnız icra dosyası sorgusunu daraltır; şirket ve kurum borçlularında en az biri gerekir. Sonuçlar kaydedilmez, dosya ekranı kapanınca silinir. Haciz talebi hazırlanmaz ve gönderilmez. Kayıt dönmemesi malvarlığı bulunmadığını kanıtlamaz.')));
  }

  // sorgula(tur, { il, yil }): sorguyu başlatır. durdur(): süren sorguyu keser.
  function create({ el, sorgula, durdur }) {
    let bildirim = '';
    const sonuclar = new Map(), anahtar = (borclu, tur) => `${borclu.key}|${tur}`, { il, yil } = secimler(el);
    const dugmeler = Object.keys(TURLER).map(tur => {
      const b = el('button', { type: 'button', class: 'chip', disabled: true, 'data-mal': tur }, TURLER[tur].dugme);
      b.addEventListener('click', () => sorgula(tur, { il: Number(il.value), yil: Number(yil.value) }));
      return b;
    });
    const stop = el('button', { type: 'button', class: 'chip', hidden: true, 'data-mal': 'stop' }, 'Durdur');
    stop.addEventListener('click', () => durdur());
    const status = el('div', { class: 'dp-muted ek-banka-status', role: 'status', 'aria-live': 'polite', 'data-mal': 'status' });
    const rows = el('div', { class: 'ek-banka-saved', 'data-mal': 'rows' });
    const bildir = yazi => { bildirim = yazi; };

    function ciz({ mesgul, borclu, suruyor }) {
      for (const x of [...dugmeler, il, yil]) x.disabled = mesgul || !borclu;
      stop.hidden = !suruyor;
      status.textContent = bildirim || (borclu ? `${borclu.label} seçili. Sorgulamak istediğiniz bilgiyi seçin.` : 'Önce yukarıdan borçluları getirin ve bir borçlu seçin.');
      const kayitli = borclu ? Object.keys(TURLER).map(tur => [tur, sonuclar.get(anahtar(borclu, tur))]).filter(([, s]) => s) : [];
      rows.replaceChildren(...kayitli.map(([tur, s]) => sonucBolumu(el, tur, s.sonuc, s.suzgec)));
    }
    return Object.freeze({
      el: govde(el, { il, yil, dugmeler, stop, status, rows }), ciz, bildir, onay: onayMetni,
      adim: (tur, ad) => bildir(ad === 'sorgu' ? `${buyukHarf(TURLER[tur].ad)} sorgulanıyor…` : 'Sorgu uygunluğu ve ücret kontrol ediliyor…'),
      hata: error => bildir(hataMetni(error)),
      // sonuc null: kullanıcı onay vermedi; önceki sonuç yerinde kalır.
      sonuc(tur, borclu, sonuc, secim) {
        if (!sonuc) { bildir('Sorgu başlatılmadı.'); return; }
        sonuclar.set(anahtar(borclu, tur), { sonuc, suzgec: tur === 'icra' ? suzgecYazisi(secim) : '' });
        bildir('');
      }
    });
  }

  const api = Object.freeze({ create, ILLER });
  globalThis.UHDMalvarligi = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
