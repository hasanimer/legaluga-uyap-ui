'use strict';
// Kalıcı AES-GCM veriler ve anahtar yalnız uzantı kökenindeki service worker'da işlenir.
// Mevcut chrome.storage.local sözleşmesini korur; içerik betiklerine anahtar/ciphertext verilmez.
(() => {
  'use strict';
  if (globalThis.UHDStorage || !globalThis.chrome?.storage?.local) return;
  const native = Object.fromEntries(['get', 'set', 'remove', 'clear'].map(k => [k, chrome.storage.local[k].bind(chrome.storage.local)]));
  const rawListen = chrome.storage.onChanged.addListener.bind(chrome.storage.onChanged);
  const listeners = new Set(), cache = new Map(), REV = '__uhdVaultRevision', NOT_KEPT = Symbol('not-kept');
  let pendingGets = 0;
  const MAX_MESSAGE = 32 * 1024 * 1024;
  // Sınır UTF-8 bayttır. JSON metninin her UTF-16 birimi 1-3 bayt tutar (eşsiz vekil JSON'da kaçışlanır): uzunluk
  // sınırı aşıyorsa ya da üç katı sınırda kalıyorsa sonuç kesindir, metin yalnız aradaki uzunluklarda kodlanıp ölçülür.
  const checkMessage = value => {
    const json = JSON.stringify(value);
    if (json.length > MAX_MESSAGE || (json.length * 3 > MAX_MESSAGE && new TextEncoder().encode(json).length > MAX_MESSAGE))
      throw Object.assign(new Error('Şifreli depolama işlemi 32 MiB sınırını aşıyor. Mevcut veriler değiştirilmedi.'), { code: 'storage-size' });
  };
  const validKey = key => typeof key === 'string' && /^(?:uhd[A-Za-z0-9_]*|ubh_[A-Za-z0-9_]*)$/.test(key) && key.length < 96;
  const keysOf = value => value == null ? null : typeof value === 'string' ? [value] : Array.isArray(value) ? value : Object.keys(value);
  const checkKeys = keys => { if (keys && keys.some(k => !validKey(k))) throw new Error('Depolama anahtarı geçersiz.'); };
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  // Her dinleyici kendi kopyasını alır; alan ilk okunduğunda bir kez kopyalanır, okumayan dinleyici büyük indeksi kopyalamaz.
  const lazyChanges = source => {
    const out = {};
    for (const [key, change] of Object.entries(source)) {
      if (!change || typeof change !== 'object' || Array.isArray(change)) { out[key] = clone(change); continue; }
      const view = out[key] = {};
      for (const field of Object.keys(change)) {
        let done = false, copy;
        Object.defineProperty(view, field, { enumerable: true, configurable: true,
          get() { if (!done) { copy = clone(change[field]); done = true; } return copy; },
          set(value) { copy = value; done = true; } });
      }
    }
    return out;
  };
  // Yayın kopyalanmaz: her bağlam iletinin kendi serileştirilmiş kopyasını alır, dinleyici alanı okuyunca kendi kopyasını.
  // Kural: changes (sekmede message.changes, SW'de write()'ın değişiklik nesnesi) hiçbir dinleyici tarafından değiştirilmez;
  // önbellek yalnız yanıtı beklenen get varken değere başvurur, okurken kopyalar. Nesne dondurulmaz: dinleyiciler kendi
  // kopyalarını değiştirebilir (ör. içerik betiği paneldeki kayda dosyaId yazar).
  // Sürüm duyurusu: tarama dizini (uhdIndex) değeriyle değil, yalnız sürümüyle yayınlar (uhdIndexRev, yeni değer depo sürümü).
  // Duyuru anahtarı saklanmaz. Duyurudan eski yanıtı beklenen get değeri yamayamaz; o anahtarı yeniden okur (REREAD).
  // Evrak izi (uhdEvrakIzi) duyurulmaz da: onu yalnız tarama okur, dinleyen yok; tarama onu dizinle aynı yazıda yazar, iki anahtarı
  // birlikte bekleyen okuma dizin duyurusuyla yinelenir.
  const DUYURU = new Map([['uhdIndexRev', 'uhdIndex']]), REREAD = Symbol('reread');
  // UYAP hesabı ayrımı: başka e-imzayla girilince o hesabın taradığı dosyalar öncekinin üzerine yazılmaz. Hesaba bağlı
  // anahtarlar (HESAP_ANAHTARLARI) depoda etkin hesabın yuvasında (uhdH<16 onaltılık>_<ad>) durur; okuyan ve yazan bütün
  // kod mantıksal adı (uhdIndex…) kullanır, eşleme yalnız aracıdadır. uhdPrefs'in hesaba bağlı alanları (HESAP_TERCIHLERI)
  // yuvadaki uhdPrefs'te, kalanı ortak uhdPrefs'tedir; okuma birleştirir, yazma böler. Hesap kaydı (uhdHesap) ve yuva adları
  // dışarıdan okunmaz ve yazılmaz. Kayıt yokken (hesap henüz tanınmadı) eski düz adlar kullanılır.
  const HESAP_ANAHTARLARI = new Set(['uhdIndex', 'uhdEvrakIzi', 'uhdJob', 'uhdProgress', 'uhdDurusmalar', 'uhdEvrakGoruldu', 'uhdGizli',
    'uhdNotes', 'uhdRecent', 'uhdSafahat', 'uhdBalances', 'uhdBankChecks', 'uhdMalvarligi', 'uhdSureler', 'uhdBulkDownloadIndex', 'uhdPending', 'uhdIndirmeler', 'uhdZipBekleyen',
    'uhdSenkronAyar', 'uhdSenkronArsiv', 'uhdSenkronDurum', 'uhdMasaustuDurusma',
    'uhdHatirlatmaAyar', 'uhdHatirlatmaDurum']);
  // Sekmelere yayınlanmaz: evrak izini yalnız tarama, banka ve malvarlığı sonuçlarını yalnız açılan dosya ekranı (yalnız kendi
  // dosyasınınkini), kaydı süren tek ZIP'leri yalnız service worker okur.
  const YAYINSIZ = ['uhdEvrakIzi', 'uhdBankChecks', 'uhdMalvarligi', 'uhdZipBekleyen'];
  const HESAP_TERCIHLERI = ['myName', 'baro', 'baroSicil', 'kurulumVekilBekliyor', 'dosyaIsaretleri'];
  const HESAP = 'uhdHesap', YUVA = /^uhdH([0-9a-f]{16})_(uhd[A-Za-z0-9_]+)$/;
  // Legaluga Masaüstü bağlantısının anahtarı ({ at, belirtec, tuz }): hesaptan bağımsızdır, yalnız service worker içindeki eşitleme
  // modülü okur (masaustuIslemi). Sayfalar ve içerik betikleri okuyamaz, yazamaz; yayınlanmaz, yedeğe girmez.
  const BAG = 'uhdMasaustuBag';
  const icAd = name => name === HESAP || name === BAG || YUVA.test(name);
  const fire = (changes, area = 'local', revision = 0) => {
    const keep = area === 'local' && pendingGets > 0;
    if (area === 'local') for (const key of Object.keys(changes)) {
      if (DUYURU.has(key)) cache.set(DUYURU.get(key), { value: keep ? REREAD : NOT_KEPT, revision });
      else cache.set(key, { value: keep ? changes[key].newValue : NOT_KEPT, revision });
    }
    // Dinleyici hatası programlama hatasıdır: günlüğe alınmaz (belge/metin içerebilir), raporda ileti metni gitmez.
    for (const fn of listeners) {
      try { fn(lazyChanges(changes), area); }
      catch (error) { try { globalThis.UHDReporter?.report(error, 'unhandled'); } catch { /* rapor öteki dinleyicileri kesmez */ } }
    }
  };
  let broker;
  if (typeof document === 'undefined') {
    let queue = Promise.resolve(), revision = 0, keyRecord, gecis = null, gecisTamam = false;
    const ownRevisions = new Set();
    // hesap: depodaki uhdHesap ({ aktif, degistiAt, hesaplar: { id: { ad, anahtar, tuz } } }) ya da null. Yazısı başarıyla
    // commit edildikten sonra bellekte değişir; bütün işlemler aynı kuyrukta olduğundan eşleme işlem ortasında kaymaz.
    let hesap = null;
    const yuva = () => hesap?.aktif || null;
    const fiziksel = name => yuva() && HESAP_ANAHTARLARI.has(name) ? `uhdH${yuva()}_${name}` : name;
    const yuvaTercihi = () => `uhdH${yuva()}_uhdPrefs`;
    const YUVA_TERCIHI = Symbol('yuva-tercihi');
    // Depo adının mantıksal karşılığı; öteki hesabın yuvası, hesap kaydı ve yuvalıyken kalmış eski düz ad için null.
    const mantiksal = name => {
      if (name === HESAP || name === BAG) return null;
      const m = YUVA.exec(name);
      if (m) return m[1] === yuva() && (HESAP_ANAHTARLARI.has(m[2]) || m[2] === 'uhdPrefs') ? (m[2] === 'uhdPrefs' ? YUVA_TERCIHI : m[2]) : null;
      return yuva() && HESAP_ANAHTARLARI.has(name) ? null : name;
    };
    const tercihBol = prefs => {
      const ortak = { ...prefs }, ozel = {};
      for (const alan of HESAP_TERCIHLERI) if (Object.hasOwn(ortak, alan)) { ozel[alan] = ortak[alan]; delete ortak[alan]; }
      return { ortak, ozel };
    };
    const hesapGecerli = value => value && typeof value === 'object' && /^[0-9a-f]{16}$/.test(value.aktif) &&
      value.hesaplar && typeof value.hesaplar === 'object' && value.hesaplar[value.aktif] && Number.isSafeInteger(value.degistiAt);
    // Evrak izi geçişi worker ömründe bir kez, dizine bakan ilk işlemden önce aynı kuyrukta denenir; hatası işlemi durdurmaz.
    // Geçiş denetimi dizini çözer: dizine ve ize dokunmayan okuma ve yazılar (ör. açılıştaki küçük tercih okuması) onu beklemez.
    // Biten geçiş depoda kalıcı işaretle (GECIS) bilinir; sonraki worker ömürleri dizini çözmeden geçer.
    // İşaret şifresiz tek sayıdır, ürün anahtarı değildir (sayfalar okuyamaz, yedeğe girmez). Evrak izi taşımayan dizin yazısıyla
    // aynı yazıda konur (geçişin dizin yazısı, tarama, geri yükleme), yalnız geçiş bu worker ömründe tamamlandıysa: düşen geçiş
    // sonraki açılışta yeniden denenir. Yazılmamışsa denetim dizini çözer, taşınacak iz yoksa yalnız tercihi dondurabilir.
    const GECIS = '__uhdEvrakIziAyrik';
    const izsizDizin = index => Array.isArray(index?.records) && !index.records.some(r => r && Object.hasOwn(r, 'evrakSeen'));
    const transact = (task, gecisli = true) => {
      const result = queue.then(async () => {
        await hazir();
        if (gecisli) await (gecis ??= evrakIziGecisi().then(() => { gecisTamam = true; }, () => {}));
        return task();
      });
      queue = result.catch(() => {}); return result;
    };
    const dizinsiz = (operation, args) => ['get', 'set', 'remove'].includes(operation) &&
      keysOf(args)?.every(key => key !== 'uhdIndex' && key !== 'uhdEvrakIzi') === true;
    async function keyStore() {
      const db = await new Promise((resolve, reject) => {
        const openRequest = indexedDB.open('legaluga-vault', 1);
        openRequest.onupgradeneeded = () => openRequest.result.createObjectStore('keys');
        openRequest.onsuccess = () => resolve(openRequest.result);
        openRequest.onerror = () => reject(new Error('Şifreleme anahtarı deposu açılamadı.'));
        openRequest.onblocked = () => reject(new Error('Şifreleme anahtarı deposu başka pencerede kilitli.'));
      });
      const run = (mode, operation) => new Promise((resolve, reject) => {
        const tx = db.transaction('keys', mode), req = operation(tx.objectStore('keys'));
        let value;
        req.onsuccess = () => { value = req.result; };
        tx.oncomplete = () => resolve(value);
        tx.onerror = tx.onabort = () => reject(new Error('Şifreleme anahtarı kalıcı olarak kaydedilemedi.'));
      });
      try {
        let record = await run('readonly', store => store.get('local'));
        const saved = await native.get(null);
        if (!record) {
          if (Object.values(saved).some(UHDVaultCrypto.isEnvelope)) throw Object.assign(new Error('Şifreli verinin anahtarı bulunamadı. Veri sıfırlanmadı; aynı Chrome profiline dönün.'), { kalici: true });
          record = { id: crypto.randomUUID(), key: await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
          await run('readwrite', store => store.add(record, 'local'));
        }
        if (!(record.key instanceof CryptoKey) || record.key.extractable || record.key.algorithm.name !== 'AES-GCM' || record.key.algorithm.length !== 256) throw Object.assign(new Error('Şifreleme anahtarı geçersiz.'), { kalici: true });
        keyRecord = record;
        revision = Number.isSafeInteger(saved[REV]) ? saved[REV] : 0;
        const replacement = {};
        const legacy = Object.entries(saved).some(([name, value]) => validKey(name) && !UHDVaultCrypto.isEnvelope(value));
        // Başarısız çözmede eski veri silinmez. Bütün eski değerler şifrelenmeden yazma yapılmaz.
        // Göç varken her zarf tam doğrulanır; yoksa yalnız biçim/anahtar kimliği. Her read() ve write() ön kontrolü AES-GCM ile doğrular.
        for (const [name, value] of Object.entries(saved)) if (validKey(name)) {
          if (!UHDVaultCrypto.isEnvelope(value)) replacement[name] = await UHDVaultCrypto.seal(record.key, record.id, name, value);
          else if (legacy) await UHDVaultCrypto.open(record.key, record.id, name, value).catch(error => { throw Object.assign(error, { kalici: true }); });
          else if (value.version !== 1 || value.keyId !== record.id) throw Object.assign(new Error('Yerel veri anahtarı veya biçimi uyuşmuyor. Veriler değiştirilmedi.'), { kalici: true });
        }
        if (Object.keys(replacement).length) await commit(replacement);
        hesap = await hesapKaydiniAc(record, replacement[HESAP] || saved[HESAP]);
      } finally { db.close(); }
    }
    async function hesapKaydiniAc(record, zarf) {
      if (zarf === undefined) return null;
      const acik = await UHDVaultCrypto.open(record.key, record.id, HESAP, zarf);
      if (!acik.exists) return null;
      if (!hesapGecerli(acik.value)) throw Object.assign(new Error('UYAP hesap kaydı bozuk. Veriler değiştirilmedi.'), { kalici: true });
      return acik.value;
    }
    // Bekleyen istekler aynı hatayı alır; eski veriye düz metin geri dönüşü yok. Bütünlük hatası (kalici) worker boyunca kapalı kalır;
    // geçici G/Ç hatasında kuyruktaki ilk istek, son denemeden 5 sn sonra açılışı yeniden dener (keyStore tekrar çalıştırılabilir).
    let ready, sonDeneme = 0, acilisHatasi = null, raporlanacak = null;
    const baslat = () => {
      sonDeneme = Date.now(); acilisHatasi = null;
      ready = Promise.resolve().then(async () => {
        await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
        await keyStore();
      }).then(() => {
        // Rapor izni kasadadır: açılış hatası ancak sonraki başarılı açılışta, yalnız tür ve satırla bir kez raporlanır.
        const rapor = raporlanacak;
        raporlanacak = null;
        // Raporlama yan etkidir: fırlatırsa başarılı açılış reddedilmiş sayılıp yeniden denenmeden kapanmamalı.
        if (rapor) try { globalThis.UHDReporter?.report(rapor, 'storage'); } catch { /* rapor açılışı kesmez */ }
      }, error => {
        acilisHatasi = { error, kalici: error?.kalici === true }; raporlanacak ??= error;
        console.warn('Legaluga şifreli depolama açılamadı:', String(error?.name || 'Error'), acilisHatasi.kalici ? '(kalıcı)' : '(yeniden denenecek)');
        throw error;
      });
      ready.catch(() => {});
    };
    const hazir = () => {
      if (acilisHatasi && !acilisHatasi.kalici && Date.now() - sonDeneme >= 5000) baslat();
      return ready;
    };
    baslat();
    async function commit(values, ek = {}) {
      revision = Math.max(revision + 1, Date.now() * 1000);
      ownRevisions.add(revision);
      if (ownRevisions.size > 256) ownRevisions.delete(ownRevisions.values().next().value);
      await native.set({ ...values, ...ek, [REV]: revision });
    }
    // Dizin özeti (indexMeta): kayıtlar dışındaki alanlar, kayıt sayısı ve şifreli kayıttan yaklaşık düz metin baytı (ileti
    // sınırına yakınlık). SW belleğindedir; dizin okundukça ve yazıldıkça yenilenir, dışarıdan değişince unutulur. Evrak izinin
    // boyutu (izBoyutu) da aynı kuralla bellekte tutulur: panel doluluğu her dizin duyurusunda sorar, büyük iz her soruda okunmaz.
    let dizinOzeti, izBoyutu;   // undefined: bilinmiyor; dizinOzeti null: dizin yok
    const zarfBoyutu = zarf => UHDVaultCrypto.isEnvelope(zarf) ? Math.round(zarf.data.length / 4 * 3) : 0;
    const ozetle = (index, zarf) => {
      if (!index || typeof index !== 'object' || Array.isArray(index)) return null;
      const { records, ...meta } = index;
      return { meta, count: Array.isArray(records) ? records.length : 0, size: zarfBoyutu(zarf), limit: MAX_MESSAGE };
    };
    // Adlar mantıksaldır; depoda etkin hesabın yuvasındaki karşılıkları okunur (fiziksel). uhdPrefs'e yuvadaki hesap alanları katılır.
    async function read(query, wire = true) {
      const keys = keysOf(query); checkKeys(keys);
      const saved = await native.get(keys == null ? null : [...depoAdlari(keys), REV]);
      const data = query && !Array.isArray(query) && typeof query === 'object' ? clone(query) : {};
      const present = [];
      // Yanıt boyutu üst sınırı: değerin JSON'u düz metinden ({"exists":…,"value":…}), düz metin Base64 zarfın 3/4'ünden kısadır.
      // Tam yanıt yalnız 32 MiB aşılabilecekken yeniden serileştirilip ölçülür. seal() sıkıştırırsa bu sınır geçersizleşir.
      let bound = 1024 + (query && typeof query === 'object' ? 3 * JSON.stringify(query).length : 0), ozelTercih;
      // Depo adı mantıksal ada çevrilir; öteki hesabın yuvası ve hesap kaydı atlanır.
      const girdiler = Object.entries(saved).map(([stored, value]) => [validKey(stored) ? mantiksal(stored) : null, stored, value]);
      for (const [name, stored, value] of girdiler.filter(([ad]) => ad != null)) {
        const result = await UHDVaultCrypto.open(keyRecord.key, keyRecord.id, stored, value);
        if (name === YUVA_TERCIHI) { ozelTercih = result; continue; }
        if (name === 'uhdIndex') dizinOzeti = result.exists ? ozetle(result.value, value) : null;
        if (name === 'uhdEvrakIzi') izBoyutu = zarfBoyutu(value);
        if (result.exists) { data[name] = result.value; present.push(name); bound += value.data.length / 4 * 3 + 2 * name.length + 16; }
        else if (!(query && typeof query === 'object' && !Array.isArray(query))) delete data[name];
      }
      tercihBirlestir(data, present, ozelTercih);
      if (wire && bound > MAX_MESSAGE) checkMessage({ data, present, revision });
      return { data, present, revision };
    }
    // Mantıksal adların depo adları: hesaba bağlı ad etkin yuvaya, uhdPrefs ortak ve yuvadaki parçasına.
    const depoAdlari = keys => [...new Set(keys.flatMap(k => k === 'uhdPrefs' && yuva() ? [k, yuvaTercihi()] : [fiziksel(k)]))];
    function tercihBirlestir(data, present, ozel) {
      if (!ozel?.exists || !ozel.value || typeof ozel.value !== 'object') return;
      const ortak = present.includes('uhdPrefs') && data.uhdPrefs && typeof data.uhdPrefs === 'object' ? data.uhdPrefs : {};
      data.uhdPrefs = { ...ortak, ...ozel.value };
      if (!present.includes('uhdPrefs')) present.push('uhdPrefs');
    }
    async function broadcast(changes) {
      fire(changes, 'local', revision);
      const message = { type: 'uhd-storage-changed', changes, revision };
      // Runtime broadcast reaches extension pages; tab broadcast reaches only our UYAP main-frame scripts.
      void chrome.runtime.sendMessage(message).catch(() => {});
      const tabs = await chrome.tabs.query({ url: 'https://avukat.uyap.gov.tr/*' }).catch(() => []);
      for (const tab of tabs) void chrome.tabs.sendMessage(tab.id, message, { frameId: 0 }).catch(() => {});
    }
    // Evrak izi geçişi: eski profilde dizin kayıtlarındaki görülen evrak anahtarları (evrakSeen) ayrı anahtara (uhdEvrakIzi)
    // taşınır. Önce iz yazılır, sonra kayıtlardan silinir; arada kesilirse sonraki açılış birleşimle tamamlar (UHD.evrakIziniAyir).
    // Takip tercihi izle aynı yazıdadır: dizin yazısı reddedilip tarama dizini izden ayırırsa sonraki açılışta taşınacak iz kalmaz
    // (dondurulan tercih evrakTakipAcik sonucunu geçişten önce de sonra da değiştirmez). Taşınacak iz yoksa yazı yapılmaz.
    // İşaret konduktan sonra eski biçimli dizin ancak sürüm düşürmeyle gelir; taramanın birleşimi o izi de kayıpsız ayırır.
    async function evrakIziGecisi() {
      if ((await native.get(GECIS))[GECIS] === 1) return;
      const { uhdIndex, uhdPrefs } = (await read(['uhdIndex', 'uhdPrefs'], false)).data;
      if (!Array.isArray(uhdIndex?.records)) return;
      if (izsizDizin(uhdIndex)) {
        // Önceki ömürde geçiş tercihi yazamadan düştü ve tarama dizini izden ayırdıysa tercih izden dondurulur. Tarama takibi
        // dizindeki kayıtların izinden türetir (evrakTakipAcik): aynı kural, ayardaki kutu taramayla aynı kalır.
        const prefs = uhdPrefs || {};
        if (typeof prefs.evrakTakip === 'boolean' || prefs.evrakKapali) return;
        const izi = (await read('uhdEvrakIzi', false)).data.uhdEvrakIzi;
        if (izi && typeof izi === 'object' && uhdIndex.records.some(r => r && Array.isArray(izi[r.key]))) await write({ uhdPrefs: { ...prefs, evrakTakip: true } });
        return;
      }
      const ayrik = globalThis.UHD.evrakIziniAyir(uhdIndex, (await read('uhdEvrakIzi', false)).data.uhdEvrakIzi, uhdPrefs);
      await write({ uhdEvrakIzi: ayrik.izi, ...(ayrik.prefs && { uhdPrefs: ayrik.prefs }) }, [], new Set(['uhdEvrakIzi']));
      gecisTamam = true;   // iz ve tercih yazıldı: bundan sonraki izsiz dizin yazısı (bu da, taramanınki de) geçişi tamamlar
      await write({ uhdIndex: ayrik.index }, [], new Set(['uhdIndex']), new Set(['uhdIndex']));
    }
    // Yazı sonrası: dizin özeti yenilenir; duyur'daki anahtarların (DUYURU) yerine sürüm duyurusu yayına eklenir.
    function yaziSonrasi(names, values, encrypted, changes, duyur, ham) {
      if (ham) { dizinOzeti = undefined; izBoyutu = undefined; return; }
      if (names.includes('uhdIndex')) dizinOzeti = ozetle(values.uhdIndex, encrypted[fiziksel('uhdIndex')]);
      if (names.includes('uhdEvrakIzi')) izBoyutu = zarfBoyutu(encrypted[fiziksel('uhdEvrakIzi')]);
      for (const [duyuru, name] of DUYURU) if (duyur?.has(name) && names.includes(name)) changes[duyuru] = { newValue: revision };
    }
    // İndirme geçmişine uygulanacak geçişin yazı yaması (değişiklik yoksa boş). Plan yazısıyla aynı commit'te gider.
    async function gecmisYamasi(islem) {
      const G = globalThis.UHDIndirmeGecmisi;
      if (!G) return {};
      const onceki = (await read(G.ANAHTAR, false)).data[G.ANAHTAR];
      const sonraki = G.uygula(onceki, islem);
      return sonraki === onceki ? {} : { [G.ANAHTAR]: sonraki };
    }
    // Geçmişte yalnız dosya etiketi tutulur (dosya no, birim); evrak listesi ve UYAP kimliği girmez.
    async function kayitEtiketi(fileKey) {
      const records = (await read('uhdIndex', false)).data.uhdIndex?.records;
      const rec = Array.isArray(records) ? records.find(r => r?.key === fileKey) : null;
      return rec ? { dosyaNo: String(rec.dosyaNo || ''), birimAdi: String(rec.birimAdi || '') } : null;
    }
    // Geçmiş tutulmadan önce kurulmuş planlar geçmişe bir kez özetlenir (yuva başına, service worker ömründe).
    const tamamlananYuvalar = new Set();
    async function gecmisiTamamla() {
      const G = globalThis.UHDIndirmeGecmisi, ad = yuva() || '';
      let gecmis = (await read(G.ANAHTAR, false)).data[G.ANAHTAR];
      if (tamamlananYuvalar.has(ad)) return gecmis;
      const files = (await read('uhdBulkDownloadIndex', false)).data.uhdBulkDownloadIndex?.files || {};
      const eksik = Object.entries(files).filter(([fileKey, key]) => /^uhdBulkDownload_[0-9a-f]{64}$/.test(key) && !G.dizin(gecmis).ogeler[fileKey]);
      if (eksik.length) {
        const records = (await read('uhdIndex', false)).data.uhdIndex?.records;
        const kayitlar = new Map((Array.isArray(records) ? records : []).filter(r => r && typeof r.key === 'string').map(r => [r.key, r]));
        let sonraki = gecmis;
        for (const [fileKey, key] of eksik) {
          const values = (await read([key, key + '_plan'], false)).data;
          if (!values[key] || !values[key + '_plan']) continue;
          const rec = kayitlar.get(fileKey);
          sonraki = G.uygula(sonraki, { tur: 'plan', yalnizYoksa: true, job: { ...values[key + '_plan'], ...values[key] },
            rec: rec ? { dosyaNo: String(rec.dosyaNo || ''), birimAdi: String(rec.birimAdi || '') } : null });
        }
        if (sonraki !== gecmis) { await write({ [G.ANAHTAR]: sonraki }); gecmis = sonraki; }
      }
      tamamlananYuvalar.add(ad);
      return gecmis;
    }
    // quiet: yayınlanmayan anahtarlar; duyur: yayınlanmayıp yalnız sürümü duyurulan anahtarlar (quiet'te de bulunur).
    // ham: adlar depo adıdır, yuvaya eşlenmez ve uhdPrefs bölünmez (yalnız hesap işlemleri ve tam silme kullanır).
    async function write(values, absent = [], quiet = null, duyur = null, ham = false) {
      if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Depolama verisi geçersiz.');
      checkMessage(values);
      const names = [...new Set([...Object.keys(values), ...absent])]; checkKeys(names);
      if (!ham) await read(names, false);
      const encrypted = {}, changes = {};
      for (const name of names) {
        const exists = Object.hasOwn(values, name) && values[name] !== undefined;
        for (const [depoAdi, value, var_] of ham ? [[name, values[name], exists]] : depoDegerleri(name, values[name], exists))
          encrypted[depoAdi] = await UHDVaultCrypto.seal(keyRecord.key, keyRecord.id, depoAdi, value, var_);
        // Ürün dinleyicileri yalnız newValue kullanır; eski+yeni büyük indeks tek mesajda ikiye katlanmaz.
        if (!quiet?.has(name)) changes[name] = exists ? { newValue: clone(values[name]) } : {};
      }
      if (names.length) {
        await commit(encrypted, gecisTamam && izsizDizin(values.uhdIndex) ? { [GECIS]: 1 } : {});
        yaziSonrasi(names, values, encrypted, changes, duyur, ham);
        if (Object.keys(changes).length) await broadcast(changes);
      }
      return { revision };
    }
    // Mantıksal adın yazılacak depo adları ve değerleri: uhdPrefs yuvalıyken ortak ve hesaba özgü iki parçaya bölünür.
    function depoDegerleri(name, value, exists) {
      if (name !== 'uhdPrefs' || !yuva()) return [[fiziksel(name), value, exists]];
      const bol = exists && value && typeof value === 'object' ? tercihBol(value) : null;
      return [[name, bol?.ortak, !!bol], [yuvaTercihi(), bol?.ozel, !!bol]];
    }
    // Yedeğe giren öteki verilerin yaklaşık düz metin boyutu; değerler okunmadan, şifreli kayıtların kapladığı yerden.
    const yedekBoyutu = async () => Math.round(await chrome.storage.local.getBytesInUse(
      depoAdlari(globalThis.UHD.BACKUP_KEYS.filter(name => name !== 'uhdBankChecks'))) / 4 * 3);
    // Zarfın düz metni değeri {"exists":true,"value":…} içinde taşır, sonuna 16 baytlık etiket eklenir: 40 bayt.
    async function bankaBoyutu() {
      const ad = fiziksel('uhdBankChecks');
      return Math.max(0, zarfBoyutu((await native.get(ad))[ad]) - 40);
    }
    // Ücretli sorgudan önce sonucun boyutu bilinmez: olağan özetler 100 KB'ın çok altındadır, yer bundan azsa kullanıcı uyarılır.
    const BANKA_PAYI = 100 * 1024;
    async function bankaYeri(current, { fileKey, debtorKey }) {
      const model = globalThis.UHDBankChecks, { full, count, update } = model.saveSpace(current, fileKey, debtorKey);
      if (full) return { neden: full, kesin: true };
      const previous = await bankaBoyutu(), bytes = previous + BANKA_PAYI;
      const sigar = bytes <= MAX_MESSAGE && (count <= model.BASE_FILES || model.storeFits(count, { bytes, previous, others: await yedekBoyutu(), spare: update }));
      return sigar ? null : { neden: model.fullError('boyut').message, kesin: false };
    }
    // Eski dosya sınırını (BASE_FILES) aşan banka deposu yedeği ve öteki yazıları engelleyecek kadar büyümez.
    // pay: kayıtlı borçlunun yeni sonucu ya da sorgudan önce yeri olduğu söylenen sonuç; sınırı küçük bir payla aşabilir.
    async function bankaYaz(next, pay) {
      const model = globalThis.UHDBankChecks, count = Object.keys(next.files).length;
      if (count > model.BASE_FILES && !model.storeFits(count, { bytes: new TextEncoder().encode(JSON.stringify(next)).length, previous: await bankaBoyutu(), others: await yedekBoyutu(), spare: pay }))
        throw model.fullError('boyut');
      await write({ uhdBankChecks: next }, [], new Set(YAYINSIZ)).catch(error => { throw error?.code === 'storage-size' ? model.fullError('boyut') : error; });
    }
    // Hesaba bağlı mantıksal anahtarların etkin yuvadaki değerleri (yuva değişince sekmelere yayın için).
    async function hesapDegerleri() {
      const { data } = await read([...HESAP_ANAHTARLARI, 'uhdPrefs'], false), changes = { uhdHesapDuyuru: { newValue: yuva() } };
      for (const name of [...HESAP_ANAHTARLARI, 'uhdPrefs']) {
        if (YAYINSIZ.includes(name)) continue;
        if (name === 'uhdIndex') { changes.uhdIndexRev = { newValue: revision }; continue; }   // dizin yalnız sürümle duyurulur
        changes[name] = Object.hasOwn(data, name) ? { newValue: data[name] } : {};
      }
      return changes;
    }
    // Hesabın toplu indirme kayıt adı. İlk (eski verinin taşındığı) hesabın tuzu boştur: adı UHDBulkDownload.storageKey'le aynı
    // kalır, var olan kayıtlar taşınmaz. Sonraki hesaplarda ad hesaba özgü tuzla türetilir; ortak dosyada iki hesabın planı çakışmaz.
    async function topluAnahtar(fileKey) {
      const tuz = hesap?.hesaplar?.[yuva()]?.tuz;
      if (!tuz) return globalThis.UHDBulkDownload.storageKey(fileKey);
      const ozet = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${tuz}|${globalThis.UHDBulkDownload.fileKey(fileKey)}`));
      return 'uhdBulkDownload_' + Array.from(new Uint8Array(ozet), b => b.toString(16).padStart(2, '0')).join('');
    }
    const yeniHesapId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
    // İlk tanınan hesap: eski düz adlardaki veri bir hesabın yuvasına taşınır. Her anahtar ayrı yazıyla kopyalanır (boyut tek
    // anahtarla sınırlı); son yazı hesap kaydını koyar ve düz adları siler. Arada kesilirse kayıt yoktur, düz adlar geçerli
    // kalır ve sonraki deneme baştan kopyalar. Ayarlardaki vekil adı başka birini gösteriyorsa veri o adla ayrı hesaba konur.
    // Şüphede veri giren hesaba kalır: yalnız ayarlardaki vekil adlarının hiçbiri giren kişi olamıyorsa başkasının sayılır.
    // Böyle taşınan hesap 'tahmini'dir: üst çubuktan aynı kişi (ayniKisi) okununca o hesaba bağlanır.
    async function eskiVeriyiTasi(ad, anahtar, girisAt) {
      const varolan = Object.keys(await native.get([...HESAP_ANAHTARLARI])).filter(name => HESAP_ANAHTARLARI.has(name));
      const prefs = (await read('uhdPrefs', false)).data.uhdPrefs || {};
      const kayitliAdlar = String(prefs.myName || '').split(/[,;]/).map(v => v.trim()).filter(v => globalThis.UHD.nameKey(v).length >= 5);
      const baskasi = varolan.length > 0 && kayitliAdlar.length > 0 && !kayitliAdlar.some(v => ayniKisi(v, ad));
      const sahipAd = baskasi ? kayitliAdlar[0] : ad, id = yeniHesapId();
      // Başkasının verisi taşındıysa geçiş zamanı 0'dır: bu girişin hesabı hemen ardından ayrı yuvaya geçer.
      const sonraki = { aktif: id, degistiAt: baskasi ? 0 : girisAt,
        hesaplar: { [id]: { ad: sahipAd, anahtar: baskasi ? globalThis.UHD.nameKey(sahipAd) : anahtar, tuz: '', ...(baskasi ? { tahmini: true } : {}) } } };
      const { ortak, ozel } = tercihBol(prefs);
      // Önceki yarıda kalmış taşımanın kopyaları (hesap kaydı yokken her yuva sahipsizdir) silinir.
      const sahipsiz = Object.keys(await native.get(null)).filter(name => YUVA.test(name));
      if (sahipsiz.length) await write({}, sahipsiz, new Set(sahipsiz), null, true);
      for (const name of varolan) {
        const value = (await read(name, false)).data[name];
        if (value !== undefined) await write({ [`uhdH${id}_${name}`]: value }, [], new Set([`uhdH${id}_${name}`]), null, true);
      }
      await write({ [`uhdH${id}_uhdPrefs`]: ozel }, [], new Set([`uhdH${id}_uhdPrefs`]), null, true);
      await write({ [HESAP]: sonraki, ...(Object.keys(prefs).length ? { uhdPrefs: ortak } : {}) }, varolan, new Set([HESAP, 'uhdPrefs', ...varolan]), null, true);
      hesap = sonraki;
      await broadcast({ uhdHesapDuyuru: { newValue: id } });
      return !baskasi;
    }
    // Aynı kişi mi: 'Av.'/'Avukat' öneki atılır; biri ötekini kapsıyorsa ya da kısa adın her sözcüğü (baş harf kısaltması da)
    // uzun adda geçiyorsa aynı sayılır (ör. 'Avukat Ayşe Yılmaz', 'Ayşe N. Yılmaz', 'Ayşe Nur Yılmaz').
    function ayniKisi(a, b) {
      const sozcukler = v => globalThis.UHD.nameKey(v).replace(/^avukat\s+/, '').replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
      const [x, y] = [sozcukler(a), sozcukler(b)];
      if (!x.length || !y.length) return false;
      const [kisa, uzun] = x.length <= y.length ? [x, y] : [y, x];
      if (` ${uzun.join(' ')} `.includes(` ${kisa.join(' ')} `)) return true;
      return kisa.length >= 2 && kisa.every(w => uzun.some(u => u === w || (w.length === 1 && u.startsWith(w)))) && kisa.at(-1) === uzun.at(-1);
    }
    function hesapAdi(args) {
      const ad = typeof args?.ad === 'string' ? args.ad.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
      const girisAt = args?.girisAt;
      if (ad.length < 5 || ad.length > 100 || !/^[\p{L}\p{M} '’.-]+$/u.test(ad) || !Number.isSafeInteger(girisAt) || girisAt <= 0)
        throw new Error('Hesap kimliği geçersiz.');
      return { ad, girisAt, anahtar: globalThis.UHD.nameKey(ad) };
    }
    async function hesapKaydiYaz(sonraki) {
      await write({ [HESAP]: sonraki }, [], new Set([HESAP]), null, true);
      hesap = sonraki;
    }
    const hesapBul = (anahtar, ad = null) => Object.entries(hesap?.hesaplar || {}).find(([, h]) => h?.anahtar === anahtar)?.[0] ||
      (ad && Object.entries(hesap?.hesaplar || {}).find(([, h]) => h?.tahmini && ayniKisi(h.ad, ad))?.[0]) || null;
    // Etkin hesabın Chrome'a kaydı süren toplu indirmesi (izleyici parçayı bu hesabın kaydına bağlar; geçiş beklemeli).
    async function indirmeSuruyor() {
      const index = (await read('uhdBulkDownloadIndex', false)).data.uhdBulkDownloadIndex;
      for (const key of Object.values(index?.files || {}).filter(ad => /^uhdBulkDownload_[0-9a-f]{64}$/.test(ad)))
        if ((await read(key, false)).data[key]?.pendingDownload) return true;
      return false;
    }
    // "Tüm verileri sil" ya da yedekten dönüş yeni epoch yazar; ondan önce başlamış işin geç yazısı reddedilir. Epoch isteğe bağlıdır.
    async function epochDenetle(args) {
      if (args && Object.hasOwn(args, 'epoch') && ((await read('uhdScanEpoch', false)).data.uhdScanEpoch ?? null) !== (args.epoch ?? null))
        throw Object.assign(new Error('Yerel veriler silindi ya da değişti; önceden başlamış indirme kaydedilmedi.'), { code: 'gec-yazi' });
    }
    // İndirilenler kaydı ("İnmemişler"): <plan anahtarı>_inen. Bozuk kayıt "bilinmiyor"dur ve hiçbir işi engellemez; çözülemeyen
    // zarfın üzerine yazılmaz (yazilamaz). Plan sürerken inenler plandan sayılır, plan silinirken aynı yazıda buraya katlanır.
    async function inenKaydi(bulk, key, fileKey) {
      let ham;
      try { ham = (await read(key, false)).data[key]; } catch { return { kayit: null, bozuk: true, yazilamaz: true }; }
      const kayit = bulk.inenKayit(ham, fileKey);
      return { kayit, bozuk: ham !== undefined && !kayit };
    }
    async function inenYamasi(bulk, inenKey, job) {
      const { kayit, yazilamaz } = await inenKaydi(bulk, inenKey, job.fileKey), plandan = bulk.inenPlandan(job, kayit?.sifir);
      if (yazilamaz || (!kayit && !plandan.inen.length && !plandan.atlanan.length)) return {};
      const yeni = bulk.inenEkle(kayit, plandan, job.fileKey);
      delete yeni.sifir;   // plan siliniyor; sıfırlanan bölümü kayda girmedi
      return { [inenKey]: yeni };
    }
    // Dosyanın duran planı; bozuk plandan belge sayılmaz.
    async function planOku(bulk, key) {
      const saved = (await read([key, key + '_plan'], false)).data;
      try { return saved[key] ? bulk.check({ ...saved[key + '_plan'], ...saved[key] }) : null; } catch { return null; }
    }
    // Bir dosyanın kaydını okur ya da sıfırlar. Sıfırlama plana dokunmaz: planda o ana dek inen bölüm sayılmaz olur (sifir).
    async function inenIslemi(operation, args) {
      const bulk = globalThis.UHDBulkDownload, fileKey = bulk.fileKey(args?.fileKey), key = await topluAnahtar(fileKey), inenKey = key + '_inen';
      const { kayit, bozuk } = await inenKaydi(bulk, inenKey, fileKey), job = await planOku(bulk, key);
      if (operation === 'inenSifirla') {
        // Ham yazı: çözülemeyen zarf okunmadan değiştirilir (kayıt adı hesaba özgü tuzla türetildiği için depo adıdır).
        if (kayit || bozuk || job?.cursor) await write(job?.cursor ? { [inenKey]: { ...bulk.inenEkle(null, {}, fileKey), sifir: { id: job.id, cursor: job.cursor } } } : {},
          job?.cursor ? [] : [inenKey], new Set([inenKey]), null, true);
        return true;
      }
      if (bozuk) return { kimlikler: [], atlanan: [], bozuk: true };
      const { kimlikler, atlanan } = bulk.inenEkle(kayit, job ? bulk.inenPlandan(job, kayit?.sifir) : {}, fileKey);
      return { kimlikler, atlanan };
    }
    // Tek ZIP: belgelerin kimlikleri Chrome kaydı bitene dek uhdZipBekleyen'de durur; yalnız "complete" dosyanın kaydına geçer.
    const ZIP_BEKLEYEN_MAX = 20, ZIP_BEKLEYEN_MS = 7 * 24 * 60 * 60 * 1000;
    async function zipIslemi(operation, args) {
      const bulk = globalThis.UHDBulkDownload, saved = (await read('uhdZipBekleyen', false)).data.uhdZipBekleyen;
      const ogeler = (Array.isArray(saved?.ogeler) ? saved.ogeler : []).filter(x => x && typeof x.token === 'string' && Date.now() - x.at < ZIP_BEKLEYEN_MS);
      const yaz = (sonraki, ek = {}, absent = []) => write({ ...(sonraki.length ? { uhdZipBekleyen: { v: 1, ogeler: sonraki } } : {}), ...ek },
        [...(sonraki.length ? [] : ['uhdZipBekleyen']), ...absent], new Set(['uhdZipBekleyen', ...Object.keys(ek)]));
      if (operation === 'zipBekleyenler') return ogeler.map(({ token, fileKey, name, at, downloadId }) => ({ token, fileKey, name, at, downloadId }));
      if (operation === 'zipBekle') {
        await epochDenetle(args);
        // İletiyi worker iletir; sekmenin bağlı olduğu hesap (hesap) etkin değilse belgeler başka hesabın kaydına girmez.
        if (args.hesap != null && yuva() && args.hesap !== yuva()) throw Object.assign(new Error('Bu sekmedeki UYAP hesabı artık etkin değil.'), { code: 'hesap-uyusmuyor' });
        const token = crypto.randomUUID(), fileKey = bulk.fileKey(args.fileKey), { kimlikler, esDenetimi } = bulk.inenEkle(null, { inen: args.inen }, fileKey);
        await yaz([...ogeler, { token, fileKey, name: bulk.filename(args.name), at: Date.now(), downloadId: null, kimlikler, esDenetimi }].slice(-ZIP_BEKLEYEN_MAX));
        return token;
      }
      const oge = ogeler.find(x => x.token === args?.token);
      if (!oge) return false;
      if (operation === 'zipBagla') {
        if (!Number.isSafeInteger(args.downloadId) || args.downloadId < 0) throw new Error('İndirme kimliği geçersiz.');
        await yaz(ogeler.map(x => x === oge ? { ...x, downloadId: args.downloadId } : x));
        return true;
      }
      const key = await topluAnahtar(oge.fileKey), inenKey = key + '_inen', { kayit, yazilamaz } = await inenKaydi(bulk, inenKey, oge.fileKey);
      const tamam = args.state === 'complete', ek = tamam && !yazilamaz ? { [inenKey]: bulk.inenZip(kayit, await planOku(bulk, key).catch(() => null), bulk.kanitlar(oge.kimlikler, oge), oge.fileKey) } : {};
      await yaz(ogeler.filter(x => x !== oge), ek);
      return !(tamam && yazilamaz);
    }
    // Eski hesabın süren ya da yarıda kalan işi o hesaba dönünce sürer; sahibi silinir ki eski sekme yazamasın.
    async function eskiIsiDurdur() {
      const { uhdJob: is, uhdProgress: ilerleme } = (await read(['uhdJob', 'uhdProgress'], false)).data;
      const values = {};
      if (is) values.uhdJob = { ...is, paused: is.paused || 'oturum' };
      if (ilerleme) values.uhdProgress = { running: false, paused: !!is, jobId: ilerleme.jobId, endedAt: Date.now(),
        text: is ? 'UYAP hesabı değişti. Bu hesapla girdiğinizde güncelleme kaldığı yerden sürdürülebilir.' : String(ilerleme.text || '') };
      if (Object.keys(values).length) await write(values, [], new Set(Object.keys(values)));
    }
    // Yeni hesabın yuvası: vekil adı ilk bağlantıda üst çubuktan alınır; kurulum tamamsa ilk tarama kuyruktadır. Hesap kaydıyla
    // aynı yazıya girer (depo adlarıyla): geçiş yarıda kalıp yeni hesap hazırlıksız etkin olamaz.
    async function yeniYuva(id) {
      const ortak = tercihBol((await read('uhdPrefs', false)).data.uhdPrefs || {}).ortak, ozel = { myName: '', kurulumVekilBekliyor: true };
      const values = { [`uhdH${id}_uhdPrefs`]: ozel };
      const { job } = ortak.kurulumTamamlandi === true ? kurulumIsi({ uhdPrefs: { ...ortak, ...ozel } }) : {};
      if (job) Object.assign(values, { [`uhdH${id}_uhdJob`]: job, [`uhdH${id}_uhdProgress`]: kurulumIlerlemesi(job) });
      return values;
    }
    // Sekme UYAP üst çubuğunda okuduğu adla hesabı bildirir (girisAt: sekmenin bu girişi gördüğü an). Sonuç { ok, hesap,
    // degisti, yeni } ya da reddedilince { ok: false, neden }: 'indirme' (Chrome'a kaydı süren indirme var), 'bayat' (hesap
    // bu girişten sonra başka sekmede değişti; ör. gizli pencerede öteki hesap), 'gecis' (evrak izi geçişi tamamlanmadı).
    async function hesapDegistir(args) {
      const { ad, girisAt, anahtar } = hesapAdi(args);
      if (!hesap && await eskiVeriyiTasi(ad, anahtar, girisAt)) return { ok: true, hesap: yuva(), degisti: false, yeni: false };
      if (hesapBul(anahtar, ad) === yuva()) {
        // Etkin hesabın daha yeni girişi de geçiş anını ilerletir: ertelenmiş daha eski bir girişin geçişi sonradan uygulanmaz.
        if (girisAt > hesap.degistiAt) await hesapKaydiYaz({ ...hesap, degistiAt: girisAt });
        return { ok: true, hesap: yuva(), degisti: false, yeni: false };
      }
      if (girisAt <= hesap.degistiAt) return { ok: false, neden: 'bayat' };
      // Düşen evrak izi geçişi burada bir kez daha denenir; yine düşerse sekme bir dakika sonra yeniden sorar.
      if (gecis && !gecisTamam) await evrakIziGecisi().then(() => { gecisTamam = true; }, () => {});
      if (gecis && !gecisTamam) return { ok: false, neden: 'gecis' };
      if (await indirmeSuruyor()) return { ok: false, neden: 'indirme' };
      await eskiIsiDurdur();
      const hesaplar = { ...hesap.hesaplar }, bulunan = hesapBul(anahtar, ad), yeni = !bulunan, id = bulunan || yeniHesapId();
      // Tahmini hesap (ayarlardaki addan) üst çubuktaki gerçek adla bağlanır.
      hesaplar[id] = yeni ? { ad, anahtar, tuz: id } : { ...hesaplar[id], ad, anahtar, tahmini: undefined };
      const sonraki = { aktif: id, degistiAt: girisAt, hesaplar: JSON.parse(JSON.stringify(hesaplar)) };
      const ek = yeni ? await yeniYuva(id) : {};
      await write({ [HESAP]: sonraki, uhdScanEpoch: crypto.randomUUID(), ...ek }, [], new Set([HESAP, ...Object.keys(ek)]), null, true);
      hesap = sonraki;
      await broadcast(await hesapDegerleri());
      return { ok: true, hesap: id, degisti: true, yeni };
    }
    // Legaluga Masaüstü bağlantısı: anahtarın okunması, yazılması (null siler) ve etkin hesabın adı. Ad yalnız geri çevrilemeyen
    // hesap izine çevrilir (masaustu-senkron.js hesapIzi); ayarlardan tahmin edilen hesabın adı kesin olmadığı için boş döner.
    const YALNIZ_ICERI = new Set(['masaustuBag', 'masaustuBagYaz', 'masaustuHesap']);
    async function masaustuIslemi(operation, args) {
      if (operation === 'masaustuHesap') {
        const kayit = hesap?.hesaplar?.[yuva()];
        return { hesap: yuva(), ad: kayit && !kayit.tahmini ? kayit.ad : '' };
      }
      if (operation === 'masaustuBagYaz') {
        // Bağlantı kalkınca masaüstünden gelen duruşmalar bütün hesapların yuvasından silinir.
        const kalkan = args ? [] : [BAG, ...Object.keys(await native.get(null)).filter(ad => (YUVA.exec(ad)?.[2] || ad) === 'uhdMasaustuDurusma')];
        await write(args ? { [BAG]: args } : {}, kalkan, new Set([BAG, ...kalkan]), null, true);
        if (!args) await broadcast({ uhdMasaustuDurusma: {} });
        return true;
      }
      const zarf = (await native.get(BAG))[BAG];
      const acik = zarf === undefined ? null : await UHDVaultCrypto.open(keyRecord.key, keyRecord.id, BAG, zarf);
      return acik?.exists ? acik.value : null;
    }
    // Kurulum seçimlerinden ilk tarama işi; kuyruklanamıyorsa nedeni.
    function kurulumIsi(saved) {
      if (globalThis.UHD.kurulumGerekli(saved.uhdPrefs, saved.uhdIndex)) return { error: 'Önce kurulum seçimlerini kaydedin.' };
      if (saved.uhdJob?.setupPending && !saved.uhdJob.stop) return { bekleyen: saved.uhdJob.id };
      if (saved.uhdJob || globalThis.UHD.taramaCanli(saved.uhdProgress, Date.now()))
        return { error: 'Devam eden veya yarıda kalan güncellemeyi önce tamamlayın ya da iptal edin.' };
      const prefs = saved.uhdPrefs || {}, scope = globalThis.UHD.taramaKapsami(prefs);
      const savcilikIller = Array.isArray(prefs.savcilikIller) ? [...prefs.savcilikIller] : [];
      const savcilik = prefs.savcilik || 'otomatik';
      const ilSecildi = savcilikIller.some(il => Number.isInteger(Number(il)) && Number(il) >= 1 && Number(il) <= 81);
      const cbs = savcilik === 'tum' || (savcilik !== 'kapali' && (ilSecildi || (savcilik !== 'secili' && saved.uhdIndex?.records?.length)));
      if (!scope.turler.length && !cbs) return { error: 'En az bir dosya türü veya taranacak savcılık ili seçin.' };
      return { job: { id: crypto.randomUUID(), full: false, setupPending: true, startedAt: Date.now(), listDone: false, stats: {},
        taramaKapsami: { taramaTurleri: scope.turler.map(tur => tur.kod),
          taramaDurum: scope.durumlar.length === 2 ? 'tum' : scope.durumlar[0] === 1 ? 'kapali' : 'acik', savcilik, savcilikIller } } };
    }
    const kurulumIlerlemesi = job => ({ running: false, setupPending: true, jobId: job.id,
      text: 'İlk tarama hazır. UYAP bağlantısı doğrulandığında kendiliğinden başlayacak.' });
    async function kurulumTaramasiKuyrukla() {
      const { error, bekleyen, job } = kurulumIsi((await read(['uhdPrefs', 'uhdIndex', 'uhdJob', 'uhdProgress'])).data);
      if (error) return { data: { ok: false, error }, revision };
      if (bekleyen) return { data: { ok: true, pending: true, id: bekleyen }, revision };
      await write({ uhdJob: job, uhdProgress: kurulumIlerlemesi(job) });
      return { data: { ok: true, pending: true, id: job.id }, revision };
    }
    // Hesaba bağlı anahtara yazan işlem, sekmenin doğruladığı hesap etkin hesap değilse reddedilir (eski sekme yeni hesabın
    // verisine yazamaz). Okumalar reddedilmez; kayıt yeri denetimi (bankaYeri, malvarligiYeri) kaydın kendisi gibi reddedilir,
    // başka hesabın deposunu anlatmaz. Hesap kaydı ve yuva adları dışarıdan hiç okunmaz ve yazılmaz.
    const OKUYAN = new Set(['indirmeListesi', 'get', 'indexMeta', 'findRecord', 'getSafahat', 'getBalance', 'bankaOku', 'malvarligiOku', 'getBulkDownload', 'listBulkDownloads', 'status', 'hesapDegistir', 'hesapSayisi']);
    broker = (operation, args, istemciHesabi = null) => transact(async () => {
      if (istemciHesabi != null && yuva() && istemciHesabi !== yuva() && !OKUYAN.has(operation))
        throw Object.assign(new Error('Bu sekmedeki UYAP hesabı artık etkin değil. Sayfayı yenileyin.'), { code: 'hesap-uyusmuyor' });
      if (['get', 'set', 'remove'].includes(operation) && keysOf(args)?.some(icAd)) throw new Error('Depolama anahtarı geçersiz.');
      if (operation === 'hesapDegistir') return { data: await hesapDegistir(args), revision };
      if (operation === 'hesapSayisi') return { data: Object.keys(hesap?.hesaplar || {}).length, aktif: yuva(), revision };
      if (YALNIZ_ICERI.has(operation)) return { data: await masaustuIslemi(operation, args), revision };
      if (operation === 'get') return read(args);
      if (operation === 'set') return write(args);
      if (operation === 'remove') { const keys = keysOf(args); checkKeys(keys); return write({}, keys || []); }
      if (operation === 'clear') return write({}, Object.keys((await read(null, false)).data));
      // İki panel aynı anda değişse bile diğer dosyalar ve işaretler korunur.
      if (operation === 'markFile') {
        const { key, mark, on } = args || {};
        const allowed = ['star', 'acil', 'odeme', 'istinaf', 'bilirkisi', 'takip'];
        if (!globalThis.UHD.safahatFileKey(key) || !allowed.includes(mark) || typeof on !== 'boolean') throw new Error('Dosya işareti geçersiz.');
        const prefs = (await read('uhdPrefs')).data.uhdPrefs || {};
        const marks = { ...prefs.dosyaIsaretleri };
        const selected = new Set(Array.isArray(marks[key]) ? marks[key] : []);
        if (on) selected.add(mark); else selected.delete(mark);
        if (selected.size) marks[key] = [...selected]; else delete marks[key];
        await write({ uhdPrefs: { ...prefs, dosyaIsaretleri: marks } });
        return { revision };
      }
      if (operation === 'patchPrefs') {
        const prefs = (await read('uhdPrefs')).data.uhdPrefs || {};
        const next = { ...prefs, ...args };
        await write({ uhdPrefs: next }); return { data: next, revision };
      }
      if (operation === 'mergeNote') {
        if (!globalThis.UHD.safahatFileKey(args?.key) || typeof args?.text !== 'string') throw new Error('Not kaydı geçersiz.');
        const current = (await read('uhdNotes', false)).data.uhdNotes || {};
        if (typeof current !== 'object' || Array.isArray(current) || Object.values(current).some(value => typeof value !== 'string'))
          throw new Error('Not deposu geçersiz; mevcut notlar korundu.');
        const text = args.text.trim(), next = { ...current, [args.key]: text };
        if (!text) delete next[args.key];
        await write({ uhdNotes: next }); return { data: next, revision };
      }
      // Görüldü ve gizli dosya haritalarına anahtar başına yama: okuma, koşul ve yazma aynı kuyruktadır, iki istemcinin farklı
      // dosyalara verdiği işaretler birbirini ezmez. onlyIf'teki anahtar yalnız depodaki değeri o değerse değişir (null: kayıt yok);
      // geri alma böylece yalnız kendi yazdığı değeri çevirir. Sonuç yedek doğrulamasının sözlük kurallarıyla denetlenir.
      if (operation === 'patchMap') {
        const nesne = value => value !== null && typeof value === 'object' && !Array.isArray(value);
        const { key, set = {}, remove = [], onlyIf = null } = nesne(args) ? args : {};
        if (!['uhdEvrakGoruldu', 'uhdGizli'].includes(key) || !nesne(set) || !Array.isArray(remove) || (onlyIf !== null && !nesne(onlyIf)) ||
            ![...Object.keys(set), ...remove].every(globalThis.UHD.safahatFileKey)) throw new Error('Harita yaması geçersiz.');
        const current = (await read(key, false)).data[key] ?? {};
        if (!nesne(current)) throw new Error('Harita deposu geçersiz; mevcut kayıt korundu.');
        const deger = (map, name) => JSON.stringify(Object.hasOwn(map, name) ? map[name] : null);
        const uygun = name => onlyIf === null || !Object.hasOwn(onlyIf, name) || deger(current, name) === deger(onlyIf, name);
        const next = { ...current };
        for (const [name, value] of Object.entries(set)) if (uygun(name)) next[name] = value;
        for (const name of remove) if (uygun(name)) delete next[name];
        try { globalThis.UHD.checkBackup({ app: UHD.BACKUP_APP, format: UHD.BACKUP_FORMAT, data: { [key]: next } }); }
        catch { throw new Error('Harita yaması geçersiz; mevcut kayıt korundu.'); }
        await write({ [key]: next }); return { data: next, revision };
      }
      // Son açılanlar: dosya başa alınır, liste kuyrukta kısaltılır; sekmeler, şerit ve UYAP penceresi birbirinin açtığını silmez.
      if (operation === 'pushRecent') {
        if (!globalThis.UHD.safahatFileKey(args?.key) || !Number.isSafeInteger(args.max) || args.max < 1 || args.max > 100)
          throw new Error('Son açılan dosya kaydı geçersiz.');
        const current = (await read('uhdRecent', false)).data.uhdRecent;
        const next = [args.key, ...(Array.isArray(current) ? current : []).filter(k => typeof k === 'string' && k !== args.key)].slice(0, args.max);
        await write({ uhdRecent: next }); return { data: next, revision };
      }
      if (operation === 'queueSetupScan') return kurulumTaramasiKuyrukla();
      if (operation === 'fillSetupNameIfEmpty') {
        const name = typeof args === 'string' ? args : args?.name;
        if (typeof args === 'object' && args?.scanGuard) {
          const saved = (await read(['uhdJob', 'uhdProgress'], false)).data;
          if (saved.uhdJob?.id !== args.scanGuard.jobId || saved.uhdProgress?.owner !== args.scanGuard.owner)
            return { data: null, revision };
        }
        const prefs = (await read('uhdPrefs')).data.uhdPrefs || {};
        if (prefs.kurulumVekilBekliyor !== true) return { data: null, revision };
        if (typeof name !== 'string' || name.length < 5 || name.length > 100 || name.trim().split(/\s+/).length < 2 ||
            !/^[\p{L}\p{M} '’.-]+$/u.test(name)) throw new Error('Profil adı geçersiz.');
        const next = { ...prefs, myName: String(prefs.myName || '').trim() ? prefs.myName : name.trim(), kurulumVekilBekliyor: false };
        await write({ uhdPrefs: next }); return { data: next, revision };
      }
      if (operation === 'activateSetupScan') {
        const id = typeof args === 'string' ? args : args?.id;
        const saved = (await read(['uhdPrefs', 'uhdIndex', 'uhdJob'])).data, job = saved.uhdJob;
        const progress = typeof args === 'object' && args?.owner ? (await read('uhdProgress', false)).data.uhdProgress : null;
        if (!job?.setupPending || job.stop || job.id !== id || (args?.owner && progress?.owner !== args.owner) || globalThis.UHD.kurulumGerekli(saved.uhdPrefs, saved.uhdIndex))
          return { data: null, revision };
        const next = { ...job, ilkTarama: true, paused: null };
        delete next.setupPending;
        await write({ uhdJob: next });
        return { data: next, revision };
      }
      if (operation === 'cancelSetupScan') {
        const job = (await read('uhdJob')).data.uhdJob;
        if (!job?.setupPending) return { data: false, revision };
        await write({ uhdProgress: { running: false, text: 'Bekleyen ilk tarama iptal edildi.', endedAt: Date.now() } }, ['uhdJob']);
        return { data: true, revision };
      }
      if (operation === 'togglePref') {
        if (!/^[A-Za-z][A-Za-z0-9]*$/.test(args)) throw new Error('Tercih adı geçersiz.');
        const prefs = (await read('uhdPrefs')).data.uhdPrefs || {};
        const current = prefs[args] === undefined && args === 'panelSabit' ? true : prefs[args];
        const next = { ...prefs, [args]: !current };
        await write({ uhdPrefs: next }); return { data: next, revision };
      }
      if (operation === 'writeScan') {
        if (!args || typeof args.jobId !== 'string' || !args.jobId || typeof args.owner !== 'string' || !args.owner ||
            !args.values || typeof args.values !== 'object' || Array.isArray(args.values) || !Array.isArray(args.absent))
          throw new Error('Güncelleme yazma isteği geçersiz.');
        const saved = (await read(['uhdJob', 'uhdProgress'], false)).data;
        // Sahiplik kontrolü ve yazma aynı kuyruktadır: geri yükleme, silme veya devirden sonra eski sekme yazamaz.
        if (saved.uhdJob?.id !== args.jobId || saved.uhdProgress?.owner !== args.owner)
          return { data: false, revision };
        // Kontrol sırasında gelen kullanıcı durdurması eski iş nesnesiyle silinmez; sahibi duraklamayı kaydedebilir.
        const values = saved.uhdJob.stop && args.values.uhdJob?.id === saved.uhdJob.id && args.values.uhdJob.paused !== 'kullanici'
          ? { ...args.values, uhdJob: { ...args.values.uhdJob, stop: true } } : args.values;
        // İş kaydında liste kontrol noktası dışında değişiklik yoksa kayıt şifreli yazılır ama yayınlanmaz: hiçbir dinleyici listCheckpoint okumaz,
        // büyük found listesi her sayfada sekmelere gitmez. Diğer alanlardaki (stop, paused, listDone, stats…) değişiklik yayınlanır.
        const head = job => JSON.stringify({ ...job, listCheckpoint: undefined });
        const quiet = values.uhdJob && typeof values.uhdJob === 'object' && !args.absent.includes('uhdJob') &&
          head(values.uhdJob) === head(saved.uhdJob) ? ['uhdJob'] : [];
        // Taramanın dizin yazıları (ara kayıtlar da son kayıt da) yalnız sürümle duyurulur: binlerce dosyalık dizin her kayıtta
        // bütün sekmelere gitmez; görünen panel ve şerit dizini bir kez okur, görünmeyenler bayat sayar. Evrak izi yayınlanmaz.
        await write(values, args.absent, new Set([...quiet, 'uhdIndex', 'uhdEvrakIzi']), new Set(['uhdIndex']));
        return { data: true, revision };
      }
      if (operation === 'stopScan') {
        if (!args || typeof args.jobId !== 'string' || !args.jobId || typeof args.running !== 'boolean' || typeof args.stop !== 'boolean')
          throw new Error('Güncelleme durdurma isteği geçersiz.');
        const saved = (await read(['uhdJob', 'uhdProgress', 'uhdScanEpoch'], false)).data, progress = saved.uhdProgress;
        if (saved.uhdJob?.id !== args.jobId || (saved.uhdScanEpoch ?? null) !== (args.epoch ?? null) ||
            (progress?.owner ?? null) !== (args.owner ?? null) || !!progress?.running !== args.running ||
            (!args.stop && (progress?.beat ?? null) !== (args.beat ?? null))) return { data: false, revision };
        if (args.stop) await write({ uhdJob: { ...saved.uhdJob, stop: true } });
        // İptal edilen evrak taramasının beklettiği güncelleme geri gelir; o da ayrıca sürdürülür ya da iptal edilir.
        else if (saved.uhdJob.onceki?.id) await write({ uhdJob: saved.uhdJob.onceki, uhdProgress: { running: false, paused: true, endedAt: Date.now(),
          text: 'Yeni evrak taraması iptal edildi. Yarıda kalan güncelleme bekliyor; “Sürdür” ile devam edebilirsiniz.' } });
        else await write({ uhdProgress: { running: false, text: saved.uhdJob.yalnizEvrak ? 'Yeni evrak taraması iptal edildi.' : 'Yarıda kalan güncelleme iptal edildi.', endedAt: Date.now(),
          ...(saved.uhdJob.yalnizEvrak && { yalnizEvrak: true, sonGenel: saved.uhdJob.sonGenel }) } }, ['uhdJob']);
        return { data: true, revision };
      }
      if (operation === 'claimScan') {
        if (!args || typeof args.owner !== 'string' || !args.owner ||
            (args.expectedJobId != null && typeof args.expectedJobId !== 'string') ||
            (args.job != null && (typeof args.job !== 'object' || Array.isArray(args.job) || typeof args.job.id !== 'string' || !args.job.id)))
          throw new Error('Güncelleme sahiplik isteği geçersiz.');
        const saved = (await read(['uhdJob', 'uhdProgress', 'uhdScanEpoch'], false)).data;
        const current = saved.uhdJob, progress = saved.uhdProgress;
        if ((saved.uhdScanEpoch ?? null) !== (args.epoch ?? null) ||
            (current?.id ?? null) !== (args.expectedJobId ?? null) || (!args.job && (!current || current.stop)))
          return { data: null, revision };
        if (progress?.owner && progress.owner !== args.owner && progress.owner !== args.previousOwner) {
          if (globalThis.UHD.taramaCanli(progress, Date.now())) return { data: null, revision };
          // Sinyal ilerideyse bilgisayar saati geri alınmıştır; yürüten sekme bir sonraki sinyalini henüz yazmamış olabilir. İş hemen
          // devredilmez: sinyal şimdiki saate çekilir, sekme gerçekten gittiyse TARAMA_BAYAT_MS sonra devralınır.
          if (progress.running && progress.beat > Date.now()) {
            await write({ uhdProgress: { ...progress, beat: Date.now() } });
            return { data: null, revision };
          }
        }
        if ((Object.hasOwn(args, 'expectedPaused') && (current?.paused ?? null) !== args.expectedPaused) ||
            (Object.hasOwn(args, 'expectedStop') && !!current?.stop !== args.expectedStop)) return { data: null, revision };
        const next = args.job || current;
        await write({ uhdJob: next, uhdProgress: { running: true, owner: args.owner, beat: Date.now(), jobId: next.id, text: String(args.text || '') } });
        return { data: clone(next), revision };
      }
      if (operation === 'pauseSetupScan') {
        const saved = (await read(['uhdJob', 'uhdProgress', 'uhdScanEpoch'], false)).data, job = saved.uhdJob;
        if (!job?.setupPending || job.stop || job.id !== args?.id ||
            (saved.uhdScanEpoch ?? null) !== (args?.epoch ?? null) ||
            globalThis.UHD.taramaCanli(saved.uhdProgress, Date.now()))
          return { data: false, revision };
        await write({ uhdJob: { ...job, paused: 'dogrulama' }, uhdProgress: { running: false, paused: true, error: true, setupPending: true, jobId: job.id,
          text: String(args.text || 'İlk tarama bağlantıyı bekliyor.') } });
        return { data: true, revision };
      }
      if (operation === 'replaceBackup') {
        const data = globalThis.UHD.checkBackup({ app: UHD.BACKUP_APP, format: UHD.BACKUP_FORMAT, data: args });
        // Önce bütün yedek doğrulanır; eski işin iptali ve yedek tek şifreli commit ile birlikte görünür.
        await write({ ...data, uhdScanEpoch: crypto.randomUUID(), uhdProgress: { running: false, text: 'Yedek geri yüklendi.', endedAt: Date.now() } },
          [...UHD.BACKUP_KEYS.filter(k => !Object.hasOwn(data, k)), 'uhdJob'], new Set(YAYINSIZ));
        return { revision };
      }
      if (operation === 'clearAppData') {
        const saved = (await read(null, false)).data;
        if (Object.entries(saved).some(([key, value]) => /^uhdBulkDownload_[0-9a-f]{64}$/.test(key) && value?.pendingDownload))
          return { data: { cleared: false, pending: true }, revision };
        // Bütün hesapların yuvaları ve hesap kaydı da silinir: depo adlarıyla (ham) yazılır.
        const adlar = Object.keys(await native.get(null)).filter(key => validKey(key) && key !== 'uhdScanEpoch');
        await write({ uhdScanEpoch: crypto.randomUUID() }, adlar, new Set(adlar), null, true);
        hesap = null;
        const silinen = Object.keys(saved).filter(key => key !== 'uhdScanEpoch')
          .map(key => key === 'uhdIndex' ? ['uhdIndexRev', { newValue: revision }] : [key, {}]);
        await broadcast(Object.fromEntries([['uhdHesapDuyuru', { newValue: null }], ...silinen]));
        // Vergi Takibi'ne gönderilip henüz alınmamış aktarımlar da bellekteki oturum deposundan silinir.
        try { await chrome.storage.session?.remove('uhdVergiDevir'); } catch { /* yalnız arka planda erişilebilir */ }
        return { data: { cleared: true }, revision };
      }
      if (operation === 'mergeBankCheck') {
        if (!args || typeof args.fileKey !== 'string' || !args.snapshot) throw new Error('Banka takip isteği geçersiz.');
        await epochDenetle(args);
        const current = (await read('uhdBankChecks', false)).data.uhdBankChecks;
        const next = globalThis.UHDBankChecks.mergeSnapshot(current, args.fileKey, args.snapshot, args.yerVar === true);
        await bankaYaz(next, args.yerVar === true || Object.hasOwn(current?.files?.[args.fileKey]?.subjects || {}, args.snapshot.debtorKey));
        return { data: next.files[args.fileKey].subjects[args.snapshot.debtorKey], revision };
      }
      // Dosya ekranı açılırken deponun tamamı sekmeye gitmez, yalnız o dosyanın borçluları gider.
      // bankaYeri: ücretli sorgudan önce, sonuç kaydedilebilir mi? { neden, kesin } ya da null (yer var).
      if (operation === 'bankaOku' || operation === 'bankaYeri') {
        if (!globalThis.UHD.safahatFileKey(args?.fileKey)) throw new Error('Banka takip dosya anahtarı geçersiz.');
        const { uhdBankChecks } = (await read('uhdBankChecks', false)).data;
        return { data: operation === 'bankaYeri' ? await bankaYeri(uhdBankChecks, args) : globalThis.UHDBankChecks.fileSubjects(uhdBankChecks, args.fileKey), revision };
      }
      // "Tüm verileri sil": evrak listesini taşıyan bütün indirme planları ve dizin kaldırılır. Chrome'a kaydı süren
      // bir parça varsa hiçbir plana dokunulmaz; kullanıcı önce indirmeyi durdurur.
      if (operation === 'clearBulkDownloads') {
        // Hesap tanınmışsa yalnız etkin hesabın dizinindeki planlar silinir; öteki hesapların planları yerinde kalır.
        const dizin = yuva() ? (await read('uhdBulkDownloadIndex', false)).data.uhdBulkDownloadIndex : null;
        const keys = yuva()
          ? Object.values(dizin?.files || {}).filter(name => /^uhdBulkDownload_[0-9a-f]{64}$/.test(name)).flatMap(name => [name, name + '_plan', name + '_inen'])
          : Object.keys(await native.get(null)).filter(name => /^uhdBulkDownload_[0-9a-f]{64}(?:_plan|_inen)?$/.test(name));
        for (const name of keys) {
          if (/_(?:plan|inen)$/.test(name)) continue;
          const job = (await read(name, false)).data[name];
          if (job?.pendingDownload) return { data: { cleared: false, pending: true }, revision };
        }
        // Dizinde olmayan indirilenler kayıtları (yalnız tek ZIP inen ya da planı silinen dosyalar): ad, etkin hesabın tuzuyla yeniden türetilip eşleştirilir.
        const inenler = [];
        for (const name of yuva() ? Object.keys(await native.get(null)).filter(ad => /^uhdBulkDownload_[0-9a-f]{64}_inen$/.test(ad) && !keys.includes(ad)) : []) {
          const kayit = (await read(name, false).catch(() => null))?.data[name];
          if (typeof kayit?.fileKey === 'string' && await topluAnahtar(kayit.fileKey) + '_inen' === name) inenler.push(name);
        }
        await write({}, [...keys, ...inenler, 'uhdBulkDownloadIndex', 'uhdZipBekleyen']);
        return { data: { cleared: true, plans: keys.filter(name => !/_(?:plan|inen)$/.test(name)).length }, revision };
      }
      // İndirme geçmişi (UHDIndirmeGecmisi): sekmelerin özet yazısı, kaldırma, başka sekmeye duraklatma isteği ve okuma.
      // Okuma, geçmişi tutulmadan önce kurulmuş planları da (sürüm yükseltmesi) bir kez özetler.
      if (['indirmeListesi', 'indirmeKaydet', 'indirmeSil', 'indirmeIstek', 'indirmeSekmeKapandi', 'indirmeSekmeAcildi'].includes(operation)) {
        const G = globalThis.UHDIndirmeGecmisi;
        if (!G) throw new Error('İndirme geçmişi modülü yüklenemedi.');
        if (operation === 'indirmeListesi') return { data: G.dizin(await gecmisiTamamla()), revision };
        const islem = operation === 'indirmeKaydet' ? { tur: 'kaydet', ogeler: args?.ogeler, sekme: args?.sekme }
          : operation === 'indirmeSil' ? { tur: 'sil', anahtar: args?.anahtar }
            : operation === 'indirmeIstek' ? { tur: 'istek', anahtar: args?.anahtar, no: args?.no }
              : { tur: 'sekmeKapandi', sekme: args?.sekme, ...(operation === 'indirmeSekmeAcildi' ? { oturum: String(args?.oturum || '') } : {}) };
        if (operation === 'indirmeKaydet') await epochDenetle(args);
        const yama = await gecmisYamasi(islem);
        if (Object.keys(yama).length) await write(yama);
        return { data: true, revision };
      }
      if (operation === 'inenOku' || operation === 'inenSifirla') return { data: await inenIslemi(operation, args), revision };
      if (['zipBekle', 'zipBagla', 'zipBitir', 'zipBekleyenler'].includes(operation)) return { data: await zipIslemi(operation, args), revision };
      if (['createBulkDownload', 'getBulkDownload', 'listBulkDownloads', 'discardBulkDownload', 'reserveBulkPart', 'attachBulkPart', 'settleBulkPart'].includes(operation)) {
        const bulk = globalThis.UHDBulkDownload;
        if (!bulk) throw new Error('Parçalı evrak indirme modülü yüklenemedi.');
        const index = (await read('uhdBulkDownloadIndex', false)).data.uhdBulkDownloadIndex || { v: 1, files: {} };
        if (operation === 'listBulkDownloads') {
          const pending = [];
          for (const [fileKey, key] of Object.entries(index.files || {})) {
            if (!/^uhdBulkDownload_[0-9a-f]{64}$/.test(key)) continue;
            const job = (await read(key, false)).data[key];
            if (job && job.fileKey === fileKey && job.pendingDownload)
              pending.push({ fileKey, id: job.id, pendingDownload: job.pendingDownload });
          }
          return { data: pending, revision };
        }
        const fileKey = bulk.fileKey(args?.fileKey), key = await topluAnahtar(fileKey);
        const planKey = key + '_plan', values = (await read([key, planKey], false)).data;
        const saved = values[key], plan = values[planKey];
        const sessiz = new Set([planKey, key + '_inen']);   // bütün hedef listesi ve indirilenler kaydı sekmelere yayınlanmaz
        const silinmis = id => { const files = { ...index.files }; delete files[fileKey];
          return gecmisYamasi({ tur: 'planSil', fileKey, id }).then(yama => ({ uhdBulkDownloadIndex: { v: 1, files }, ...yama })); };
        let job;
        try { job = saved ? bulk.check({ ...(plan || {}), ...saved }) : null; } catch {
          // Bozuk plan sürdürülemez ve inenleri bilinemez: yalnız kullanıcının açık isteğiyle (bozuk), kayda katlanmadan silinir.
          if (operation !== 'discardBulkDownload' || args.bozuk !== true)
            throw Object.assign(new Error('Bu dosyanın kayıtlı indirme planı bozulmuş; okunamıyor.'), { code: 'plan-bozuk' });
          await write(await silinmis(saved.id), [key, planKey], sessiz);
          return { data: true, revision };
        }
        const planOf = value => ({ v: value.v, id: value.id, fileKey: value.fileKey, createdAt: value.createdAt,
          scope: value.scope, includeAttachments: value.includeAttachments,
          ...(value.klasorDuzeni ? { klasorDuzeni: value.klasorDuzeni } : {}), ...(value.dusen ? { dusen: value.dusen } : {}), targets: value.targets });
        const stateOf = value => ({ v: value.v, id: value.id, fileKey: value.fileKey, updatedAt: value.updatedAt,
          cursor: value.cursor, parts: value.parts, pendingDownload: value.pendingDownload, status: value.status });
        if (job && job.fileKey !== fileKey) throw new Error('İndirme planının dosyası uyuşmuyor.');
        if (operation === 'getBulkDownload') return { data: job, revision };
        if (operation === 'createBulkDownload') {
          await epochDenetle(args);
          // yerine: yalnız tamamlanmış ve kaydı süren parçası olmayan o plan tek yazıda katlanıp değişir; başka plan olduğu gibi döner.
          if (job && (args.yerine !== job.id || job.cursor < job.targets.length || job.pendingDownload)) return { data: job, revision };
          if (!job && Object.keys(index.files || {}).length >= 1000) throw new Error('İndirme kayıtları sınırına ulaşıldı. Tamamlanan planları kaldırın.');
          const next = bulk.create(args, crypto.randomUUID());
          await write({ [planKey]: planOf(next), [key]: stateOf(next), uhdBulkDownloadIndex: { v: 1, files: { ...index.files, [fileKey]: key } },
            ...(job ? await inenYamasi(bulk, key + '_inen', job) : {}), ...await gecmisYamasi({ tur: 'plan', job: next, rec: await kayitEtiketi(fileKey) }) }, [], sessiz);
          return { data: next, revision };
        }
        if (!job || job.id !== args.jobId) return { data: null, revision };
        if (operation === 'discardBulkDownload') {
          if (job.pendingDownload) return { data: false, revision };
          await write({ ...await silinmis(job.id), ...await inenYamasi(bulk, key + '_inen', job) }, [key, planKey], sessiz);
          return { data: true, revision };
        }
        const next = operation === 'reserveBulkPart' ? bulk.reserve(job, args, crypto.randomUUID())
          : operation === 'attachBulkPart' ? bulk.attach(job, args.token, args.downloadId)
            : bulk.settle(job, args);
        // Parça kayıtları yalnız küçük ilerleme kaydını yazar (geçmiş büyüyebilir); geçmişteki ilerlemeyi işin sahibi sekme yazar.
        if (next) await write({ [key]: stateOf(next), ...(!plan ? { [planKey]: planOf(next) } : {}) }, [], sessiz);
        return { data: next, revision };
      }
      if (operation === 'getBalance' || operation === 'saveBalance') {
        const key = args?.fileKey;
        if (!globalThis.UHD.safahatFileKey(key)) throw new Error('Kalan tutar dosya anahtarı geçersiz.');
        if (operation === 'saveBalance' && (!Object.hasOwn(args, 'epoch') || args.epoch !== null &&
            (typeof args.epoch !== 'string' || !args.epoch || args.epoch.length > 128))) throw new Error('Kalan tutar sorgu koruması geçersiz.');
        const saved = (await read(operation === 'getBalance' ? 'uhdBalances' : ['uhdBalances', 'uhdScanEpoch'])).data;
        // Silme/geri yükleme ile aynı işlem kuyruğunda kontrol edilir; geç yanıt kaldırılan kaydı canlandıramaz.
        if (operation === 'saveBalance' && (saved.uhdScanEpoch ?? null) !== args.epoch)
          throw new Error('Kalan tutar sorgusundan sonra yerel veriler değişti; geç yanıt kaydedilmedi.');
        const current = globalThis.UHD.checkBalanceStore(saved.uhdBalances);
        const previous = Object.hasOwn(current.files, key) ? current.files[key] : null;
        if (operation === 'getBalance') return { data: previous, revision };
        const snapshot = globalThis.UHD.checkBalanceSnapshot(args.snapshot);
        // Aynı dosyanın geç dönen isteği daha yeni başarılı çekimi değiştiremez.
        if (previous && previous.fetchedAt >= snapshot.fetchedAt) return { data: previous, revision };
        current.files[key] = snapshot;
        await write({ uhdBalances: globalThis.UHD.checkBalanceStore(globalThis.UHD.bakiyeYerAc(current, key)) });
        return { data: snapshot, revision };
      }
      // Araç, taşınmaz ve icra dosyası sorgularının son sonucu. Okuma yalnız istenen dosyanın kayıtlarını verir. malvarligiYeri sorgudan
      // önce kaç eski sonucun silineceğini sayar, depoyu değiştirmez; kayıt yalnız onaylanan (izin) kadarını siler.
      if (operation === 'malvarligiOku' || operation === 'malvarligiYeri' || operation === 'malvarligiKaydet') {
        const model = globalThis.UHDBankChecks, key = args?.fileKey, yaz = operation === 'malvarligiKaydet';
        if (!globalThis.UHD.safahatFileKey(key)) throw new Error('Malvarlığı sorgusu dosya anahtarı geçersiz.');
        if (yaz && (!Object.hasOwn(args, 'epoch') || args.epoch !== null &&
            (typeof args.epoch !== 'string' || !args.epoch || args.epoch.length > 128))) throw new Error('Malvarlığı sorgu koruması geçersiz.');
        const saved = (await read(['uhdMalvarligi', 'uhdScanEpoch'], false)).data;
        const kaydet = store => write({ uhdMalvarligi: store }, [], new Set(YAYINSIZ));
        if (operation === 'malvarligiYeri')
          return { data: { ...model.assetSpace(saved.uhdMalvarligi, key, args.debtorKey, args.tur), epoch: saved.uhdScanEpoch ?? null }, revision };
        if (!yaz) {
          const { store, pruned } = model.pruneAssets(saved.uhdMalvarligi);
          // Süresi dolan kayıt gösterilmez; depodan silinmesi yazılamazsa sonraki okumada yinelenir.
          if (pruned) await kaydet(store).catch(() => {});
          return { data: Object.hasOwn(store.files, key) ? store.files[key] : {}, revision };
        }
        if ((saved.uhdScanEpoch ?? null) !== args.epoch)
          throw new Error('Malvarlığı sorgusundan sonra yerel veriler değişti; geç yanıt kaydedilmedi.');
        // Onay yalnız verildiği yerel veri sürümünde geçerlidir: arada hesap değiştiyse başka hesabın eski sonuçlarını sildirmez.
        const { store, silinen } = model.mergeAsset(saved.uhdMalvarligi, key, args.debtorKey, args.tur, args.kayit, Date.now(),
          args.izin?.epoch === args.epoch ? args.izin : null);
        await kaydet(store);
        return { data: { silinen }, revision };
      }
      if (['getSafahat', 'beginSafahat', 'saveSafahat', 'cancelSafahat'].includes(operation)) {
        const key = args?.fileKey;
        if (!globalThis.UHD.safahatFileKey(key)) throw new Error('Safahat dosya anahtarı geçersiz.');
        const current = globalThis.UHD.checkSafahatStore((await read('uhdSafahat')).data.uhdSafahat, true);
        const now = Date.now(), state = globalThis.UHD.safahatState(current, key, now);
        if (operation === 'getSafahat') return { data: state, revision };
        if (operation === 'beginSafahat') {
          if (state.waitMs || state.busy) return { data: { ...state, allowed: false }, revision };
          // Şifreli geçici kilit sekmeler ve worker yeniden başlaması arasında aynı dosyanın çift isteğini önler.
          const token = crypto.randomUUID();
          current.pending[key] = { token, at: now };
          await write({ uhdSafahat: globalThis.UHD.checkSafahatStore(globalThis.UHD.safahatYerAc(current, key), true) });
          return { data: { ...state, allowed: true, token }, revision };
        }
        const pending = current.pending[key];
        if (operation === 'cancelSafahat') {
          if (pending && pending.token === args.token) { delete current.pending[key]; await write({ uhdSafahat: current }); }
          return { revision };
        }
        if (!pending || pending.token !== args.token || !state.busy) throw new Error('Safahat sorgusu iptal edildi veya süresi doldu; eski kayıt korundu.');
        if (state.waitMs) throw new Error('Safahat başka bir işlemde güncellendi; eski kayıt korundu.');
        const snapshot = globalThis.UHD.checkSafahatSnapshot({ fetchedAt: Math.max(now, pending.at), items: args.items });
        current.files[key] = snapshot;
        delete current.pending[key];
        await write({ uhdSafahat: globalThis.UHD.checkSafahatStore(globalThis.UHD.safahatYerAc(current, key), true) });
        return { data: snapshot, revision };
      }
      // Dizinin yalnız özeti ya da tek kaydı (şema aynı): SW dizini çözer, büyük yanıt sekmeye gitmez. Tarama dizini ve evrak
      // izini aynı iletide okur ve yazar (atomik): ileti sınırına yakınlık (size) ikisinin toplamıdır; izin boyutu zarfından.
      if (operation === 'indexMeta') {
        if (dizinOzeti === undefined && (await read('uhdIndex', false)).data.uhdIndex === undefined) dizinOzeti = null;
        if (!dizinOzeti) return { data: null, revision };
        izBoyutu ??= zarfBoyutu((await native.get(fiziksel('uhdEvrakIzi')))[fiziksel('uhdEvrakIzi')]);
        return { data: { ...clone(dizinOzeti), size: dizinOzeti.size + izBoyutu }, revision };
      }
      if (operation === 'findRecord') {
        if (!globalThis.UHD.safahatFileKey(args?.key)) throw new Error('Dosya anahtarı geçersiz.');
        const records = (await read('uhdIndex', false)).data.uhdIndex?.records;
        return { data: (Array.isArray(records) && records.find(record => record?.key === args.key)) || null, revision };
      }
      if (operation === 'status') {
        const saved = await native.get(null), values = Object.entries(saved).filter(([name]) => validKey(name));
        return { data: { encrypted: true, algorithm: 'AES-256-GCM', automatic: true, extractable: keyRecord.key.extractable, entries: values.length, plaintextEntries: values.filter(([,v])=>!UHDVaultCrypto.isEnvelope(v)).length }, revision };
      }
      throw new Error('Depolama işlemi desteklenmiyor.');
    }, !dizinsiz(operation, args));
    // setupSender'dan farkı bilerek: depo aracısı ön-işlenen (prerender) UYAP belgesine de yanıt verir; içerik betiği sekme etkinleşmeden yüklenir ve önce depodan okur.
    const trusted = sender => sender.id === chrome.runtime.id && (String(sender.url || '').startsWith(chrome.runtime.getURL('')) || (sender.frameId === 0 && String(sender.url || '').startsWith('https://avukat.uyap.gov.tr/')));
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (message?.type !== 'uhd-storage' || !trusted(sender)) return;
      if (YALNIZ_ICERI.has(message.operation)) { reply({ ok: false, code: 'yalniz-iceri', error: 'Depolama işlemi desteklenmiyor.' }); return; }
      // Kod, istemcinin geçici açılış hatasını yeniden denemesine ve kalıcı hatanın raporda türüyle görünmesine yarar.
      // Geçmiş özetinin sahibi olan sekme, iletinin gönderildiği sekmedir; sekme kapanınca iş hemen "Yarım kaldı" olur.
      // Aynı sekmede açılan yeni sayfa (yenileme) o sekmenin eski oturumunun işlerini bırakır (indirmeSekmeAcildi).
      const args = ['indirmeKaydet', 'indirmeSekmeAcildi'].includes(message.operation) && message.args && typeof message.args === 'object' ? { ...message.args, sekme: sender.tab?.id ?? null } : message.args;
      broker(message.operation, args, typeof message.hesap === 'string' ? message.hesap : null).then(result => reply({ ok: true, ...result }), error => reply(error?.code === 'storage-size'
        ? { ok: false, code: 'depo-boyut', error: 'Şifreli depolama işlemi 32 MiB sınırını aşıyor. Mevcut veriler değiştirilmedi.' }
        : ['hesap-uyusmuyor', 'plan-bozuk', 'gec-yazi', 'banka-dolu', 'mal-dolu'].includes(error?.code) ? { ok: false, code: error.code, error: error.message }
        : acilisHatasi && error === acilisHatasi.error && !acilisHatasi.kalici
          ? { ok: false, code: 'depo-gecici', error: 'Şifreli depolama geçici olarak açılamadı. Veriler sıfırlanmadı; birkaç saniye sonra yeniden deneyin.' }
          : { ok: false, code: 'depo-acilamadi', error: 'Şifreli depolama açılamadı veya yazılamadı. Veriler sıfırlanmadı; aynı Chrome profilinde tekrar deneyin.' }));
      return true;
    });
    chrome.tabs?.onRemoved?.addListener?.(tabId => { void broker('indirmeSekmeKapandi', { sekme: tabId }).catch(() => {}); });
    rawListen((changes, area) => {
      if (area !== 'local') { fire(changes, area); return; }
      const value = changes[REV]?.newValue;
      if (ownRevisions.has(value)) return;
      const names = Object.keys(changes).filter(name => validKey(name) && name !== BAG);
      if (!names.length) return;
      // Eski sürümün açık uzantı sayfası düz metin yazarsa aynı kuyrukta şifrele; raw event yayma.
      void transact(async () => {
        if (names.includes('uhdIndex')) dizinOzeti = undefined;
        if (names.includes('uhdEvrakIzi')) izBoyutu = undefined;
        const saved = await native.get(names), encrypted = {}, decoded = {};
        for (const name of names) {
          const raw = saved[name];
          if (raw === undefined) decoded[name] = {};
          else if (UHDVaultCrypto.isEnvelope(raw)) {
            const v = await UHDVaultCrypto.open(keyRecord.key, keyRecord.id, name, raw);
            decoded[name] = v.exists ? { newValue: v.value } : {};
          } else { encrypted[name] = await UHDVaultCrypto.seal(keyRecord.key, keyRecord.id, name, raw); decoded[name] = { newValue: raw }; }
        }
        await commit(encrypted);
        await broadcast(decoded);
      }).catch(() => {});
    });
  }
  // Yalnız okuyan işlemler geçici hatada yinelenir: worker açılışı (SW yeniden başlarken) ya da kasanın 5 sn sonra yeniden
  // açılışı beklenir. Yazılar yinelenmez (çift yan etki olmasın); kalıcı hata ve süre dolan deneme kodlu hatayla düşer.
  const OKUMALAR = new Set(['indirmeListesi', 'get', 'indexMeta', 'findRecord', 'getSafahat', 'getBalance', 'bankaOku', 'bankaYeri', 'malvarligiOku', 'malvarligiYeri', 'getBulkDownload', 'listBulkDownloads', 'inenOku', 'status', 'hesapSayisi']);
  const GECICI = new Set(['depo-gecici', 'depo-yanitsiz']), TEKRAR_MS = [1000, 5000];
  // Sekmenin bağlı olduğu UYAP hesabı: üst çubuktaki adla doğrulanan (hesapDegistir) ya da adı okunamayan sekme hesapları sorarken
  // etkin olan hesap (hesapSayisi; '' hesap kaydı yoktu). İstekle gönderilir, aracı başka hesaba yazmayı reddeder.
  let bagliHesap = null, hesapGecerli = true;
  // Etkin hesap duyurusu: sekmenin bağlı olduğu hesap artık etkin değilse hesapEtkin() düşer, sekme yeniden doğrular. Bütün veriler
  // silindiyse (aktif null) bağ da kalkar; hesapsız depodaki veri ise ilk tanınan hesabın olur, ona bağlı sekme yazmayı sürdürür.
  function hesapDuyurusu(aktif) {
    if (bagliHesap != null && (aktif || '') !== bagliHesap) hesapGecerli = false;
    if (aktif ? bagliHesap === '' : bagliHesap) bagliHesap = aktif;
  }
  async function request(operation, args) {
    checkMessage({ operation, args });
    if (broker) return broker(operation, args);
    for (let deneme = 0; ; deneme++) {
      // Worker yeniden başlarken ya da yanıt kanalı kapanınca sendMessage Chrome'un çerçevesiz, kodsuz hatasıyla düşer; bu hata
      // yanıtsız depo (depo-yanitsiz) sayılır: okuma yinelenir, yazı yinelenmez. Bağlam geçersizleşmesi olduğu gibi iletilir.
      let result, gonderimHatasi = null;
      try {
        result = await chrome.runtime.sendMessage({ type: 'uhd-storage', operation, args, ...(bagliHesap ? { hesap: bagliHesap } : {}) });
      } catch (error) {
        if (/context invalidated|Extension context/i.test(String(error?.message || error))) throw error;
        gonderimHatasi = error;
        result = undefined;
      }
      if (result?.ok) return result;
      const code = typeof result?.code === 'string' ? result.code : result ? 'depo-acilamadi' : 'depo-yanitsiz';
      if (!GECICI.has(code) || !OKUMALAR.has(operation) || deneme >= TEKRAR_MS.length)
        throw Object.assign(new Error(result?.error || 'Şifreli depolama yanıt vermedi. Sayfayı yenileyin.', gonderimHatasi ? { cause: gonderimHatasi } : undefined), { code });
      await new Promise(resolve => { setTimeout(resolve, TEKRAR_MS[deneme]); });
    }
  }
  // Okunan anahtar yanıttan sonra yalnız sürümle duyurulduysa (REREAD) yanıt yamanamaz: okuma yinelenir (en çok üç kez).
  async function duyuruyaKadarOku(query, istenen) {
    let result = await request('get', query);
    for (let i = 0; i < 3 && [...cache].some(([name, e]) => e.value === REREAD && e.revision > result.revision && istenen(name)); i++)
      result = await request('get', query);
    return result;
  }
  const local = {
    async get(query = null) {
      pendingGets++;
      try {
        const keys = keysOf(query), istenen = name => keys == null || keys.includes(name);
        const result = await duyuruyaKadarOku(query, istenen), data = result.data;
        // Yalnız tutulan değer yamar (NOT_KEPT ve REREAD simgedir; depo değeri simge olamaz).
        for (const [name, entry] of cache) if (istenen(name) && entry.revision > result.revision && typeof entry.value !== 'symbol') {
          if (entry.value === undefined) {
            if (query && typeof query === 'object' && !Array.isArray(query) && Object.hasOwn(query, name)) data[name] = clone(query[name]);
            else delete data[name];
          } else data[name] = clone(entry.value);
        }
        const names = new Set([...(keys || Object.keys(data)), ...(keys == null ? cache.keys() : [])]);
        // Okunan değer önbellekte tutulmaz; yalnız revizyon filigranı kalır.
        for (const name of names) if (!cache.has(name) || cache.get(name).revision <= result.revision) {
          cache.set(name, { value: NOT_KEPT, revision: result.revision });
        }
        return data;
      } finally { if (--pendingGets === 0) for (const entry of cache.values()) entry.value = NOT_KEPT; }
    },
    async set(values) { await request('set', values); },
    async remove(keys) { await request('remove', keys); },
    async clear() { await request('clear'); }
  };
  if (!broker) {
    rawListen((changes, area) => { if (area !== 'local') fire(changes, area); });
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (message?.type === 'uhd-storage-changed' && sender.id === chrome.runtime.id && !sender.tab && Number.isSafeInteger(message.revision)) {
        if (message.changes && Object.hasOwn(message.changes, 'uhdHesapDuyuru')) hesapDuyurusu(message.changes.uhdHesapDuyuru?.newValue ?? null);
        const changes = {};
        // Sürüm duyurusu, duyurduğu anahtarın filigranıyla süzülür: okunmuş sürümden eski duyuru dinleyiciye gitmez.
        for (const [key, change] of Object.entries(message.changes || {})) {
          const filigran = cache.get(DUYURU.get(key) || key);
          if (validKey(key) && (!filigran || filigran.revision < message.revision)) changes[key] = change;
        }
        if (Object.keys(changes).length) fire(changes, 'local', message.revision);
      }
    });
  }
  Object.assign(chrome.storage.local, local);
  chrome.storage.onChanged.addListener = fn => listeners.add(fn);
  chrome.storage.onChanged.removeListener = fn => listeners.delete(fn);
  chrome.storage.onChanged.hasListener = fn => listeners.has(fn);
  globalThis.UHDStorage = { local, patchPrefs: async patch => (await request('patchPrefs', patch)).data,
    markFile: async (key, mark, on) => request('markFile', { key, mark, on }),
    mergeNote: async (key, text) => (await request('mergeNote', { key, text })).data,
    patchMap: async patch => (await request('patchMap', patch)).data,
    pushRecent: async (key, max) => (await request('pushRecent', { key, max })).data,
    fillSetupNameIfEmpty: async (name, scanGuard) => (await request('fillSetupNameIfEmpty', scanGuard ? { name, scanGuard } : name)).data,
    queueSetupScan: async () => (await request('queueSetupScan')).data,
    activateSetupScan: async (id, owner) => (await request('activateSetupScan', owner ? { id, owner } : id)).data,
    claimScan: async options => (await request('claimScan', options)).data,
    stopScan: async options => (await request('stopScan', options)).data,
    pauseSetupScan: async (id, epoch, text) => (await request('pauseSetupScan', { id, epoch, text })).data,
    cancelSetupScan: async () => (await request('cancelSetupScan')).data,
    createBulkDownload: async options => (await request('createBulkDownload', options)).data,
    readBulkDownload: async fileKey => (await request('getBulkDownload', { fileKey })).data,
    getBulkDownload: async fileKey => {
      if (broker) await globalThis.UHDBulkDownloadSink?.reconcile(fileKey);
      else await chrome.runtime.sendMessage({ type: 'uhd-download-reconcile', fileKey });
      return (await request('getBulkDownload', { fileKey })).data;
    },
    listBulkDownloads: async () => (await request('listBulkDownloads')).data,
    indirmeListesi: async () => (await request('indirmeListesi')).data,
    // epoch: özetlerin ait olduğu yerel veri sürümü; veriler bu arada silindiyse yazı reddedilir (gec-yazi).
    indirmeKaydet: async (ogeler, epoch) => (await request('indirmeKaydet', { ogeler, ...(epoch === undefined ? {} : { epoch }) })).data,
    indirmeSil: async anahtar => (await request('indirmeSil', { anahtar })).data,
    indirmeIstek: async (anahtar, no) => (await request('indirmeIstek', { anahtar, no })).data,
    indirmeSekmeAcildi: async oturum => (await request('indirmeSekmeAcildi', { oturum })).data,
    clearBulkDownloads: async () => (await request('clearBulkDownloads')).data,
    clearAppData: async () => (await request('clearAppData')).data,
    discardBulkDownload: async (fileKey, jobId, { bozuk = false } = {}) => (await request('discardBulkDownload', { fileKey, jobId, ...(bozuk ? { bozuk: true } : {}) })).data,
    // İndirilenler kaydı: { kimlikler, atlanan, bozuk? }. Tek ZIP işlemlerini yalnız service worker kullanır.
    inenOku: async fileKey => (await request('inenOku', { fileKey })).data,
    inenSifirla: async fileKey => (await request('inenSifirla', { fileKey })).data,
    zipBekle: async options => (await request('zipBekle', options)).data,
    zipBagla: async options => (await request('zipBagla', options)).data,
    zipBitir: async options => (await request('zipBitir', options)).data,
    zipBekleyenler: async () => (await request('zipBekleyenler')).data,
    reserveBulkPart: async options => (await request('reserveBulkPart', options)).data,
    attachBulkPart: async options => (await request('attachBulkPart', options)).data,
    settleBulkPart: async options => (await request('settleBulkPart', options)).data,
    togglePref: async name => (await request('togglePref', name)).data,
    writeScan: async (jobId, owner, values, absent = []) => (await request('writeScan', { jobId, owner, values, absent })).data,
    replaceBackup: async data => { await request('replaceBackup', data); },
    mergeBankCheck: async (fileKey, snapshot, epoch, yerVar) => (await request('mergeBankCheck', { fileKey, snapshot, ...(epoch === undefined ? {} : { epoch }), ...(yerVar ? { yerVar } : {}) })).data,
    bankaOku: async fileKey => (await request('bankaOku', { fileKey })).data,
    bankaYeri: async (fileKey, debtorKey) => (await request('bankaYeri', { fileKey, debtorKey })).data,
    getBalance: async fileKey => (await request('getBalance', { fileKey })).data,
    saveBalance: async (fileKey, snapshot, epoch) => (await request('saveBalance', { fileKey, snapshot, epoch })).data,
    malvarligiOku: async fileKey => (await request('malvarligiOku', { fileKey })).data,
    malvarligiYeri: async (fileKey, debtorKey, tur) => (await request('malvarligiYeri', { fileKey, debtorKey, tur })).data,
    malvarligiKaydet: async (fileKey, debtorKey, tur, kayit, epoch, izin) => (await request('malvarligiKaydet', { fileKey, debtorKey, tur, kayit, epoch, ...(izin ? { izin } : {}) })).data,
    getSafahat: async fileKey => (await request('getSafahat', { fileKey })).data,
    beginSafahat: async fileKey => (await request('beginSafahat', { fileKey })).data,
    saveSafahat: async (fileKey, token, items) => (await request('saveSafahat', { fileKey, token, items })).data,
    cancelSafahat: async (fileKey, token) => { await request('cancelSafahat', { fileKey, token }); },
    indexMeta: async () => (await request('indexMeta')).data,
    findRecord: async key => (await request('findRecord', { key })).data,
    status: async () => (await request('status')).data,
    // Yalnız adı okunamayan sekme sorar: ad gelene dek o an etkin olan hesaba bağlanır, hesap başka pencerede değişince hesapEtkin() düşer.
    hesapSayisi: async () => {
      const { data, aktif } = await request('hesapSayisi');
      bagliHesap = aktif || ''; hesapGecerli = true;
      return data;
    },
    hesapDegistir: async (ad, girisAt) => {
      const sonuc = (await request('hesapDegistir', { ad, girisAt })).data;
      if (sonuc?.ok && typeof sonuc.hesap === 'string') { bagliHesap = sonuc.hesap; hesapGecerli = true; }
      return sonuc;
    },
    bagliHesap: () => bagliHesap || null,
    hesapEtkin: () => hesapGecerli,
    // Legaluga Masaüstü bağlantısı yalnız service worker'da vardır. yaz: değerler, okundukları hesap (hesap) hâlâ etkinse yazılır.
    masaustu: broker ? { bag: async () => (await broker('masaustuBag')).data, bagYaz: async bag => { await broker('masaustuBagYaz', bag); },
      hesap: async () => (await broker('masaustuHesap')).data, yaz: async (values, hesap) => { await broker('set', values, hesap); } } : null };
})();
