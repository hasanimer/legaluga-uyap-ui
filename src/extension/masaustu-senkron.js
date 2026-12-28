'use strict';
/* global module */
// Legaluga Masaüstü eşitlemesi (isteğe bağlı, varsayılan kapalı). Eklenti verisi şifreli depoda durduğu için masaüstü
// uygulaması onu okuyamaz; kullanıcı açarsa dosya künyeleri, duruşma bilgileri ve eşitleme klasörüne inen arşivlerin yolları
// İndirilenler/Legaluga-Senkron/legaluga-senkron.json dosyasına ŞİFRESİZ yazılır, klasör düzenindeki arşivler de aynı klasörün
// arsivler/ alt klasörüne iner. Yeni izin gerekmez (yalnız "downloads").
// Dosyaya yalnız aşağıdaki beyaz listedeki alanlar girer: taraf, müvekkil ve vekil adı, kimlik numarası, hesap ve oturum bilgisi
// yazılmaz (duruşma takvimi çıktısıyla aynı ilke). Dosyayı yalnız service worker yazar (chrome.downloads yalnız oradadır);
// içerik betiği ve ayarlar sayfası ileti gönderir. Kapatmak yeni yazıyı durdurur, klasördeki dosyaları silmez.
// Kullanıcı ayrıca masaüstündeki 6 haneli kodla bağlanırsa (masaustuKanali) aynı liste dosya yerine doğrudan bu bilgisayardaki
// uygulamaya gider ve masaüstünün kendi taramasında gördüğü duruşmalar geri alınır; uygulama kapalıyken dosyaya dönülür.
(() => {
  'use strict';
  if (globalThis.UHDMasaustuSenkron) return;
  const BICIM = 'legaluga-senkron', SURUM = 1;
  const KLASOR = 'Legaluga-Senkron', DOSYA = `${KLASOR}/legaluga-senkron.json`, ARSIV = 'arsivler';
  // Hesaba bağlı depo anahtarları: ayar ({ acik, giriste, at }), arşiv kaydı ({ v, dosyalar: { dosyaAnahtarı: [göreli yol] } })
  // ve son yazının özeti ({ at, dosya, durusma, arsiv, bayt, ozet, hata }).
  const AYAR = 'uhdSenkronAyar', KAYIT = 'uhdSenkronArsiv', DURUM = 'uhdSenkronDurum';
  const AZAMI_BAYT = 6_000_000, AZAMI_SATIR = 5000, YOL_AZAMI = 180, KLASOR_ASGARI = 16, KLASOR_AZAMI = 100, DOSYA_BASI_ARSIV = 200, ANAHTAR_AZAMI = 200;
  const UYARI = 'Dosya künyeleri, duruşmaların tarihi, saati, işlemi ve sonucu ile indirdiğiniz arşivler İndirilenler/Legaluga-Senkron klasörüne şifresiz kopyalanır.';
  const UYAP = 'https://avukat.uyap.gov.tr/';
  const GUN = /^\d{4}-\d{2}-\d{2}$/, SAAT = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

  const nesne = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const metin = (value, azami) => [...String(value == null ? '' : value).normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, azami).join('');
  const anahtarMi = value => typeof value === 'string' && value.length > 0 && value.length <= ANAHTAR_AZAMI && !/[\p{Cc}\p{Cf}]/u.test(value);
  const bayt = text => new TextEncoder().encode(text).length;
  const an = ms => Number.isFinite(ms) && ms > 0 && ms < 8.64e15 ? new Date(ms).toISOString() : null;
  // Dizin açılış tarihini gg.aa.yyyy tutar; masaüstü yyyy-aa-gg bekler.
  function acilisGunu(kayit) {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(kayit.acilis || ''));
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return an(kayit.acilisTs)?.slice(0, 10) || '';
  }

  // Göreli arşiv yolu: arsivler/ ile başlar, üst klasöre çıkmaz, .zip ile biter.
  const goreliMi = yol => typeof yol === 'string' && yol.length <= 400 && yol.startsWith(ARSIV + '/') && /\.zip$/i.test(yol) &&
    !yol.includes('\\') && !/[\p{Cc}\p{Cf}]/u.test(yol) && yol.split('/').every(p => p && p !== '.' && p !== '..');
  // Chrome'un indirme kaydındaki tam yoldan (Windows'ta ters bölü) eşitleme klasörüne göre yol; klasörün dışındaysa null.
  function goreliYol(tamYol) {
    const yol = String(tamYol || '').replace(/\\/g, '/').normalize('NFC'), isaret = `${KLASOR}/${ARSIV}/`;
    const at = yol.startsWith(isaret) ? 0 : yol.lastIndexOf('/' + isaret) + 1;
    if (!yol.startsWith(isaret) && at === 0) return null;
    const goreli = yol.slice(at + KLASOR.length + 1);
    return goreliMi(goreli) ? goreli : null;
  }
  // Klasör ve dosya adı parçası: Chrome'un indirme yolunda kabul etmediği karakterler ve baştaki/sondaki nokta, boşluk ayıklanır.
  function parca(value, yedek, azami) {
    let sonuc = String(value == null ? '' : value).normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[\\/:*?"<>|~]/g, '-')
      .replace(/\.{2,}/g, '-').replace(/\s+/g, ' ').trim();
    sonuc = [...sonuc].slice(0, azami).join('').replace(/^[ .]+|[ .]+$/g, '');
    if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:[ .]|$)/i.test(sonuc)) sonuc = '_' + sonuc;
    return sonuc || yedek;
  }
  // Dosyanın arşiv klasörü: "<birim adı> <dosya no>" (klasör düzeninin mahkeme ve esas no alanlarından).
  const arsivKlasoru = (duzen, azami = KLASOR_AZAMI) => parca(`${duzen?.mahkeme || ''} ${duzen?.esasNo || ''}`, 'Dosya', azami);
  // İndirilenler'e göre yol: Legaluga-Senkron/arsivler/<birim adı dosya no>/<arşiv adı>.zip. Ad güvenli değilse, klasör
  // düzeni yoksa ya da sadeyse (masaüstü ayrıntılı düzeni bekler) null döner; çağıran arşivi eskisi gibi indirir.
  function arsivYolu(duzen, ad) {
    if (!nesne(duzen) || duzen.sade || typeof duzen.mahkeme !== 'string' || typeof duzen.esasNo !== 'string') return null;
    if (typeof ad !== 'string' || !/\.zip$/i.test(ad) || [...ad].length > 200 || parca(ad, '', 200) !== ad) return null;
    const oda = YOL_AZAMI - KLASOR.length - ARSIV.length - [...ad].length - 3;
    return `${KLASOR}/${ARSIV}/${arsivKlasoru(duzen, Math.max(KLASOR_ASGARI, Math.min(KLASOR_AZAMI, oda)))}/${ad}`;
  }

  // Eşitleme dosyasının içeriği (sözleşme sürüm 1). Yalnız buradaki alanlar yazılır.
  const dizi = value => (Array.isArray(value) ? value : []);
  const dosyaKaydi = (k, yollar) => ({ key: k.key, dosyaNo: metin(k.dosyaNo, 60), birimAdi: metin(k.birimAdi, 200), dosyaTur: metin(k.dosyaTur, 100),
    durum: metin(k.durum, 60), yargiTuruAdi: metin(k.yargiTuruAdi, 100), acilis: acilisGunu(k),
    arsivler: [...new Set(dizi(Object.hasOwn(yollar, k.key) ? yollar[k.key] : null).filter(goreliMi))].slice(-DOSYA_BASI_ARSIV) });
  function durusmaKaydi(d) {
    // UYAP saat vermediğinde ayrıştırıcı 00:00 yazar; masaüstü boş saati "saat yok" sayar.
    const saat = SAAT.test(String(d.saat || '')) && d.saat !== '00:00' ? d.saat : '';
    return { id: metin(d.id, ANAHTAR_AZAMI), key: anahtarMi(d.key) ? d.key : '', dosyaNo: metin(d.dosyaNo, 60), birimAdi: metin(d.birimAdi, 200),
      dosyaTur: metin(d.dosyaTur, 100), tarih: d.tarih, saat, islem: metin(d.islem, 120) || 'Duruşma', sonuc: metin(d.sonuc, 300) };
  }
  function olustur({ index = null, durusmalar = null, arsivler = null, now = Date.now() } = {}) {
    const yollar = nesne(arsivler?.dosyalar) ? arsivler.dosyalar : {}, dosyalar = [], gorulen = new Set();
    for (const k of dizi(index?.records)) {
      if (!nesne(k) || !anahtarMi(k.key) || gorulen.has(k.key)) continue;
      gorulen.add(k.key);
      dosyalar.push(dosyaKaydi(k, yollar));
    }
    const durusmaListesi = dizi(durusmalar?.list).filter(d => nesne(d) && GUN.test(String(d.tarih || ''))).map(durusmaKaydi);
    return { bicim: BICIM, surum: SURUM, olusturuldu: an(now) || new Date().toISOString(), dosyalar, durusmalar: durusmaListesi,
      durusmaGuncellendi: an(durusmalar?.at), dosyaGuncellendi: an(index?.updatedAt) };
  }
  // 6 MB sınırı: aşılırsa önce arşivi ya da duruşması olmayan kapalı, sonra açık dosyalar çıkarılır; yetmezse en uzak
  // duruşmalar. Çıkarılan sayılar ek "kisaltildi" alanına yazılır (sınır aşılmadıkça bu alan bulunmaz).
  function sigdir(veri, azami = AZAMI_BAYT) {
    const tam = JSON.stringify(veri);
    if (veri.dosyalar.length <= AZAMI_SATIR && veri.durusmalar.length <= AZAMI_SATIR && bayt(tam) <= azami) return { json: tam, veri };
    const durusmali = new Set(veri.durusmalar.map(d => d.key));
    const oncelik = d => d.arsivler.length || durusmali.has(d.key) ? 0 : /kapal/i.test(d.durum) ? 2 : 1;
    const sec = (ogeler, sira, butce) => {
      const tutulan = new Set();
      for (const { oge, boy } of ogeler.map((x, i) => ({ oge: x, i, boy: bayt(JSON.stringify(x)) + 1 })).sort(sira)) {
        if (tutulan.size >= AZAMI_SATIR || boy > butce) break;
        butce -= boy; tutulan.add(oge);
      }
      return ogeler.filter(oge => tutulan.has(oge));
    };
    const bos = { ...veri, dosyalar: [], durusmalar: [], kisaltildi: { dosya: veri.dosyalar.length, durusma: veri.durusmalar.length } };
    let butce = azami - bayt(JSON.stringify(bos)) - 64;
    const durusmalar = sec(veri.durusmalar, (a, b) => a.oge.tarih.localeCompare(b.oge.tarih) || a.i - b.i, butce);
    butce -= durusmalar.reduce((n, d) => n + bayt(JSON.stringify(d)) + 1, 0);
    const dosyalar = sec(veri.dosyalar, (a, b) => oncelik(a.oge) - oncelik(b.oge) || a.i - b.i, butce);
    const kisa = { ...veri, dosyalar, durusmalar,
      kisaltildi: { dosya: veri.dosyalar.length - dosyalar.length, durusma: veri.durusmalar.length - durusmalar.length } };
    return { json: JSON.stringify(kisa), veri: kisa };
  }

  // Legaluga Masaüstü ile doğrudan bağlantı. Uygulama yalnız bu bilgisayardan erişilen adreste dinler. Bağlantı anahtarı
  // ({ at, belirtec, tuz }) hesaptan bağımsızdır ve service worker'dan çıkmaz (storage.js BAG). Masaüstünden gelen duruşmalar
  // hesaba bağlı ayrı anahtarda durur: { at, gun, eksik, list }; uhdDurusmalar'a karışmaz, yedeğe ve masaüstüne geri dönmez.
  const KOPRU = 'http://127.0.0.1:47822', KOPRU_IZNI = 'http://127.0.0.1/*', GELEN = 'uhdMasaustuDurusma';
  const YOKLAMA_ARASI = 5 * 60000, SAAT_SAPMASI = 5 * 60000, HEX64 = /^[0-9a-f]{64}$/;
  const hex = baytlar => [...new Uint8Array(baytlar)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function imza(tuz, ileti) {
    const ham = Uint8Array.from(tuz.match(/../g), x => parseInt(x, 16));
    const anahtar = await crypto.subtle.importKey('raw', ham, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', anahtar, new TextEncoder().encode(ileti)));
  }
  // Hesap izi: iki tarafın aynı avukatın hesabında olduğunu ad göndermeden karşılaştırır. Tuzu yalnız bağlı iki uygulama bilir.
  // Adı bilinmeyen ya da tek sözcüklü hesabın izi yoktur; iz yoksa masaüstü hiçbir kaydı birleştirmez.
  async function hesapIzi(tuz, ad) {
    const sozcukler = globalThis.UHD.nameKey(ad || '').split(' ').filter(Boolean).sort();
    return sozcukler.length < 2 ? '' : (await imza(tuz, 'hesap|' + sozcukler.join(' '))).slice(0, 32);
  }
  // Masaüstünün gönderdiği duruşmalar da aynı beyaz listeden geçer. Tarama anı yoksa ya da gelecekteyse hiçbiri alınmaz.
  function gelenDurusmalar(veri, now) {
    const at = Date.parse(veri?.durusmaGuncellendi);
    if (!(at > 0) || at > now + SAAT_SAPMASI || !Array.isArray(veri.durusmalar)) return null;
    const list = veri.durusmalar.filter(d => nesne(d) && GUN.test(String(d.tarih || ''))).slice(0, AZAMI_SATIR).map(d => {
      const guncellendi = Date.parse(d.guncellendi);
      return { ...durusmaKaydi(d), ...(guncellendi > 0 ? { guncellendi } : {}) };
    });
    return { at, gun: Number.isInteger(veri.durusmaGun) && veri.durusmaGun > 0 && veri.durusmaGun <= 366 ? veri.durusmaGun : 60, eksik: veri.eksik === true, list };
  }
  const sayi = value => (Number.isInteger(value) && value >= 0 ? value : 0);
  function masaustuKanali({ chrome, depo, getir, simdi }) {
    // Uygulama kapalıysa ya da yanıt okunamıyorsa null. Yönlendirme izlenmez, çerez gönderilmez.
    async function iste(yol, govde, { belirtec = '', sure = 5000 } = {}) {
      const kes = new AbortController(), zaman = setTimeout(() => kes.abort(), sure);
      try {
        const yanit = await getir(KOPRU + yol, { method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: kes.signal,
          headers: { 'Content-Type': 'application/json', ...(belirtec ? { Authorization: `Bearer ${belirtec}` } : {}) }, body: JSON.stringify(govde) });
        const veri = await yanit.json();
        return nesne(veri) ? veri : null;
      } catch { return null; } finally { clearTimeout(zaman); }
    }
    async function bag() {
      const b = await depo.bag().catch(() => null);
      return nesne(b) && HEX64.test(b.belirtec) && HEX64.test(b.tuz) ? b : null;
    }
    async function kimlik(b) {
      const { hesap, ad } = await depo.hesap();
      return { hesap, iz: await hesapIzi(b.tuz, ad) };
    }
    const izinli = async () => (await chrome.permissions?.contains?.({ origins: [KOPRU_IZNI] }).catch(() => true)) !== false;
    // Gönderilememe nedeni: kapali (yanıt yok), kopuk (masaüstü bu eklentiyi tanımıyor), izin (Chrome izni kaldırılmış), hata.
    const neden = yanit => (!yanit ? 'kapali' : ['eslesme', 'koken'].includes(yanit.kod) ? 'kopuk' : 'hata');
    // Karşıdaki, bağlantı anahtarını bildiğini kanıtlamadan ne belirteç ne liste gönderilir.
    async function dogrula(b) {
      if (!(await izinli())) return 'izin';
      const soru = hex(crypto.getRandomValues(new Uint8Array(32))), yanit = await iste('/merhaba', { soru });
      if (yanit?.ok !== true) return neden(yanit);
      return yanit.yanit === await imza(b.tuz, 'merhaba|' + soru) ? '' : 'kopuk';
    }
    async function gonder(b, veri) {
      const engel = await dogrula(b);
      if (engel) return { neden: engel, hesap: '', masaustu: null, gelen: null };
      const yanit = await iste('/esitle', { surum: SURUM, veri }, { belirtec: b.belirtec, sure: 20000 });
      if (yanit?.ok !== true) return { neden: neden(yanit), hesap: '', masaustu: null, gelen: null };
      const m = nesne(yanit.masaustu) ? yanit.masaustu : {};
      return { neden: '', hesap: ['ayni', 'farkli', 'yok'].includes(yanit.hesap) ? yanit.hesap : 'bilinmiyor',
        masaustu: { dosya: sayi(m.dosya), durusma: sayi(m.durusma), yalnizMasaustu: sayi(m.yalnizMasaustu), yalnizEklenti: sayi(m.yalnizEklenti) },
        gelen: yanit.hesap === 'ayni' ? gelenDurusmalar(yanit.veri, simdi()) : null };
    }
    async function esles(kod) {
      const yanit = await iste('/eslestir', { kod });
      if (yanit?.ok !== true || !HEX64.test(yanit.belirtec) || !HEX64.test(yanit.tuz)) return KOD_HATASI[yanit ? yanit.kod : 'kapali'] || KOD_HATASI.surum;
      await depo.bagYaz({ at: simdi(), belirtec: yanit.belirtec, tuz: yanit.tuz });
      return '';
    }
    async function ayril() {
      const b = await bag();
      if (b && !(await dogrula(b))) await iste('/ayril', {}, { belirtec: b.belirtec });
      await depo.bagYaz(null);
    }
    return { bag, kimlik, gonder, esles, ayril };
  }
  const KOD_HATASI = {
    kapali: 'Legaluga Masaüstü’ne ulaşılamadı. Uygulamayı açın, yeni kod alıp yeniden deneyin.',
    'kod-yok': 'Kodun süresi dolmuş ya da kod kullanılmış. Masaüstünden yeni kod alın.',
    kod: 'Kod yanlış. Masaüstündeki 6 haneli kodu denetleyin.',
    sinir: 'Çok sık denendi. Bir dakika sonra yeniden deneyin.',
    izin: 'Chrome izni verilmediği için masaüstüne bağlanılamadı.',
    surum: 'Bağlantı kurulamadı. Legaluga Masaüstü’nü güncelleyip yeniden deneyin.'
  };

  // Service worker'da URL.createObjectURL yoktur; dosya data: adresiyle indirilir.
  function veriAdresi(json) {
    const kaynak = new TextEncoder().encode(json), parcalar = [];
    for (let i = 0; i < kaynak.length; i += 0x8000) parcalar.push(String.fromCharCode(...kaynak.subarray(i, i + 0x8000)));
    return 'data:application/json;base64,' + btoa(parcalar.join(''));
  }
  // İçerik değişmediyse dosya yeniden yazılmaz (Chrome her indirmeyi indirme balonunda gösterir). Yazım anı özete girmez.
  async function ozetle(veri) {
    const ham = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ ...veri, olusturuldu: '' })));
    return [...new Uint8Array(ham)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // Service worker: eşitleme klasörüne inen arşivlerin kaydı. storage: UHDStorage (aracı; mantıksal anahtar adlarıyla okur, yazar).
  function arsivKaydi({ chrome, storage }) {
    let kuyruk = Promise.resolve();
    const ogeAl = async id => (await chrome.downloads.search({ id }).catch(() => [])).find(oge => oge.id === id) || null;
    // Kayıt tek kuyrukta okunup yazılır.
    const guncelle = degistir => {
      const sonraki = kuyruk.then(async () => {
        const mevcut = (await storage.local.get(KAYIT))[KAYIT];
        const kayit = { v: 1, dosyalar: { ...(nesne(mevcut?.dosyalar) ? mevcut.dosyalar : {}) } };
        degistir(kayit);
        await storage.local.set({ [KAYIT]: kayit });
      });
      kuyruk = sonraki.catch(() => {});
      return sonraki;
    };
    const yolEkle = (kayit, key, yol) => {
      const liste = Array.isArray(kayit.dosyalar[key]) ? kayit.dosyalar[key].filter(x => x !== yol) : [];
      kayit.dosyalar[key] = [...liste, yol].slice(-DOSYA_BASI_ARSIV);
    };
    // Bir arşiv diske indiğinde yolu dosyanın kaydına eklenir; depo yazısı eşitleme dosyasının yeniden yazılmasını tetikler.
    async function bitti(fileKey, tamYol) {
      const yol = goreliYol(tamYol);
      if (!yol || !anahtarMi(fileKey)) return false;
      await guncelle(kayit => yolEkle(kayit, fileKey, yol));
      return true;
    }
    return { ogeAl, bitti, bosta: () => kuyruk };
  }
  // Service worker: "Şimdi eşitle" ve masaüstü bağlantısı iletileri. isler: ileti türü → iş. Arşivleri parçalı indirme alıcısı indirir; yolu parcaYolu'ndan alır, bitince arsivBitti'yi çağırır.
  function iletileriDinle({ chrome, isler }) {
    const etkin = sender => !sender.documentLifecycle || sender.documentLifecycle === 'active';
    const uyapSekmesi = sender => !!sender.tab && sender.frameId === 0 && String(sender.url || '').startsWith(UYAP);
    const eklentiSayfasi = sender => String(sender.url || '').startsWith(chrome.runtime.getURL(''));
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      const isi = typeof msg?.type === 'string' && Object.hasOwn(isler, msg.type) ? isler[msg.type] : null;
      if (!isi) return undefined;
      if (sender.id !== chrome.runtime.id) { reply({ ok: false }); return undefined; }
      const is = etkin(sender) && (eklentiSayfasi(sender) || uyapSekmesi(sender)) ? isi(msg) : Promise.resolve({ ok: false });
      is.then(reply, () => reply({ ok: false }));
      return true;
    });
  }
  const YAZILAMADI = 'Eşitleme dosyası İndirilenler klasörüne yazılamadı.';
  const AD_HATASI = 'Eşitleme dosyası beklenen adla kaydedilemedi. Chrome indirme ayarlarını ve indirme adını değiştiren eklentileri denetleyin.';
  // Hesap doğrulaması ve yarım işlerin geri yüklenmesi tamamlanınca bir kez çalışır.
  // Oturumun kendisi ve tarama motoru içerik betiğinde kalır.
  function girisIzleyici({ hazir, mesgul, isVar, korumada, kurulumGerekli, canli, baslat, planla }) {
    const acik = ayar => ayar?.acik === true && ayar.giriste === true;
    const yeni = (meta, ilerleme) => {
      // Yalnız evrak taraması dosya listesini ve duruşmaları yenilemez; güncelleme sayılmaz.
      const son = Math.max(meta?.updatedAt || 0, !ilerleme?.yalnizEvrak && ilerleme?.endedAt || 0);
      return son > 0 && Date.now() - son < 15 * 60000;
    };
    let etkin = null, deneme = null;
    chrome.storage.onChanged.addListener((degisen, alan) => {
      if (alan === 'local' && degisen[AYAR] && !deneme?.basladi) deneme = null;
    });
    async function dene(d) {
      if (d !== deneme || d.basladi) return;
      const depo = chrome.storage.local;
      if (!acik((await depo.get(AYAR))[AYAR]) || await korumada()) return;
      const meta = (await globalThis.UHDStorage.indexMeta())?.meta;
      /** @type {Record<string, any>} */
      const v = await depo.get(['uhdPrefs', AYAR, 'uhdJob', 'uhdProgress', 'uhdUyapKoruma']);
      if (d !== deneme || !acik(v[AYAR]) || v.uhdUyapKoruma?.durdu || kurulumGerekli(v.uhdPrefs, meta)) return;
      if (v.uhdJob || canli(v.uhdProgress) || yeni(meta, v.uhdProgress)) return;
      const uygun = () => hazir(d.epoch, d.hesap) && !mesgul();
      if (!uygun() || isVar()) { deneme = null; return; }
      // Son depo okuması sırasında sekme gizlenirse görünür olduğunda yeniden yokla.
      // İzin doğrulanana kadar zamanlayıcı da geçici depo hatasını bir kez deneyebilir.
      await baslat(son => {
        if (d !== deneme || !acik(son[AYAR]) || son.uhdUyapKoruma?.durdu || yeni(son.uhdIndex, son.uhdProgress)) return false;
        if (!uygun()) { deneme = null; return false; }
        d.basladi = true;
        return true;
      });
      d.basladi = true;
    }
    return {
      uyandir(epoch) { etkin = epoch; },
      yokla(epoch, hesap) {
        if (!hesap || etkin !== epoch || (deneme?.epoch === epoch && deneme.hesap === hesap)) return;
        if (!hazir(epoch, hesap) || mesgul() || isVar()) return;
        const d = { epoch, hesap, basladi: false };
        deneme = d;
        planla(() => dene(d));
      }
    };
  }
  // Durum satırı dosya veya kişi bilgisi içerebilir. Yalnız bu sabit işaretler dışarı çıkar.
  function taramaDurumu(is, ilerleme) {
    if (is?.paused || is?.stop || ilerleme?.paused || ilerleme?.error) return 'durdu';
    if (is || ilerleme?.running) return 'suruyor';
    if (!ilerleme?.final || ilerleme.cbsScope || ilerleme.yalnizEvrak) return '';
    return ilerleme.warn ? 'eksik' : 'bitti';
  }
  function durumDinle(chrome, storage, tetikle) {
    // Depo her ilerleme adımında yalnız yeni değeri yayınlayabilir. Başlangıç ve duruş bir kez yazılır.
    let sonAdim = '';
    function adimDegisti(p) {
      if (!p) return false;
      const durum = taramaDurumu(null, p), degisti = sonAdim !== durum;
      sonAdim = durum;
      return degisti && (durum === 'suruyor' || durum === 'durdu' || (!durum && p.running === false && !!p.endedAt));
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes) return;
      // Hesaplar aynı hedefi kullanır. Önceki özet yeni hesabın diskte olduğunu göstermez.
      if (Object.hasOwn(changes, 'uhdHesapDuyuru')) { sonAdim = ''; tetikle(false, true); return; }
      const p = changes.uhdProgress?.newValue, adim = adimDegisti(p);
      if ((p?.final === true && p.running === false) || Object.hasOwn(changes, 'uhdDurusmalar') ||
        Object.hasOwn(changes, KAYIT) || changes[AYAR]?.newValue?.acik) tetikle(false);
      else if (adim) void storage.local.get(AYAR).then(d => {
        if (d[AYAR]?.acik && d[AYAR]?.giriste) tetikle(false);
      }).catch(() => {});
      else if (Object.hasOwn(changes, 'uhdIndexRev')) tetikle(true);
    });
  }
  // Eşitleme dosyasını İndirilenler'e yazan iş; hata metnini (başarılıysa boş) döndürür.
  function dosyaYazici({ chrome, arsiv, sure }) {
    const izlenen = new Map();
    chrome.downloads.onChanged.addListener(delta => {
      const durum = delta?.state?.current;
      if (!durum || durum === 'in_progress') return;
      const bitir = izlenen.get(delta.id);
      if (bitir) bitir(durum);
    });
    const indirmeSonu = id => new Promise(resolve => {
      const bitir = durum => { if (izlenen.delete(id)) { clearTimeout(zaman); resolve(durum); } };
      const zaman = setTimeout(() => bitir('zaman'), sure);
      izlenen.set(id, bitir);
      void arsiv.ogeAl(id).then(oge => { if (oge && oge.state !== 'in_progress') bitir(oge.state); });
    });
    return async function indir(json) {
      try {
        const id = await chrome.downloads.download({ url: veriAdresi(json), filename: DOSYA, saveAs: false, conflictAction: 'overwrite' });
        const son = await indirmeSonu(id), oge = await arsiv.ogeAl(id);
        // Dosya diskte kalır; yalnız Chrome'un indirme listesindeki satır kaldırılır (liste her yazımda uzamasın).
        if (son !== 'zaman') await chrome.downloads.erase({ id }).catch(() => {});
        if (son !== 'complete') return YAZILAMADI;
        return String(oge?.filename || '').replace(/\\/g, '/').normalize('NFC').endsWith('/' + DOSYA) ? '' : AD_HATASI;
      } catch { return YAZILAMADI; }
    };
  }
  // Masaüstü bağlantısının işleri: bağla, ayır ve düzenli yoklama. yaz ve tetikle kur()'un eşitleme işleridir.
  function baglantiIsleri({ chrome, storage, kanal, simdi, sirala, yaz, tetikle }) {
    // Masaüstüne bağlan: Chrome'un izin penceresi kullanıcının tıklamasına bağlıdır, ondan önce hiçbir şey beklenmez.
    async function bagla(kod) {
      if (!kanal || !/^\d{6}$/.test(String(kod))) return { ok: false, hata: KOD_HATASI.kod };
      const izin = await chrome.permissions.request({ origins: [KOPRU_IZNI] }).catch(() => false);
      if (!izin) return { ok: false, hata: KOD_HATASI.izin };
      return sirala(async () => {
        const hata = await kanal.esles(String(kod));
        return hata ? { ok: false, hata } : { ok: true, durum: (await yaz(true)).durum };
      });
    }
    async function ayril() {
      await kanal?.ayril();
      const d = (await storage.local.get(DURUM))[DURUM];
      // Özet boşaltılır: liste artık yalnız dosyayla gideceği için bir kez dosyaya yazılır.
      if (nesne(d)) await storage.local.set({ [DURUM]: { at: d.at, dosya: d.dosya, durusma: d.durusma, arsiv: d.arsiv, bayt: d.bayt, ozet: '', hata: d.hata } });
      tetikle(false);
      return { ok: true };
    }
    // Panel açılınca ve UYAP sekmesine dönülünce: yalnız bağlıyken, en çok 5 dakikada bir.
    let sonYoklama = 0;
    async function yoklamaYap() {
      if (simdi() - sonYoklama < YOKLAMA_ARASI || !(await kanal?.bag())) return { ok: false };
      sonYoklama = simdi();
      return yaz(false);
    }
    return { bagla, ayril, yoklamaYap };
  }
  // Service worker tarafı: eşitleme dosyasını yazar, tetikleyicileri ve iletileri dinler.
  function kur({ chrome, storage, bekle = 2000, sure = 30000, simdi = Date.now, getir = (adres, secenek) => globalThis.fetch(adres, secenek) }) {
    const arsiv = arsivKaydi({ chrome, storage }), indir = dosyaYazici({ chrome, arsiv, sure });
    const kanal = storage.masaustu ? masaustuKanali({ chrome, depo: storage.masaustu, getir, simdi }) : null;
    let zamanlayici = null, yalnizDizin = true, kuyruk = Promise.resolve();
    const sirala = is => { const sonraki = kuyruk.then(() => is()); kuyruk = sonraki.catch(() => {}); return sonraki; };
    const acikMi = async () => (await storage.local.get(AYAR))[AYAR]?.acik === true;
    async function yaz(zorla) {
      if (!(await acikMi())) return { ok: false, kapali: true };
      const b = await kanal?.bag() || null, kim = b && await kanal.kimlik(b);
      const d = await storage.local.get(['uhdIndex', 'uhdDurusmalar', 'uhdProgress', 'uhdJob', AYAR, KAYIT, DURUM, GELEN]);
      if (d[AYAR]?.acik !== true) return { ok: false, kapali: true };
      // Liste okunurken hesap değiştiyse başka hesabın iziyle gönderilmez; hesap duyurusu yeni yazıyı zaten tetikler.
      if (b && (await kanal.kimlik(b)).hesap !== kim.hesap) return { ok: false };
      const liste = olustur({ index: d.uhdIndex, durusmalar: d.uhdDurusmalar, arsivler: d[KAYIT], now: simdi() });
      const { json, veri } = sigdir({ ...liste, giriste: d[AYAR].giriste === true, tarama: taramaDurumu(d.uhdJob, d.uhdProgress),
        ...(kim?.iz ? { hesap: kim.iz } : {}) });
      const ozet = await ozetle(veri), durum = { at: simdi(), dosya: veri.dosyalar.length, durusma: veri.durusmalar.length,
        arsiv: veri.dosyalar.reduce((n, x) => n + x.arsivler.length, 0), bayt: bayt(json), ozet, hata: '' };
      // Bağlıyken içerik değişmese de gönderilir: yanıt masaüstünün yeni duruşmalarını getirir. Ulaşılamazsa dosyaya yazılır.
      const yanit = b ? await kanal.gonder(b, veri) : null;
      if (yanit && !yanit.neden) return kanalSonucu(durum, yanit, kim.hesap, d[GELEN]);
      return dosyayaYaz(json, durum, { zorla, onceki: d[DURUM], baglanti: yanit?.neden || '' });
    }
    async function kanalSonucu(durum, { hesap, masaustu, gelen }, sahip, eldeki) {
      const son = { ...durum, yol: 'kopru', hesap, masaustu };
      await storage.masaustu.yaz({ [DURUM]: son, ...(gelen && JSON.stringify(gelen) !== JSON.stringify(eldeki) ? { [GELEN]: gelen } : {}) }, sahip);
      return { ok: true, durum: son };
    }
    async function dosyayaYaz(json, durum, { zorla, onceki, baglanti }) {
      if (!zorla && nesne(onceki) && !onceki.hata && onceki.ozet === durum.ozet) {
        if (baglanti && onceki.baglanti !== baglanti) await storage.local.set({ [DURUM]: { ...onceki, baglanti } });
        return { ok: true, ayni: true, durum: onceki };
      }
      const hata = await indir(json), son = { ...durum, ozet: hata ? '' : durum.ozet, hata, ...(baglanti ? { baglanti } : {}) };
      await storage.local.set({ [DURUM]: son });
      return { ok: !hata, durum: son };
    }
    // Art arda gelen değişiklikler tek yazıda toplanır. Yalnız dizin değiştiyse ve tarama sürüyorsa yazılmaz: tarama ara
    // kayıtları dosyayı defalarca yazdırmasın, bitişi zaten tetikler.
    let yenile = false;
    function tetikle(dizin, zorla = false) {
      if (zorla) yenile = true;
      if (!dizin) yalnizDizin = false;
      if (zamanlayici !== null) return;
      zamanlayici = setTimeout(() => {
        const dizinMi = yalnizDizin, zorunlu = yenile; yenile = false;
        zamanlayici = null; yalnizDizin = true;
        sirala(async () => { if (!(dizinMi && (await storage.local.get('uhdJob')).uhdJob)) await yaz(zorunlu); }).catch(() => {});
      }, bekle);
    }
    durumDinle(chrome, storage, tetikle);
    const baglanti = baglantiIsleri({ chrome, storage, kanal, simdi, sirala, yaz, tetikle });
    // Eşitleme kapatılınca masaüstünden alınan duruşmalar da listeden kalkar.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes?.[AYAR]?.newValue?.acik === false) sirala(() => storage.local.remove(GELEN)).catch(() => {});
    });
    iletileriDinle({ chrome, isler: { 'uhd-senkron-simdi': () => sirala(() => yaz(true)), 'uhd-senkron-yokla': () => sirala(baglanti.yoklamaYap),
      'uhd-masaustu-durum': async () => ({ ok: true, bagli: !!(await kanal?.bag()) }),
      'uhd-masaustu-bagla': msg => baglanti.bagla(msg.kod), 'uhd-masaustu-ayril': () => sirala(baglanti.ayril) } });
    return {
      yaz: zorla => sirala(() => yaz(zorla === true)), arsivBitti: arsiv.bitti,
      // Parçalı indirme alıcısı için: eşitleme açıksa ve plan klasör düzenindeyse parçanın eşitleme klasöründeki yolu.
      parcaYolu: async (job, ad) => (nesne(job?.klasorDuzeni) && await acikMi() ? arsivYolu(job.klasorDuzeni, ad) : null),
      // Testler için: bekleyen zamanlayıcı ve kuyruklar boşalana dek bekler.
      bosta: async () => {
        for (let i = 0; i < 50; i++) {
          const z = zamanlayici, y = kuyruk, k = arsiv.bosta();
          await new Promise(resolve => { setTimeout(resolve, z !== null ? bekle + 1 : 0); });
          await y; await k;
          if (zamanlayici === null && y === kuyruk && k === arsiv.bosta()) return;
        }
      }
    };
  }

  function durumMetni(d, acik, fmtDate, fmtNum) {
    if (!acik) return 'Eşitleme kapalı.';
    if (nesne(d) && d.hata) return `Son eşitleme başarısız: ${d.hata}`;
    if (!nesne(d) || !Number.isFinite(d.at)) return 'Henüz eşitlenmedi.';
    return `Son eşitleme: ${fmtDate(d.at)} · ${fmtNum(d.dosya || 0)} dosya, ${fmtNum(d.durusma || 0)} duruşma, ${fmtNum(d.arsiv || 0)} arşiv`;
  }

  // Bağlantı satırı: neden eşitlenmediği ya da birleştirilmediği açıkça yazılır.
  const BAGLANTI_METNI = {
    kopuk: 'Masaüstü bu bağlantıyı tanımıyor. Yeniden bağlayın.',
    izin: 'Chrome’daki bağlantı izni kaldırılmış. Yeniden bağlayın.',
    kapali: 'Bağlı, ancak Legaluga Masaüstü’ne ulaşılamıyor. Uygulama açılana kadar değişiklikler eşitleme klasörüne yazılır.',
    hata: 'Bağlı, ancak son liste masaüstüne gönderilemedi; eşitleme klasörüne yazıldı.',
    farkli: 'Bağlı. Masaüstü başka bir UYAP hesabıyla taranmış; duruşmalar birleştirilmedi.',
    bilinmiyor: 'Bağlı. Hesapların aynı olduğu doğrulanamadı; duruşmalar birleştirilmedi. İki tarafta da UYAP’a girip yeniden eşitleyin.',
    yok: 'Bağlı. Masaüstünde henüz UYAP taraması yok.'
  };
  function baglantiMetni(d, fmtNum) {
    const neden = d?.baglanti || (d?.yol === 'kopru' ? d.hesap : '');
    if (Object.hasOwn(BAGLANTI_METNI, neden)) return BAGLANTI_METNI[neden];
    if (neden !== 'ayni') return 'Bağlı. İlk eşitleme bekleniyor.';
    const m = nesne(d.masaustu) ? d.masaustu : {};
    return [`Bağlı. Masaüstünde ${fmtNum(m.dosya || 0)} dosya, ${fmtNum(m.durusma || 0)} duruşma var.`,
      m.yalnizMasaustu ? `${fmtNum(m.yalnizMasaustu)} dosya yalnız masaüstünde.` : '', m.yalnizEklenti ? `${fmtNum(m.yalnizEklenti)} dosya yalnız eklentide.` : ''].filter(Boolean).join(' ');
  }
  const ileti = async msg => { try { return await globalThis.chrome.runtime.sendMessage(msg); } catch { return null; } };
  // Ayar kutusunun "Masaüstüne bağla" bölümü. etkinlestir: eşitleme kapalıysa onay alıp açar; yenile: kutunun durumunu tazeler.
  function baglantiBolumu({ el, setNotice, fmtNum, etkinlestir, yenile }) {
    const tus = (ad, metni, ek = {}) => el('button', { class: 'btn sm', type: 'button', 'data-senkron': ad, ...ek }, metni);
    const yazi = el('div', { class: 'hint', 'data-senkron': 'baglanti', role: 'status' });
    const ac = tus('bagla', 'Masaüstüne bağla'), ayir = tus('ayir', 'Bağlantıyı kaldır', { hidden: true });
    const kod = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '7', size: '9', placeholder: '000000',
      'aria-label': 'Masaüstündeki 6 haneli kod', 'data-senkron': 'kod' });
    const gonder = tus('kod-gonder', 'Bağla'), satir = el('div', { class: 'row', hidden: true }, kod, gonder);
    const kilitle = bekle => { ac.disabled = ayir.disabled = kod.disabled = gonder.disabled = bekle; };
    async function tazele(d) {
      const bagli = (await ileti({ type: 'uhd-masaustu-durum' }))?.bagli === true, bozuk = ['kopuk', 'izin'].includes(d?.baglanti);
      satir.hidden = true;
      ayir.hidden = !bagli;
      ac.hidden = bagli && !bozuk;
      ac.textContent = bagli ? 'Yeniden bağla' : 'Masaüstüne bağla';
      yazi.textContent = bagli ? baglantiMetni(d, fmtNum)
        : 'Bağlarsanız dosya ve duruşma listeleri iki yönde kendiliğinden eşitlenir; masaüstünde bulunan yeni duruşmalar burada da görünür. Bağlantı yalnız bu bilgisayar içindedir.';
    }
    const yurut = async is => { kilitle(true); try { await is(); } catch { setNotice('Masaüstü bağlantısı değiştirilemedi. Yeniden deneyin.', 'err'); } finally { kilitle(false); } };
    ac.addEventListener('click', () => yurut(async () => {
      if (!(await etkinlestir())) return;
      satir.hidden = false; ac.hidden = true; kod.disabled = false; kod.value = '';
      yazi.textContent = 'Legaluga Masaüstü’nde Chrome Eklentisi → Eklentiyi bağla’ya basın, çıkan 6 haneli kodu buraya yazın. Chrome izin sorarsa onaylayın.';
      kod.focus();
    }));
    async function bagla() {
      const deger = String(kod.value || '').replace(/\s/g, '');
      if (!/^\d{6}$/.test(deger)) { setNotice('Masaüstündeki 6 haneli kodu yazın.', 'warn'); return; }
      const istek = ileti({ type: 'uhd-masaustu-bagla', kod: deger });
      await yurut(async () => {
        const yanit = await istek;
        if (!yanit?.ok) { setNotice(yanit?.hata || KOD_HATASI.surum, 'err'); return; }
        await yenile();
        setNotice('Legaluga Masaüstü bağlandı.');
      });
    }
    gonder.addEventListener('click', bagla);
    kod.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); void bagla(); } });
    ayir.addEventListener('click', () => yurut(async () => {
      const yanit = await ileti({ type: 'uhd-masaustu-ayril' });
      await yenile();
      if (yanit?.ok) setNotice('Masaüstü bağlantısı kaldırıldı. Eşitleme açık kaldıkça liste yalnız klasöre yazılır.');
      else setNotice('Masaüstü bağlantısı kaldırılamadı. Yeniden deneyin.', 'err');
    }));
    return { kutu: el('div', null, yazi, el('div', { class: 'row' }, ac, ayir), satir), tazele };
  }
  // Panel açılınca ve UYAP sekmesine dönülünce masaüstünün yeni duruşmalarını ister; eşitleme kapalıysa ileti gönderilmez.
  let sonYokla = 0;
  async function yokla() {
    if (Date.now() - sonYokla < YOKLAMA_ARASI) return;
    sonYokla = Date.now();
    const ayar = /** @type {{acik?: boolean}} */ ((await globalThis.chrome.storage.local.get([AYAR]))[AYAR]);
    if (ayar?.acik === true) await ileti({ type: 'uhd-senkron-yokla' });
  }

  // Ayarlar ekranındaki kutu. el, onayIste, setNotice, fmtDate, fmtNum arayüzün kendi yardımcılarıdır.
  function ayarKutusu({ el, root, onayIste, setNotice, fmtDate, fmtNum = String }) {
    const depo = globalThis.chrome.storage.local;
    const kutu = el('input', { type: 'checkbox', 'data-senkron': 'acik' });
    const giriste = el('input', { type: 'checkbox', 'data-senkron': 'giriste' });
    const dugme = el('button', { class: 'btn sm', type: 'button', 'data-senkron': 'simdi',
      title: 'Dosya künyelerini ve duruşma bilgilerini eşitleme klasörüne şimdi yeniden yazar.' }, 'Şimdi eşitle');
    const durum = el('div', { class: 'hint', 'data-senkron': 'durum', role: 'status' });
    let ayarAni;
    const beklet = bekle => {
      kutu.disabled = bekle;
      giriste.disabled = dugme.disabled = bekle || !kutu.checked;
    };
    beklet(true);
    const tazele = async () => {
      /** @type {Record<string, any>} */
      const v = await depo.get([AYAR, DURUM]);
      ayarAni = v?.[AYAR]?.at;
      kutu.checked = v?.[AYAR]?.acik === true;
      giriste.checked = kutu.checked && v?.[AYAR]?.giriste === true;
      beklet(false);
      durum.textContent = durumMetni(v?.[DURUM], kutu.checked, fmtDate, fmtNum);
      await baglanti.tazele(v?.[DURUM]);
    };
    const onayAl = () => onayIste(root, { baslik: 'Legaluga Masaüstü ile eşitlensin mi?',
      ileti: `${UYARI} Taraf ve müvekkil adları yazılmaz. Bu klasöre erişebilen herkes dosyaları okuyabilir.`, onay: 'Eşitlemeyi aç' });
    const baglanti = baglantiBolumu({ el, setNotice, fmtNum, yenile: () => tazele(), etkinlestir: async () => {
      if (kutu.checked) return true;
      if (!(await onayAl())) return false;
      await depo.set({ [AYAR]: { acik: true, giriste: false, at: Date.now() } });
      await tazele();
      return true;
    } });
    const esitle = async () => {
      beklet(true);
      let yanit = null;
      try { yanit = await globalThis.chrome.runtime.sendMessage({ type: 'uhd-senkron-simdi' }); } catch { /* aşağıda bildirilir */ }
      await tazele().catch(() => beklet(false));
      if (yanit?.ok) setNotice(yanit.durum?.yol === 'kopru' ? 'Legaluga Masaüstü ile eşitlendi.' : 'Eşitleme dosyası İndirilenler/Legaluga-Senkron klasörüne yazıldı.');
      else setNotice(yanit?.durum?.hata || 'Eşitleme yapılamadı. Chrome’un indirme iznini ve İndirilenler klasörünü denetleyip yeniden deneyin.', 'err');
    };
    kutu.addEventListener('change', async () => {
      const acik = kutu.checked;
      beklet(true);
      try {
        if (acik && !(await onayAl())) {
          kutu.checked = false; return;
        }
        await depo.set({ [AYAR]: { acik, giriste: false, at: Date.now() } });
        giriste.checked = false;
        if (acik) await esitle();
        else { await tazele(); setNotice('Eşitleme kapatıldı. Legaluga-Senkron klasöründeki dosyalar silinmedi.'); }
      } catch {
        await tazele().catch(() => { kutu.checked = !acik; });
        setNotice('Eşitleme ayarı kaydedilemedi.', 'err');
      } finally { beklet(false); }
    });
    giriste.addEventListener('change', async () => {
      const secim = giriste.checked;
      beklet(true);
      try {
        // Başka bir sekmede değiştirilen eşitleme tercihini eski ekranla yeniden açma.
        const mevcut = /** @type {{acik?: boolean, at?: number}} */ ((await depo.get([AYAR]))[AYAR]);
        if (mevcut?.acik !== true || mevcut.at !== ayarAni) {
          await tazele();
          setNotice('Eşitleme ayarı değişti. Güncel seçimi kontrol edin.', 'warn');
          return;
        }
        const at = Date.now();
        await depo.set({ [AYAR]: { acik: true, giriste: secim, at } });
        ayarAni = at;
        setNotice(secim ? 'Girişte dosya taraması açıldı.' : 'Girişte dosya taraması kapatıldı.');
      } catch {
        await tazele().catch(() => { giriste.checked = !secim; });
        setNotice('Girişte dosya taraması ayarı kaydedilemedi.', 'err');
      } finally { beklet(false); }
    });
    dugme.addEventListener('click', esitle);
    tazele().catch(() => setNotice('Eşitleme ayarı okunamadı. Ayarları yeniden açın.', 'err'));
    return kutuDuzeni({ el, kutu, giriste, dugme, durum, baglanti: baglanti.kutu });
  }
  function kutuDuzeni({ el, kutu, giriste, dugme, durum, baglanti }) {
    return el('div', { class: 'box', 'data-senkron': 'kutu' },
      el('label', { class: 'check' }, kutu, el('div', null, el('div', null, 'Legaluga Masaüstü ile eşitle'),
        el('div', { class: 'hint' }, `${UYARI} Açıkken arşivler klasör düzeninde indirilir ve bu klasöre kaydedilir. Kapatınca yeni yazı durur; klasördeki dosyalar silinmez.`))),
      el('label', { class: 'check' }, giriste, el('div', null, el('div', null, 'Girişte dosyaları çek'),
        el('div', { class: 'hint' }, 'UYAP’a girdiğinizde veya sekmeyi yeniden açtığınızda seçtiğiniz kapsam taranır. Sekme görünür ve hesabınız doğrulanmış olmalı. '
          + 'Son güncellemeden bu yana 15 dakika geçmediyse tarama atlanır. Dosya listesi bu bilgisayara şifresiz kaydedilir. Evrak içerikleri kendiliğinden indirilmez.'))),
      el('div', { class: 'row' }, dugme),
      durum,
      baglanti,
      el('div', { class: 'hint' }, 'Chrome’da “İndirmeden önce her dosyanın nereye kaydedileceğini sor” seçeneği açıksa eşitleme her yazımda pencere açabilir; bu seçenek kapalıyken kullanın.'));
  }

  // Service worker'da kur() ile dolar; sayfalarda null kalır.
  let calisan = null;
  const api = Object.freeze({ KLASOR, DOSYA, AYAR, KAYIT, DURUM, AZAMI_BAYT, UYARI, olustur, sigdir, veriAdresi, goreliYol, arsivKlasoru, arsivYolu,
    kur, ayarKutusu, girisIzleyici, hesapIzi, imza, gelenDurusmalar, yokla,
    parcaYolu: async (job, ad) => (calisan ? calisan.parcaYolu(job, ad) : null),
    arsivBitti: async (fileKey, tamYol) => (calisan ? calisan.arsivBitti(fileKey, tamYol) : false) });
  if (typeof document === 'undefined' && globalThis.chrome?.downloads?.onChanged && globalThis.UHDStorage)
    calisan = kur({ chrome: globalThis.chrome, storage: globalThis.UHDStorage });
  globalThis.UHDMasaustuSenkron = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
