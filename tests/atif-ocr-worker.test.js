const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Taranmış evrak OCR işçisi ve uzantı CSP'si için gerileme testleri.
const KOK = path.join(__dirname, '../src');
const ISCI = fs.readFileSync(path.join(KOK, 'extension/atif-ocr-worker.js'), 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(KOK, 'extension/manifest.json'), 'utf8'));
const HTML_PARCA = fs.readFileSync(path.join(KOK, 'fragments/content/037-overview-safahat-notes-and-safe-document-rendering.js.part'), 'utf8');
const UZANTI = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/';

// Ayrılmış (dedicated) Worker benzeri bağlam: `chrome` nesnesi ve `window` yoktur.
function isciBaglami({ konum = UZANTI + 'atif-ocr-worker.js', geciciTuval = false } = {}) {
  const kayit = { importlar: [], secenekler: null, tanimaPencere: [], cizimPencere: [], geciciTuval: [], mesajlar: [], tesseractYuklendi: false };
  let hazir;
  const bitti = new Promise(resolve => { hazir = resolve; });
  const tanici = {
    async setParameters() { return undefined; },
    async recognize() {
      kayit.tanimaPencere.push(typeof ctx.window);
      return { data: { text: 'Yargıtay 9. HD 2020/1234 E., 2021/5678 K.' } };
    },
    async terminate() { return undefined; }
  };
  const pdfjs = {
    getDocument(secenek) {
      // pdf.js gibi: fabrika verilmezse varsayılan DOM fabrikası document.createElement çağırır.
      const Fabrika = secenek?.CanvasFactory || class { create(w, h) { const canvas = ctx.document.createElement('canvas'); canvas.width = w; canvas.height = h; return { canvas, context: canvas.getContext('2d') }; } };
      const fabrika = new Fabrika({ ownerDocument: ctx.document, enableHWA: false });
      const sayfa = {
        getViewport: ({ scale }) => ({ width: 100 * scale, height: 100 * scale }),
        // pdf.js gibi: `window` tanımlıysa çizim adımını window.requestAnimationFrame ile planlar.
        render() {
          kayit.cizimPencere.push(typeof ctx.window);
          if (geciciTuval) {
            // Büyük görüntü küçültme yolu: geçici tuval fabrikadan istenir, yeniden boyutlanır ve bırakılır.
            try {
              const gecici = fabrika.create(50, 70);
              kayit.geciciTuval.push([gecici.canvas.width, gecici.canvas.height, typeof gecici.context.drawImage]);
              fabrika.reset(gecici, 25, 35);
              kayit.geciciTuval.push([gecici.canvas.width, gecici.canvas.height]);
              fabrika.destroy(gecici);
              kayit.geciciTuval.push([gecici.canvas, gecici.context]);
            } catch (e) { return { promise: Promise.reject(e) }; }
          }
          if (typeof ctx.window !== 'undefined') return { promise: new Promise(r => ctx.window.requestAnimationFrame(r)) };
          return { promise: Promise.resolve() };
        },
        cleanup() { return undefined; }
      };
      return { promise: Promise.resolve({ numPages: 1, getPage: async () => sayfa }), async destroy() { return undefined; } };
    }
  };
  class OffscreenCanvas {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() { return { drawImage() { return undefined; } }; }
    async convertToBlob() { return new Blob(['png'], { type: 'image/png' }); }
  }
  const ctx = vm.createContext({
    Blob, URL, Uint8Array, ArrayBuffer, Promise, Object, Number, Math, String, Error, setTimeout, clearTimeout,
    OffscreenCanvas,
    createImageBitmap: async () => ({ width: 40, height: 20, close() { return undefined; } }),
    importScripts(...adlar) {
      kayit.importlar.push(...adlar);
      for (const ad of adlar) {
        if (ad === 'vendor/tesseract/tesseract.min.js') {
          kayit.tesseractYuklendi = true;
          ctx.Tesseract = { async createWorker(dil, oem, secenekler) { kayit.secenekler = { dil, oem, ...secenekler }; return tanici; } };
        } else if (ad === 'vendor/pdfjs-reader.js') {
          ctx.DurusmaPaketiPDFJS = pdfjs;
        } else throw new Error('beklenmeyen içe aktarma: ' + ad);
      }
    },
    postMessage(m) { kayit.mesajlar.push(m); if (m.type === 'OCR_READY') hazir(m); }
  });
  ctx.self = ctx;
  ctx.location = { href: konum };
  ctx.self.location = ctx.location;
  vm.runInContext(ISCI, ctx, { filename: 'atif-ocr-worker.js' });
  const calistir = (tur, bytes) => {
    ctx.onmessage({ data: { type: 'OCR', runId: 'r1', tur, bytes, sayfaSiniri: 12 } });
    return bitti;
  };
  return { ctx, kayit, calistir };
}

const PDF = () => Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]).buffer;

test('OCR işçisi chrome nesnesi olmayan Worker bağlamında paket yollarını kendi adresinden çözer', async () => {
  const { ctx, kayit, calistir } = isciBaglami();
  assert.equal(typeof ctx.chrome, 'undefined');
  const sonuc = await calistir('image', Uint8Array.from([1, 2, 3]).buffer);
  assert.equal(sonuc.code, undefined, JSON.stringify(sonuc));
  assert.equal(sonuc.sayfalar.length, 1);
  assert.match(sonuc.sayfalar[0].metin, /2020\/1234/);
  assert.equal(kayit.secenekler.dil, 'tur');
  assert.equal(kayit.secenekler.workerPath, UZANTI + 'vendor/tesseract/worker.min.js');
  assert.equal(kayit.secenekler.corePath, UZANTI + 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js');
  assert.equal(kayit.secenekler.langPath, UZANTI + 'vendor/tesseract');
  assert.equal(kayit.secenekler.workerBlobURL, false);
  assert.equal(kayit.secenekler.cacheMethod, 'none');
});

test('OCR işçisi uzantı paketi dışındaki adresten motor yüklemez', async () => {
  const { kayit, calistir } = isciBaglami({ konum: 'https://avukat.uyap.gov.tr/atif-ocr-worker.js' });
  const sonuc = await calistir('image', Uint8Array.from([1, 2, 3]).buffer);
  assert.equal(sonuc.code, 'ocr-motor');
  assert.equal(kayit.secenekler, null);
  assert.equal(sonuc.sayfalar.length, 0);
});

test('Paketteki Tesseract betikleri uzak işçi, WASM veya dil verisi adresi içermez', () => {
  const klasor = path.join(KOK, 'extension/vendor/tesseract');
  for (const ad of ['tesseract.min.js', 'worker.min.js']) {
    const adres = fs.readFileSync(path.join(klasor, ad), 'utf8').match(/https?:\/\/[^"'\s]+/i)?.[0];
    assert.equal(adres, undefined, `${ad}: uzak kaynak adresi bulunmamalı`);
  }
});

test('Tesseract için geçici window taklidi geri alınır; metinsiz PDF çizimi requestAnimationFrame aramaz', async () => {
  const { ctx, kayit, calistir } = isciBaglami();
  const sonuc = await calistir('pdf', PDF());
  assert.equal(sonuc.code, undefined, JSON.stringify(sonuc));
  assert.equal(sonuc.sayfalar.length, 1);
  assert.deepEqual(kayit.cizimPencere, ['undefined']);
  assert.deepEqual(kayit.tanimaPencere, ['undefined']);
  assert.equal(typeof ctx.window, 'undefined');
  assert.deepEqual(kayit.importlar, ['vendor/pdfjs-reader.js', 'vendor/tesseract/tesseract.min.js']);
});

test('metinsiz PDF çiziminde pdf.js\'in geçici tuvali document olmayan işçide OffscreenCanvas\'tan gelir', async () => {
  const { ctx, kayit, calistir } = isciBaglami({ geciciTuval: true });
  assert.equal(typeof ctx.document, 'undefined');
  const sonuc = await calistir('pdf', PDF());
  assert.equal(sonuc.code, undefined, JSON.stringify(sonuc));
  assert.equal(sonuc.sayfalar.length, 1);
  assert.deepEqual(kayit.geciciTuval, [[50, 70, 'function'], [25, 35], [null, null]]);
});

// Uzantı sayfaları (popup, Ayarlar, Duruşma Paketi, görünmeyen PTT belgesi), service worker ve işçileri için yönerge
// bazlı izin listesi; her yönerge yalnız burada yazılı değerleri taşır. Yazılmayan yükleme türleri (resim, yazı tipi,
// medya) default-src 'self' ile yalnız paketten. Betik yalnız paketten (WebAssembly derlemesi dahil; işçiler script-src'ye
// düşer). Stil yalnız paketten: arayüz stilini stil dosyası, CSSOM (adoptedStyleSheets) ve sınıfla yazar; satır içi
// <style> öğesi ve style özniteliği yoktur (JS'ten el.style ataması CSP'ye takılmaz). Ağ: paket, Tesseract çekirdeğinin
// gömülü wasm'ı (data:), künye havuzu ve görünmeyen PTT sorgusu. Çerçeve yalnız resmî PTT formu (görünmez Duruşma
// Paketi çerçevesi önizleme göstermez). Kaynaklar yalnız kökendir, yol taşımaz.
// İçerik betikleri bu politikaya tabi değildir.
const CSP_IZINLERI = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  'object-src': ["'self'"],
  'style-src': ["'self'"],
  // 127.0.0.1:47822: aynı bilgisayardaki Legaluga Masaüstü (isteğe bağlı eşitleme).
  'connect-src': ["'self'", 'data:', 'https://legaluga.com', 'https://www.ptt.gov.tr', 'http://127.0.0.1:47822'],
  'frame-src': ['https://www.ptt.gov.tr'],
  'base-uri': ["'none'"],
  'form-action': ["'none'"]
};

test('uzantı sayfası CSP yönerge bazlı izin listesine uyar: varsayılan paket, betik paketten, ağ ve çerçeve yalnız bilinen kökenlere', () => {
  const csp = MANIFEST.content_security_policy;
  assert.deepEqual(Object.keys(csp), ['extension_pages']);
  const yonergeler = csp.extension_pages.split(';').map(x => x.trim()).filter(Boolean).map(x => x.split(/\s+/));
  // Tarayıcı yinelenen yönergenin ikincisini yok sayar; her yönerge bir kez yazılır.
  const adlar = yonergeler.map(([ad]) => ad);
  assert.equal(new Set(adlar).size, adlar.length, adlar.join(' '));
  assert.deepEqual(Object.fromEntries(yonergeler.map(([ad, ...degerler]) => [ad, degerler])), CSP_IZINLERI);
  for (const [ad, ...degerler] of yonergeler) {
    for (const deger of degerler) {
      // Hiçbir yönergede 'unsafe-*' kaynak değeri yoktur ('wasm-unsafe-eval' yalnız WebAssembly derlemesidir).
      assert.doesNotMatch(deger, /^'unsafe-|\*|^https?:$/, `${ad} ${deger}`);
      if (/^https?:/.test(deger)) assert.equal(deger, new URL(deger).origin, `${ad}: kaynak yol taşımaz (${deger})`);
    }
  }
  assert.equal(MANIFEST.sandbox, undefined);
});

// default-src 'self' altında sayfaların HTML'i yalnız paketteki göreli dosyaları yükler; satır içi betik ve stil yoktur
// (satır içi betik script-src'ye takılır). Stil dosyası <link> ile, betik src ile gelir.
test('uzantı sayfalarının HTML\'i yalnız paketten yükler; satır içi betik, stil öğesi ve style özniteliği yok', () => {
  const sayfalar = [MANIFEST.action.default_popup, MANIFEST.options_ui.page,
    ...MANIFEST.web_accessible_resources.flatMap(x => x.resources).filter(x => x.endsWith('.html')), 'ptt-offscreen.html'];
  assert.deepEqual(sayfalar, ['popup.html', 'options.html', 'durusma-paketi.html', 'ptt-offscreen.html']);
  for (const ad of sayfalar) {
    const html = fs.readFileSync(path.join(KOK, 'extension', ad), 'utf8');
    assert.doesNotMatch(html, /<style\b|\sstyle\s*=|\son[a-z]+\s*=|javascript:/i, ad);
    for (const [, govde] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) assert.equal(govde.trim(), '', `${ad}: satır içi betik`);
    const kaynaklar = [...html.matchAll(/\s(?:src|href)\s*=\s*"([^"]*)"/gi)].map(([, adres]) => adres);
    assert.ok(kaynaklar.length, ad);
    for (const adres of kaynaklar) assert.match(adres, /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(?:js|css)$/, `${ad}: ${adres}`);
  }
});

test('evrak HTML çerçevesinin CSP metni değişmez', () => {
  const satirlar = HTML_PARCA.split(/\r?\n/).filter(x => /\bHTML_CSP\s*=/.test(x));
  assert.equal(satirlar.length, 1);
  assert.equal(satirlar[0].trim(), "const HTML_CSP = \"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:\";");
});

// ---- İşçi: taranmış TIFF gerçek tiff.js ve UTIF ile açılır; tuval, bitmap ve Tesseract sahtedir.
const PAKET = path.join(KOK, 'extension');
// Sentetik tek sayfa, sıkıştırmasız 1 bit TIFF: yön (274) ve inç başına çözünürlük (282/283) alanlarıyla.
function tiffYap({ g, y, yon = 1, dx = 200, dy = 200 }) {
  const veri = Math.ceil(g / 8) * y;
  const alanlar = [[256, 4, 1, g], [257, 4, 1, y], [258, 3, 1, 1], [259, 3, 1, 1], [262, 3, 1, 0], [273, 4, 1, 'veri'],
    [274, 3, 1, yon], [277, 3, 1, 1], [278, 4, 1, y], [279, 4, 1, veri], [282, 5, 1, 'dx'], [283, 5, 1, 'dy'], [296, 3, 1, 2]];
  const ifd = 8, oranYeri = ifd + 2 + alanlar.length * 12 + 4, veriYeri = oranYeri + 16;
  const bytes = new Uint8Array(veriYeri + veri);
  const v = new DataView(bytes.buffer);
  bytes.set([0x49, 0x49, 42, 0]); v.setUint32(4, ifd, true);
  v.setUint16(ifd, alanlar.length, true);
  const yer = { veri: veriYeri, dx: oranYeri, dy: oranYeri + 8 };
  alanlar.forEach(([etiket, tur, sayi, deger], i) => {
    const p = ifd + 2 + i * 12;
    v.setUint16(p, etiket, true); v.setUint16(p + 2, tur, true); v.setUint32(p + 4, sayi, true);
    v.setUint32(p + 8, yer[deger] ?? deger, true);
  });
  v.setUint32(oranYeri, dx, true); v.setUint32(oranYeri + 4, 1, true);
  v.setUint32(oranYeri + 8, dy, true); v.setUint32(oranYeri + 12, 1, true);
  for (let i = 0; i < veri; i++) bytes[veriYeri + i] = i % 7 ? 0 : 0x81;
  return bytes.buffer;
}
async function isciCalistir(bytes, tur = 'tiff') {
  const tuvaller = [], okunan = [], iletiler = [];
  class OffscreenCanvas {
    constructor(width, height) { this.width = width; this.height = height; this.cizim = []; tuvaller.push(this); }
    getContext() {
      const c = this.cizim;
      return { fillRect() {}, transform: (...a) => c.push(['transform', ...a]), drawImage: (b, ...a) => c.push(['drawImage', b.width, b.height, ...a]) };
    }
    async convertToBlob({ type }) { return { tuval: this, type }; }
  }
  const baglam = vm.createContext({
    ArrayBuffer, Blob, URL, console, performance, DOMException, setTimeout, OffscreenCanvas,
    ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } },
    createImageBitmap: async (kaynak, o = {}) => ({ width: o.resizeWidth || kaynak.width, height: o.resizeHeight || kaynak.height, close() {} }),
    location: { href: UZANTI + 'atif-ocr-worker.js' },
    postMessage: m => iletiler.push(m)
  });
  baglam.self = baglam;
  baglam.importScripts = (...adlar) => {
    for (const ad of adlar) {
      if (!ad.startsWith('vendor/tesseract/')) { vm.runInContext(fs.readFileSync(path.join(PAKET, ad), 'utf8'), baglam); continue; }
      baglam.Tesseract = { createWorker: async () => ({ async setParameters() {}, async terminate() {},
        async recognize(png) { okunan.push(png.tuval); return { data: { text: 'Yargıtay 3. HD 2010/119 E., 2010/478 K.' } }; } }) };
    }
  };
  vm.runInContext(fs.readFileSync(path.join(PAKET, 'atif-ocr-worker.js'), 'utf8'), baglam);
  baglam.onmessage({ data: { type: 'OCR', runId: 'ocr-1', tur, bytes, sayfaSiniri: 12 } });
  for (let i = 0; i < 400 && !iletiler.some(m => m.type === 'OCR_READY'); i++) await new Promise(r => setTimeout(r, 5));
  return { tuvaller, okunan, iletiler, hazir: iletiler.find(m => m.type === 'OCR_READY') };
}
const cizimi = t => t.cizim.find(c => c[0] === 'drawImage');
const donusumu = t => t.cizim.find(c => c[0] === 'transform');

const KENAR = Number(/const KENAR = (\d+);/.exec(ISCI)[1]);

test('OCR işçisi TIFF sayfasını görüntüleyicideki yön ve faks piksel oranıyla Tesseract\'a verir', async () => {
  // 204×98 dpi A4 faks: kaynak 1728×1143 piksel, görünen oran ≈ 1728×2379; uzun kenar KENAR'a sığar.
  const faks = await isciCalistir(tiffYap({ g: 1728, y: 1143, dx: 204, dy: 98 }));
  assert.equal(faks.hazir.code, undefined);
  assert.equal(faks.okunan.length, 1);
  const t = faks.okunan[0];
  assert.equal(Math.max(t.width, t.height), KENAR);
  assert.ok(Math.abs(t.height / t.width - 1143 * (204 / 98) / 1728) < 0.005, `${t.width}×${t.height}`);
  const [, bg, by, x, yy, w, hh] = cizimi(t);
  assert.deepEqual([x, yy, w, hh], [0, 0, t.width, t.height]);
  assert.equal(bg, t.width, 'kaynak eksenindeki bitmap görünen enle çözülür');
  assert.ok(by < hh * 0.5, 'faks sayfası dikeyde uzatılır');
  assert.equal(donusumu(t), undefined, 'yönsüz sayfa döndürülmez');

  // Orientation=6: yatay taranıp etiketlenen sayfa dik okunur; kaynak 60×40, görünen 40×60.
  const dik = (await isciCalistir(tiffYap({ g: 60, y: 40, yon: 6 }))).okunan[0];
  assert.deepEqual([dik.width, dik.height], [40, 60]);
  assert.deepEqual(donusumu(dik), ['transform', 0, 1, -1, 0, 40, 0]);
  assert.deepEqual(cizimi(dik), ['drawImage', 60, 40, 0, 0, 60, 40]);

  // Orientation=8 ve faks oranı birlikte: kaynak 50×20, dikey katsayı 204/98 → görünen ≈ 42×50.
  const ikisi = (await isciCalistir(tiffYap({ g: 50, y: 20, yon: 8, dx: 204, dy: 98 }))).okunan[0];
  assert.deepEqual([ikisi.width, ikisi.height], [42, 50]);
  assert.deepEqual(donusumu(ikisi), ['transform', 0, -1, 1, 0, 0, 50]);
  assert.deepEqual(cizimi(ikisi), ['drawImage', 50, 20, 0, 0, 50, 42]);
});

test('OCR işçisi her okunan sayfayı ayrıca bildirir; son ileti aynı sayfaları taşır', async () => {
  const { iletiler, hazir } = await isciCalistir(tiffYap({ g: 60, y: 40 }));
  assert.deepEqual(iletiler.map(m => m.type), ['OCR_PROGRESS', 'OCR_PAGE', 'OCR_READY']);
  const sayfa = iletiler[1];
  assert.deepEqual(Object.keys(sayfa).sort(), ['metin', 'no', 'runId', 'type']);
  assert.deepEqual([sayfa.runId, sayfa.no, sayfa.metin], ['ocr-1', 1, 'Yargıtay 3. HD 2010/119 E., 2010/478 K.']);
  assert.deepEqual([...hazir.sayfalar].map(p => [p.no, p.metin]), [[1, sayfa.metin]]);   // dizi işçinin vm alanında kurulur
});
