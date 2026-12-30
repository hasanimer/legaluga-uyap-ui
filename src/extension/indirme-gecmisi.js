'use strict';
/* global module */
// İndirme geçmişi: toplu (parçalı) ve tek ZIP indirmelerinin özeti, hesaba bağlı şifreli depoda (uhdIndirmeler) kullanıcı
// "Kaldır"a basana kadar durur. Bitmiş, yarım kalmış ve hata veren indirmeler de listelenir. Her UYAP sekmesi yalnız kendi
// sürdürdüğü işleri yazar; depo yazısı bütün sekmelere yayınlandığı için İndirmeler ekranı her sekmede canlı eşittir.
// Süren işin sahibi (sekme oturumu) düzenli nabız yazar; nabzı kesilen ya da sekmesi kapanan iş "Yarım kaldı" görünür ve
// herhangi bir UYAP sekmesinden kaldığı yerden sürdürülebilir. Evrak içeriği, evrak listesi ve UYAP kimliği burada tutulmaz:
// yalnız dosya etiketi (dosya no, birim), sayılar, durum ve son parçanın Chrome indirme kimliği.
// Saf işlevler (oge, uygula, birlestir) hem service worker'daki depo aracısında hem içerik betiğinde çalışır.
(() => {
  'use strict';
  if (globalThis.UHDIndirmeGecmisi) return;
  const ANAHTAR = 'uhdIndirmeler', AZAMI = 1000;
  // Arka plandaki sekmede Chrome zamanlayıcıları dakikada bire kadar seyrekleşir: nabız 15 sn'de bir istense de dakikalarca
  // gecikebilir. Sahipsiz sayma eşiği bu yüzden geniştir; kapanan sekmeyi service worker ayrıca hemen bildirir.
  const NABIZ_MS = 15000, SAHIPSIZ_MS = 150000, YAZI_MS = 1000;
  const DURUMLAR = new Set(['queued', 'running', 'paused', 'complete', 'error']);
  const EVRELER = new Set(['waiting', 'fetching', 'packing', 'saving', 'idle']);
  const TAKILMA = new Set(['bos', 'buyuk', 'reddedildi', 'sunucu', 'zaman']);
  const metin = (value, max) => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const sayi = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const kimlik = (value, max = 100) => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value) ? value : '';
  const nesne = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const aktif = item => !!item && (item.status === 'queued' || item.status === 'running' || (item.phase !== 'idle' && !item.persistentPending));
  // Kendiliğinden yeniden denemeyi bekleyen iş (UYAP yanıt vermedi, oturum düştü): zamanlayıcısı sahibinin sekmesindedir.
  // Sahibi kapanır ya da çökerse söz tutulamaz; iş "Yarım kaldı" olur ve sözün metni silinir.
  const bekler = item => !!item && item.status === 'paused' && item.retryAt > 0;
  const SOZ = /\s*(?:(?:UYAP’a yeniden girdiğinizde|Saat \d{1,2}[:.]\d{2} civarında) kaldığı yerden kendiliğinden sürecek|İndirme onayınızı bekliyor; sürdürmek için “Kaldığı yerden devam et”e basın)\.$/u;
  const sozsuz = error => typeof error === 'string' ? error.replace(SOZ, '') : '';

  function takilma(value) {
    if (!nesne(value) || !TAKILMA.has(value.neden) || !kimlik(value.jobId) || !Number.isSafeInteger(value.cursor) || value.cursor < 0) return null;
    return { jobId: value.jobId, cursor: value.cursor, neden: value.neden, tur: metin(value.tur, 200), tarih: metin(value.tarih, 40) };
  }
  function sonParca(value) {
    if (!nesne(value)) return null;
    const downloadId = Number.isSafeInteger(value.downloadId) && value.downloadId >= 0 ? value.downloadId : null;
    return { downloadId, filename: metin(value.filename, 300), completedAt: sayi(value.completedAt) };
  }
  // koruma: işi UYAP korumasının durdurduğu an; yalnız duran işte bulunur.
  const duran = status => status === 'paused' || status === 'error';
  const korumaIzi = (status, at) => duran(status) && sayi(at) ? { koruma: sayi(at) } : {};
  // Depoya girecek tek özet; geçersiz alan sessizce atılır, anahtarı ya da dosyası geçersiz kayıt hiç girmez.
  function oge(value) {
    if (!nesne(value)) return null;
    const tur = value.tur === 'zip' ? 'zip' : 'bulk';
    const fileKey = kimlik(value.fileKey, 500);
    if (!fileKey || value.anahtar !== (tur === 'zip' ? 'zip:' + fileKey : fileKey)) return null;
    const status = DURUMLAR.has(value.status) ? value.status : 'paused';
    const sahip = nesne(value.sahip) && kimlik(value.sahip.oturum, 64) ? { oturum: value.sahip.oturum,
      sekme: Number.isSafeInteger(value.sahip.sekme) ? value.sahip.sekme : null, nabiz: sayi(value.sahip.nabiz), ...(value.sahip.kapandi === true ? { kapandi: true } : {}) } : null;
    const istek = nesne(value.istek) && value.istek.tur === 'duraklat' && kimlik(value.istek.no, 64) ? { tur: 'duraklat', no: value.istek.no, at: sayi(value.istek.at) } : null;
    const total = sayi(value.total);
    return { anahtar: value.anahtar, tur, fileKey, id: kimlik(value.id) || '',
      rec: { dosyaNo: metin(value.rec?.dosyaNo, 100), birimAdi: metin(value.rec?.birimAdi, 220) },
      status, phase: EVRELER.has(value.phase) ? value.phase : 'idle',
      saved: Math.min(sayi(value.saved), total || sayi(value.saved)), total, skipped: sayi(value.skipped), missing: sayi(value.missing),
      skippedEk: Math.min(sayi(value.skippedEk), sayi(value.skipped)), dusen: sayi(value.dusen), karisik: sayi(value.karisik),
      inPart: sayi(value.inPart), partCount: sayi(value.partCount), partBytes: sayi(value.partBytes),
      currentTitle: metin(value.currentTitle, 220), error: metin(value.error, 400),
      elapsedMs: sayi(value.elapsedMs), etaMs: sayi(value.etaMs), restUntil: sayi(value.restUntil), retryAt: sayi(value.retryAt),
      ...korumaIzi(status, value.koruma),
      persistentPending: value.persistentPending === true, stuck: status === 'error' ? takilma(value.stuck) : null,
      lastPart: sonParca(value.lastPart), updatedAt: sayi(value.updatedAt), basladi: sayi(value.basladi), sahip, istek };
  }
  // Motor ya da tek ZIP izleyicisinin özeti (indirme-panel'in okuduğu biçim) depo özetine çevrilir.
  function ozetten(state, /** @type {{ oturum?: string, now?: number }} */ { oturum = '', now = Date.now() } = {}) {
    if (!nesne(state)) return null;
    const zip = state.kind === 'zip';
    return oge({ ...state, tur: zip ? 'zip' : 'bulk', anahtar: zip ? 'zip:' + state.fileKey : state.fileKey,
      updatedAt: sayi(state.updatedAt) || now, sahip: oturum ? { oturum, nabiz: now } : null, istek: null });
  }
  function dizin(value) {
    const out = { v: 1, ogeler: {} };
    if (!nesne(value) || !nesne(value.ogeler)) return out;
    for (const [anahtar, item] of Object.entries(value.ogeler)) {
      const temiz = oge(item);
      if (temiz && temiz.anahtar === anahtar) out.ogeler[anahtar] = temiz;
    }
    return out;
  }
  // Canlı sahip: nabzı taze, sekmesi kapanmamış etkin iş. Nabzı kesilen etkin iş sahipsizdir (sekme çöktü, kapandı ya da donuk).
  // Çok ilerideki nabız da öyledir: bilgisayar saati ileriyken yazılmıştır; süren iş nabzını düzelen saatle yeniler.
  const canli = (item, now) => (aktif(item) || bekler(item)) && !!item.sahip && !item.sahip.kapandi && Math.abs(now - item.sahip.nabiz) <= SAHIPSIZ_MS;
  const sahipsiz = (item, now) => aktif(item) && !canli(item, now);
  // Fazla kayıt yalnız en eski bitmiş kayıtlardan düşer (AZAMI güvenlik sınırıdır; süren ve yarım iş düşmez).
  function sinirla(ogeler, now) {
    const adlar = Object.keys(ogeler);
    if (adlar.length <= AZAMI) return;
    const eski = adlar.filter(a => !aktif(ogeler[a]) && !sahipsiz(ogeler[a], now) && (ogeler[a].status === 'complete' || ogeler[a].tur === 'zip'))
      .sort((a, b) => ogeler[a].updatedAt - ogeler[b].updatedAt);
    for (const a of eski.slice(0, adlar.length - AZAMI)) delete ogeler[a];
  }
  // kaydet: sekmenin yazdığı özetler. Canlı başka sahibin işine, ondan ileri olmayan özet yazılamaz (aynı dosyayı bekleyen
  //   öteki sekmenin "başka sekmede sürüyor" sonucu sürenin üstüne yazılmasın). Diske kaydedilen sayı, aynı planda geri gitmez.
  //   Başka sekmenin duraklatma isteği, sahibi onu gördüğünü bildirene (istekTamam) kadar korunur.
  // Aynı sekmeden yeni oturum (sayfa yenilendi ya da başka sayfaya geçildi): eski sayfa artık yoktur, yeni sayfa sahiptir.
  // Tek ZIP'in planı yoktur. İki bağımsız indirmede boş kimlikler aynı plan anlamına gelmez.
  const uzakEzilmez = (prev, item, now, sekme) => !!prev && canli(prev, now) && prev.sahip.oturum !== item.sahip?.oturum &&
    !(Number.isSafeInteger(sekme) && prev.sahip.sekme === sekme) && !(item.tur === 'bulk' && prev.id === item.id && item.saved > prev.saved);
  // Duraklatma isteği yalnız gönderildiği oturumun aynı planı sürerken geçerlidir; sahip, plan ya da durum değişince düşer.
  const istekKalir = (prev, item, ham) => !!prev?.istek && !!prev.sahip && prev.sahip.oturum === item.sahip?.oturum && prev.id === item.id &&
    aktif(item) && ham.istekTamam !== prev.istek.no;
  function ayniPlandan(item, prev) {
    if (!prev || prev.id !== item.id || item.tur !== 'bulk') return;
    item.saved = Math.max(item.saved, prev.saved); item.partCount = Math.max(item.partCount, prev.partCount);
    item.skipped = Math.max(item.skipped, prev.skipped); item.skippedEk = Math.max(item.skippedEk, prev.skippedEk); item.dusen = item.dusen || prev.dusen;
    item.karisik = Math.max(item.karisik, prev.karisik);
    if (!item.lastPart || (prev.lastPart && prev.lastPart.completedAt > item.lastPart.completedAt)) item.lastPart = prev.lastPart;
  }
  function kaydetGecisi(ogeler, islem, now, koy) {
    for (const ham of Array.isArray(islem.ogeler) ? islem.ogeler.slice(0, 100) : []) {
      const item = oge(ham);
      if (!item) continue;
      const prev = ogeler[item.anahtar];
      if (item.sahip && Number.isSafeInteger(islem.sekme)) item.sahip.sekme = islem.sekme;
      if (uzakEzilmez(prev, item, now, islem.sekme)) continue;
      ayniPlandan(item, prev);
      item.basladi = (prev?.id === item.id && prev.basladi) || item.basladi || item.updatedAt || now;
      item.istek = istekKalir(prev, item, ham) ? prev.istek : null;
      koy(item.anahtar, item);
    }
  }
  // plan: service worker'da kurulan plan (etiketiyle, plan yazısıyla aynı commit'te). yalnizYoksa: geçmişte kaydı olmayan eski
  // planın bir kez özetlenmesi. Parça kayıtları geçmişe yazılmaz; ilerlemeyi işin sahibi sekme yazar.
  const etiket = rec => nesne(rec) && rec.dosyaNo ? rec : null;
  // skippedEk: notla geçilenlerin kaçı ek; dusen: planda aynı bilgileri taşıdığı için ayrı hedef olamayan evrak sayısı; karisik: ayırt
  // edilemeyen eşlerinden hepsinin indiği doğrulanamayanlar.
  function planSayilari(job) {
    const parts = Array.isArray(job.parts) ? job.parts : [], total = job.targets.length;
    const topla = alan => parts.flatMap(part => Array.isArray(part?.[alan]) ? part[alan] : []), atlanan = topla('skipped');
    return { parts, son: parts.at(-1), total, saved: Math.min(sayi(job.cursor), total), skipped: atlanan.length,
      skippedEk: atlanan.filter(i => job.targets[i]?.ana != null).length, dusen: sayi(job.dusen), karisik: topla('karisik').length };
  }
  function planGecisi(ogeler, islem, now, koy) {
    const job = nesne(islem.job) ? islem.job : null, fileKey = kimlik(job?.fileKey, 500);
    if (!fileKey || !kimlik(job.id) || !Array.isArray(job.targets) || (islem.yalnizYoksa && ogeler[fileKey])) return;
    const prev = ogeler[fileKey], ayni = !!prev && prev.id === job.id, { parts, son, total, saved, skipped, skippedEk, dusen, karisik } = planSayilari(job);
    const base = ayni ? prev : { anahtar: fileKey, tur: 'bulk', fileKey, id: job.id, rec: prev?.rec, status: 'paused', phase: 'idle',
      saved: 0, partCount: 0, skipped: 0, skippedEk: 0, karisik: 0, updatedAt: 0, basladi: sayi(job.createdAt) || now };
    const rec = etiket(islem.rec) || base.rec, bitti = saved === total && !job.pendingDownload;
    const item = oge({ ...base, rec, total, saved: Math.max(saved, base.saved), partCount: Math.max(parts.length, base.partCount),
      skipped: Math.max(skipped, base.skipped), skippedEk: Math.max(skippedEk, base.skippedEk), dusen, karisik: Math.max(karisik, base.karisik), persistentPending: !!job.pendingDownload,
      lastPart: son ? { downloadId: son.downloadId, filename: son.filename, completedAt: son.completedAt } : base.lastPart,
      status: bitti ? 'complete' : base.status, phase: bitti ? 'idle' : base.phase, error: bitti ? '' : base.error,
      updatedAt: Math.max(sayi(job.updatedAt), base.updatedAt) || now });
    if (item) koy(fileKey, item);
  }
  const GECISLER = {
    kaydet: kaydetGecisi,
    plan: planGecisi,
    sil(ogeler, islem, now, koy) { if (Object.hasOwn(ogeler, islem.anahtar)) koy(islem.anahtar, undefined); },
    planSil(ogeler, islem, now, koy) {
      const prev = ogeler[islem.fileKey];
      if (prev && prev.tur === 'bulk' && (!islem.id || prev.id === islem.id)) koy(islem.fileKey, undefined);
    },
    istek(ogeler, islem, now, koy) {
      const prev = ogeler[islem.anahtar], no = kimlik(islem.no, 64);
      if (prev && no && aktif(prev)) koy(islem.anahtar, { ...prev, istek: { tur: 'duraklat', no, at: now } });
    },
    // Sekme kapandı (oturum yok) ya da aynı sekmede yeni sayfa açıldı (oturum: yeni sayfanınki; ona ait kayıtlar kalır).
    sekmeKapandi(ogeler, islem, now, koy) {
      if (!Number.isSafeInteger(islem.sekme)) return;
      for (const [anahtar, item] of Object.entries(ogeler)) {
        if (item.sahip?.sekme !== islem.sekme || item.sahip.kapandi || item.sahip.oturum === islem.oturum || !(aktif(item) || bekler(item))) continue;
        koy(anahtar, { ...item, ...(bekler(item) ? { retryAt: 0, error: sozsuz(item.error) } : {}), istek: null, sahip: { ...item.sahip, kapandi: true } });
      }
    }
  };
  // Depo aracısındaki saf geçiş. Değişiklik yoksa aynı nesne döner (yazı yapılmaz).
  function uygula(onceki, islem, now = Date.now()) {
    const gecis = nesne(islem) && Object.hasOwn(GECISLER, islem.tur) ? GECISLER[islem.tur] : null;
    if (!gecis) return onceki;
    const ogeler = { ...dizin(onceki).ogeler };
    let degisti = false;
    const koy = (anahtar, item) => {
      if (item === undefined) { delete ogeler[anahtar]; degisti = true; }
      else if (JSON.stringify(ogeler[anahtar]) !== JSON.stringify(item)) { ogeler[anahtar] = item; degisti = true; }
    };
    gecis(ogeler, islem, now, koy);
    if (!degisti) return onceki;
    sinirla(ogeler, now);
    return { v: 1, ogeler };
  }
  // Depodaki özetin ekrandaki hâli: başka sekmede canlı süren iş "uzak", sahipsiz etkin iş "Yarım kaldı" (yarim).
  function kayittanDurum(item, oturum, now) {
    const zip = item.tur === 'zip';
    const state = { ...item, kind: zip ? 'zip' : 'bulk', key: item.anahtar, rec: { ...item.rec } };
    // Kendiliğinden devam bekleyen iş sahibi olmadan kaldı (sekme kapandı, nabız kesildi): "Yarım kaldı", söz metni silinir.
    if ((bekler(item) && !canli(item, now)) || (item.status === 'paused' && item.sahip?.kapandi)) Object.assign(state, { yarim: true, retryAt: 0, error: sozsuz(item.error) });
    if (aktif(item) && canli(item, now) && item.sahip.oturum !== oturum) state.uzak = true;
    else if (aktif(item)) Object.assign(state, { status: zip ? 'error' : 'paused', phase: 'idle', yarim: true, inPart: 0, partBytes: 0, etaMs: 0, restUntil: 0, currentTitle: '',
      error: zip ? 'Tek ZIP indirmesi sekme kapandığı için tamamlanamadı. Dosyayı açıp yeniden indirin.' : item.error });
    delete state.sahip; delete state.istek;
    return state;
  }
  // Bu sekmenin özeti depodakinin yerine geçer mi: burada süren iş, başka sekmede sürmeyen daha yeni özet ya da yarım kaydın planı.
  const yerelGecer = (local, prev) => !prev || aktif(local) || (!prev.uzak && (local.updatedAt || 0) >= (prev.updatedAt || 0)) ||
    (!!prev.yarim && local.status !== 'complete');
  // Sayfa yenilenince motor yalnız planı bilir; aynı planı korumanın durdurduğu bilgisi depodaki özetten gelir.
  const korumaSurer = (local, prev) => !local.koruma && !!prev?.koruma && prev.id === local.id && !aktif(local) && duran(local.status);
  // İndirmeler ekranının listesi: depodaki özetler ve bu sekmenin bellekteki işleri. Bu sekmede süren iş yerel özetle,
  // başka sekmede canlı süren iş depodaki özetle gösterilir. Sıra: önce süren işler, sonra en son güncellenen.
  // Kart anahtarı indirme-panel'deki gibidir (tek ZIP "zip:" ile başlar).
  function birlestir(yerel, kayitli, { oturum = '', now = Date.now() } = {}) {
    const out = new Map();
    for (const item of Object.values(dizin(kayitli).ogeler)) out.set(item.anahtar, kayittanDurum(item, oturum, now));
    for (const local of Array.isArray(yerel) ? yerel : []) {
      if (!nesne(local) || typeof local.fileKey !== 'string' || !local.fileKey) continue;
      const key = local.kind === 'zip' ? 'zip:' + local.fileKey : local.fileKey, prev = out.get(key);
      if (!yerelGecer(local, prev)) continue;
      const state = { ...local, key, rec: { ...local.rec } };
      // Sekme yerelde yalnız planı izliyorsa (Toplu İndir sekmesi açıldı) depodaki yarım bilgi ve son hata korunur.
      if (prev?.yarim && !aktif(local) && local.status === 'paused') { state.yarim = true; state.error = state.error || prev.error; }
      if (korumaSurer(local, prev)) state.koruma = prev.koruma;
      if (prev?.basladi) state.basladi = prev.basladi;
      out.set(key, state);
    }
    const etkin = s => (s.uzak || aktif(s)) && !s.yarim;
    return [...out.values()].sort((a, b) => Number(etkin(b)) - Number(etkin(a)) || (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  const yerelAnahtar = s => s.kind === 'zip' ? 'zip:' + s.fileKey : s.fileKey;
  const imza = item => JSON.stringify([item.status, item.phase, item.saved, item.total, item.inPart, item.partCount, item.partBytes, item.error, item.currentTitle,
    item.skipped, item.missing, item.persistentPending, item.restUntil, item.retryAt, item.stuck, item.lastPart, item.id, item.rec, item.koruma]);
  // Eşitleyicinin yazı yolu (d: esitle'nin durumu). Yazılar sırayla gider: eski özet yenisinin ardından depoya varamaz.
  function bosalt(d) {
    if (d.zamanlayici) { d.clearT(d.zamanlayici); d.zamanlayici = null; }
    if (!d.bekleyen.size || d.kapali) return d.yaziZinciri;
    const ogeler = [...d.bekleyen.values()]; d.bekleyen.clear();
    // Yazılamadı (depo kapalı, hesap değişti): imza unutulur, sonraki değişiklikte yeniden denenir.
    const { epoch } = d;   // özetlerin ait olduğu sürüm: zincirde beklerken veriler silinirse yazı reddedilir
    d.yaziZinciri = d.yaziZinciri.then(() => d.kaydet(ogeler, epoch === undefined ? d.epoch : epoch)).catch(err => {
      for (const item of ogeler) d.yazilan.delete(item.anahtar);
      if (err?.code === 'gec-yazi' && d.epochOku) return surumYenile(d);
    });
    return d.yaziZinciri;
  }
  function planla(d, item, hemen) {
    const tamam = d.istekTamam.get(item.anahtar);
    d.bekleyen.set(item.anahtar, tamam ? { ...item, istekTamam: tamam } : item);
    if (hemen) void bosalt(d);
    else if (!d.zamanlayici) d.zamanlayici = d.setT(() => { d.zamanlayici = null; void bosalt(d); }, YAZI_MS);
  }
  // Bu sekmede süren iş (ve bitişindeki son durum) yazılır; depoda hiç kaydı olmayan iş bir kez yazılır. Sürmeyen, yalnız
  // izlenen plan (Toplu İndir sekmesi açıldı) depodaki başka sekmenin özetini ezmez. zorla: nabız (süren iş yeniden yazılır).
  // İlk okumadan önce yalnız süren iş yazılır; depoda olup olmadığı henüz bilinmiyor.
  // Veriler silinmeden önce başlamış iş (silinen) yazılmaz; aynı kartta yeni iş başlayınca (kimlik değişti ya da bitip yeniden sürdü) yazılır.
  function silinmisIs(d, item, a) {
    const eski = d.silinen.get(item.anahtar);
    if (!eski) return false;
    if (eski.id === item.id && !(a && eski.bitti)) { if (!a) eski.bitti = true; return true; }
    d.silinen.delete(item.anahtar);
    return false;
  }
  // Yerel verilerin sürümü değişti: veriler silindi, yedekten dönüldü ya da hesap değişti. Bu sekmenin işleri depoya geri yazılmaz;
  // yalnız depoda kaydı duran aynı iş (yedekten dönüş) yazılmayı sürdürür.
  function epochDegisti(d, epoch) {
    d.epoch = epoch ?? null;
    for (const s of d.yerelListe()) {
      const item = ozetten(s, { oturum: d.oturum, now: d.now() });
      if (!item) continue;
      d.silinen.set(item.anahtar, { id: item.id, bitti: !aktif(item), benim: d.benim.has(item.anahtar) });
      for (const m of [d.bekleyen, d.yazilan, d.benim]) m.delete(item.anahtar);
    }
    if (d.silinen.size) void Promise.resolve().then(d.oku).then(yeni => {
      const { ogeler } = dizin(yeni);
      // Kaydı duran iş yine bu sekmenindir: bu arada bittiyse son durumu da yazılır.
      for (const [k, eski] of d.silinen) if (ogeler[k]?.id === eski.id) { d.silinen.delete(k); if (eski.benim) d.benim.add(k); }
      yerelYaz(d);
    }).catch(() => {});
  }
  // Sürüm yayınını kaçırmış sekme (tarayıcının geri/ileri önbelleğinden dönen sayfa, gec-yazi ile reddedilen yazı) sürümü yeniden okur.
  const surumYenile = d => Promise.resolve().then(d.epochOku).then(epoch => {
    if (!d.kapali && d.epoch !== undefined && (epoch ?? null) !== d.epoch) epochDegisti(d, epoch);
  }).catch(() => {});
  const yazilir = (d, a, k) => a || d.benim.has(k) || (d.okundu && !d.kayitli.ogeler[k]);
  function yerelYaz(d, zorla = false) {
    if (d.kapali) return;
    const simdi = d.now();
    let surer = false;
    for (const s of d.yerelListe()) {
      const item = ozetten(s, { oturum: d.oturum, now: simdi });
      if (!item) continue;
      const a = aktif(item);
      if (silinmisIs(d, item, a)) continue;
      const nabizli = a || bekler(item), k = item.anahtar, onceki = d.yazilan.get(k);
      if (a) d.benim.add(k);
      surer ||= nabizli;
      if (!yazilir(d, a, k)) continue;
      const i = imza(item);
      if (i === onceki && !(zorla && nabizli)) continue;
      d.yazilan.set(k, i);
      planla(d, item, !onceki || JSON.parse(onceki)[0] !== item.status);
      if (!a) d.benim.delete(k);
    }
    if (surer && !d.nabiz) d.nabiz = d.setI(() => yerelYaz(d, true), NABIZ_MS);
    else if (!surer && d.nabiz) { d.clearI(d.nabiz); d.nabiz = null; }
  }
  function depoDegisti(d, yeni) {
    const eski = d.kayitli;
    d.kayitli = dizin(yeni); d.okundu = true;
    const yerel = new Map(d.yerelListe().map(s => [yerelAnahtar(s), s]));
    // Başka sekmeden gelen duraklatma isteği yalnız bu sekmede süren işe uygulanır, bir kez.
    for (const [k, item] of Object.entries(d.kayitli.ogeler)) {
      const s = yerel.get(k);
      if (!item.istek || item.sahip?.oturum !== d.oturum || !aktif(s) || d.istekTamam.get(k) === item.istek.no) continue;
      d.istekTamam.set(k, item.istek.no); d.yazilan.delete(k);
      try { d.duraklat(k); } catch { /* iş zaten durmuş olabilir */ }
    }
    // Başka sekmede "Kaldır"a basıldı: burada sürmeyen aynı kayıt bellekten de çıkar.
    for (const k of Object.keys(eski.ogeler)) if (!d.kayitli.ogeler[k]) {
      const s = yerel.get(k);
      d.yazilan.delete(k); d.benim.delete(k); d.istekTamam.delete(k);
      if (s && !aktif(s)) { try { d.unut(k); } catch { /* süren iş kalır */ } }
    }
    // Başka sekmede süren işin sahipsize dönüşü depo değişikliği getirmez; liste ara ara yeniden çizilir.
    const uzakVar = Object.values(d.kayitli.ogeler).some(item => aktif(item));
    if (uzakVar && !d.tazele) d.tazele = d.setI(d.yay, 30000);
    else if (!uzakVar && d.tazele) { d.clearI(d.tazele); d.tazele = null; }
    yerelYaz(d); d.yay();
  }
  // İçerik betiğindeki eşitleyici. Bağımlılıklar parametredir (depo, motor listesi, zamanlayıcılar); evrak ya da UYAP'a dokunmaz.
  //   oku(): depodaki dizin (ilk açılış), kaydet(ogeler): özetleri yazar, dinle(fn): depo değişikliğinde yeni dizinle çağırır,
  //   dinle'nin ikinci işlevi yerel veri sürümü (uhdScanEpoch) değişince çağrılır; epochOku(): açılıştaki sürüm,
  //   yerelListe()/yerelDinle(fn): bu sekmenin motor ve tek ZIP özetleri, duraklat(anahtar): başka sekmenin isteğiyle durdurur,
  //   unut(anahtar): başka sekmede kaldırılan, burada sürmeyen kaydı bellekten atar.
  function esitle(o) {
    // d.setI(...) gibi çağrılarda alıcı d olur. Chrome kendi zamanlayıcıları için pencereyi bekler.
    const d = { ...o, now: o.now || Date.now,
      setT: o.setTimeout || setTimeout.bind(globalThis), clearT: o.clearTimeout || clearTimeout.bind(globalThis),
      setI: o.setInterval || setInterval.bind(globalThis), clearI: o.clearInterval || clearInterval.bind(globalThis),
      kayitli: { v: 1, ogeler: {} }, okundu: false, kapali: false, zamanlayici: null, nabiz: null, tazele: null, yaziZinciri: Promise.resolve(),
      dinleyiciler: new Set(), yazilan: new Map(), benim: new Set(), bekleyen: new Map(), istekTamam: new Map(), silinen: new Map(), epoch: undefined, yay: null };
    const liste = () => birlestir(d.yerelListe(), d.kayitli, { oturum: d.oturum, now: d.now() });
    d.yay = () => {
      if (d.kapali || !d.dinleyiciler.size) return;
      const l = liste();
      for (const fn of d.dinleyiciler) { try { fn(l); } catch { /* bir pencere öbürünü durdurmaz */ } }
    };
    const birak = [d.yerelDinle(() => { yerelYaz(d); d.yay(); }), d.dinle(yeni => depoDegisti(d, yeni), epoch => epochDegisti(d, epoch))];
    // Sürüm okunana dek yazılar bekler; okunamazsa sürümsüz yazılır.
    if (d.epochOku) d.yaziZinciri = Promise.resolve().then(d.epochOku).then(epoch => { if (d.epoch === undefined) d.epoch = epoch; }, () => {});
    // İlk okuma düşerse depo okunmamış sayılır (yalnız süren iş yazılır, başka sekmenin kaydı ezilmez) ve okuma yinelenir.
    const ilkOku = (kalan = 5) => Promise.resolve().then(d.oku).then(yeni => { if (!d.kapali && !d.okundu) depoDegisti(d, yeni); },
      () => { if (d.kapali || d.okundu) return; yerelYaz(d); d.yay(); if (kalan > 0) d.setT(() => ilkOku(kalan - 1), 30000); });
    void Promise.resolve(d.sekmeAcildi?.(d.oturum)).catch(() => {}).then(() => ilkOku());
    return {
      list: liste,
      kayit: anahtar => d.kayitli.ogeler[anahtar] || null,
      subscribe(fn) {
        if (typeof fn !== 'function') throw new TypeError('İndirme dinleyicisi fonksiyon olmalı.');
        d.dinleyiciler.add(fn);
        try { fn(liste()); } catch { /* ilk çizim hatası işi etkilemez */ }
        return () => d.dinleyiciler.delete(fn);
      },
      // Sayfa kapanırken (pagehide) bekleyen özetler hemen gönderilir.
      bosalt: () => { yerelYaz(d); return bosalt(d); },
      yenile: () => d.yay(),
      surumYenile: () => d.epochOku ? surumYenile(d) : Promise.resolve(),
      // Kart kaldırıldı ya da başka kayda devredildi: bekleyen yazısı da düşer, kayıt yeniden yazılmaz.
      birak(anahtar) { d.bekleyen.delete(anahtar); d.yazilan.delete(anahtar); d.benim.delete(anahtar); d.istekTamam.delete(anahtar); },
      kapat() {
        d.kapali = true;
        for (const t of [d.nabiz, d.tazele]) if (t) d.clearI(t);
        if (d.zamanlayici) d.clearT(d.zamanlayici);
        for (const fn of birak) { try { if (typeof fn === 'function') fn(); } catch { /* yok sayılır */ } }
      }
    };
  }
  // İndirmeler ekranının yönetici görünümü (içerik betiği). Geçmiş eşitleyicisini kurar; bu sekmede süren iş yerel motorla,
  // başka sekmede süren iş depodan duraklatma isteğiyle durdurulur. Kaldığı yerden devam: bu sekme işin okuyucusunu tutmuyorsa
  // (sayfa yenilendi, iş başka sekmede başlatıldı, o sekme çöktü) surdur(...) kayıtlı planı dosya kaydından kurulan okuyucuyla
  // sürdürür; dosyanın açılması gerekmez. Listeden kaldırma kullanıcının açık isteğidir; parçalı indirmenin planı da silinir
  // (diskteki ZIP'ler kalır). o: { manager, storage, onChanged, zipJobs, yerelListe, yerelDinle, yerelYay, surdur, uuid }
  function gorunum(o) {
    const { manager, storage, zipJobs, yerelListe, yerelDinle, yerelYay, surdur, uuid } = o;
    const sync = storage?.indirmeListesi ? esitle({
      oturum: uuid(), oku: () => storage.indirmeListesi(), kaydet: (ogeler, epoch) => storage.indirmeKaydet(ogeler, epoch),
      epochOku: storage.local?.get ? async () => (await storage.local.get('uhdScanEpoch')).uhdScanEpoch ?? null : null,
      sekmeAcildi: oturum => storage.indirmeSekmeAcildi?.(oturum),
      dinle(fn, surumDegisti) {
        const dinleyici = (changes, area) => {
          if (area !== 'local') return;
          if (Object.hasOwn(changes, 'uhdScanEpoch')) surumDegisti(changes.uhdScanEpoch?.newValue);
          if (Object.hasOwn(changes, ANAHTAR)) fn(changes[ANAHTAR]?.newValue);
          else if (Object.hasOwn(changes, 'uhdHesapDuyuru')) storage.indirmeListesi().then(fn, () => {});
        };
        o.onChanged.addListener(dinleyici);
        return () => o.onChanged.removeListener(dinleyici);
      },
      yerelListe, yerelDinle,
      duraklat(key) { const zipJob = zipJobs.get(key); if (zipJob) zipJob.stop?.(); else manager.pause(key); },
      unut(key) {
        const zipJob = zipJobs.get(key);
        if (zipJob) { if (!zipJob.stop) zipJobs.delete(key); } else manager.forget(key);
      }
    }) : null;
    const list = () => sync ? sync.list() : yerelListe();
    const durum = key => list().find(s => (s.key || (s.kind === 'zip' ? 'zip:' + s.fileKey : s.fileKey)) === key) || null;
    const view = {
      list,
      // Sayfa tarayıcı önbelleğinden döndü (pageshow, persisted): kaçan veri sürümü yayını tamamlanır.
      donus: () => sync?.surumYenile(),
      subscribe(listener) {
        if (sync) return sync.subscribe(listener);
        if (typeof listener !== 'function') throw new TypeError('İndirme dinleyicisi fonksiyon olmalı.');
        const birak = yerelDinle(listener);
        try { listener(yerelListe()); } catch { /* İlk çizim hatası işi etkilemez. */ }
        return birak;
      },
      pause(key) {
        const zipJob = zipJobs.get(key);
        if (zipJob?.stop) return zipJob.stop();
        if (sync && durum(key)?.uzak) return storage.indirmeIstek(key, uuid());
        if (String(key).startsWith('zip:')) return;
        return manager.pause(key);
      },
      async resume(key, options) {
        if (String(key).startsWith('zip:')) throw new Error('Tek ZIP indirmesi sürdürülemez; dosyayı açıp yeniden indirin.');
        const state = durum(key);
        if (state?.uzak) throw new Error('Bu indirme başka bir UYAP sekmesinde sürüyor.');
        // Takılan evrak başka sekmede bildirildiyse bu sekmenin satırı onu bilmez: plan geçmişteki ipucuyla yeniden bağlanır.
        if (options?.skip && state?.stuck && !manager.list().find(r => r.fileKey === key)?.stuck && typeof surdur === 'function') return surdur(key, options, state);
        try { return manager.resume(key, options); }
        catch (err) { if (err?.code !== 'SOURCE_REQUIRED' || typeof surdur !== 'function') throw err; }
        return surdur(key, options, state);
      },
      async forget(key) {
        const state = durum(key);
        if (!state) return true;
        if (state.uzak || (!state.yarim && ['running', 'queued'].includes(state.status)) || (state.kind === 'zip' && zipJobs.get(key)?.stop))
          throw new Error('Süren indirme listeden kaldırılamaz; önce duraklatın.');
        const bekliyor = new Error('Chrome’daki ZIP kaydı sürüyor; tamamlanınca kaldırabilirsiniz.');
        if (state.persistentPending) throw bekliyor;
        if (state.kind === 'zip') zipJobs.delete(key);
        else {
          if (!manager.forget(key)) throw new Error('Süren indirme listeden kaldırılamaz; önce duraklatın.');
          if (state.id && await storage.discardBulkDownload(state.fileKey, state.id) === false) throw bekliyor;
        }
        if (sync) { sync.birak(key); await storage.indirmeSil(key); }
        yerelYay();
        return true;
      },
      // Tek ZIP parçalı indirmeye devredildi: kartı parçalı indirmenin kaydıyla sürer, tek ZIP kaydı geçmişten düşer.
      devret(key) { if (!sync) return; sync.birak(key); void Promise.resolve(storage.indirmeSil(key)).catch(() => {}); }
    };
    return view;
  }
  const api = Object.freeze({ ANAHTAR, AZAMI, NABIZ_MS, SAHIPSIZ_MS, YAZI_MS, oge, ozetten, dizin, uygula, birlestir, aktif, canli, sahipsiz, esitle, gorunum });
  globalThis.UHDIndirmeGecmisi = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
