'use strict';
/* Yerel uzantı worker'ı. Evrak baytları yalnız INIT ile gelir; ağdan dava verisi istemez. */
// Yerel pdf.js mesaj/akış işleyicileri Promise.try kullanır. Eski worker çalışma ortamlarında
// geri dönüş vendor yüklenmeden kurulur; yerleşik API varsa korunur. Çağrı hemen yapılır, hata reddedilir.
if (typeof Promise.try !== 'function') Object.defineProperty(Promise, 'try', {
  configurable: true, writable: true,
  value: function (callback, ...args) {
    return new this((resolve, reject) => {
      try { resolve(callback(...args)); } catch (error) { reject(error); }
    });
  }
});
// pdf.js (1,6 MB) yalnız PDF okuyan işlerde yüklenir: metin işlerinde PDF açılınca ve paketin metin denetiminde.
// Tek belge dönüşümü yüklemez. Yükleme hatası opak işçi hatası yerine document-runtime koduyla döner.
function pdfOkuyucuYukle() {
  if (!globalThis.DurusmaPaketiPDFJS) {
    try { importScripts('vendor/pdfjs-reader.js'); } catch { /* aşağıda kodlu hata verilir */ }
  }
  if (typeof globalThis.DurusmaPaketiPDFJS?.getDocument !== 'function')
    throw Object.assign(new Error('PDF okuyucu yüklenemedi'), { code: 'document-runtime' });
  return globalThis.DurusmaPaketiPDFJS;
}
// pdf-lib ve fontkit yalnız PDF üreten işlerde (paket, tek belge) yüklenir; metin işleri pdf.js ile yetinir.
// Sıra korunur: durusma-paketi-pdf.js ve UDF çizici iki globali yüklenirken okur.
function pdfMotoruYukle() {
  if (!globalThis.PDFLib || !globalThis.fontkit) importScripts('vendor/pdf-lib.min.js', 'vendor/fontkit.umd.js');
  if (!globalThis.DurusmaPaketiPDF) importScripts('durusma-paketi-pdf.js');
}

let session = null;
let controller = null;
const post = (data, transfer) => self.postMessage(data, transfer || []);
const sameRun = runId => session && session.runId === runId;
const sorunlari = error => error?.issues || [{ id: error?.id || null, code: error?.code || 'unexpected',
  message: error?.message || 'Paket oluşturulamadı' }];
const fault = (runId, error) => post({ type: 'FAILED', runId, issues: sorunlari(error) });
// İçeriğin biçimi ilk baytlardan; UYAP'ın bildirdiği tür yanlış olabilir (dosya ekranı da önce baytlara bakar).
function kind(item) {
  const b = new Uint8Array(item.bytes || []);
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'pdf';
  if (b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) ||
    (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a))) return 'tiff';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) return 'zip';
  if (!globalThis.DurusmaPaketiMetin) importScripts('durusma-paketi-metin.js');
  return globalThis.DurusmaPaketiMetin ? globalThis.DurusmaPaketiMetin.tur(b) : 'unknown';
}
const unsupported = (item, message) => Object.assign(new Error(`${item.title || item.id}: ${message}`), { code: 'format-unsupported', id: item.id });
// JPEG APP1 kesimindeki EXIF yön etiketi (0x0112); yoksa ya da okunamıyorsa 1 (düz). bas: kesim verisinin başı.
function exifOrientation(dv, bas, end) {
  const t = bas + 6;
  if (end - t < 14 || dv.getUint32(bas) !== 0x45786966 || dv.getUint16(bas + 4) !== 0) return 1;
  const order = dv.getUint16(t), le = order === 0x4949;
  if ((!le && order !== 0x4d4d) || dv.getUint16(t + 2, le) !== 42) return 1;
  let p = t + dv.getUint32(t + 4, le);
  if (p + 2 > end) return 1;
  const count = dv.getUint16(p, le); p += 2;
  for (let i = 0; i < count && p + 12 <= end; i++, p += 12) {
    if (dv.getUint16(p, le) !== 0x0112) continue;
    const value = dv.getUint16(p + 8, le);
    return dv.getUint16(p + 2, le) === 3 && value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}
// PNG/JPEG başlığı çözülmeden okunur: sıkıştırılmış küçük dosya dev bir RGBA tamponuna dönüşmesin.
function imageSize(item, detected, limits = session?.limits || {}) {
  const b = new Uint8Array(item.bytes), dv = new DataView(item.bytes);
  const bad = () => { throw Object.assign(new Error(`${item.title || item.id}: resim başlığı geçersiz`), { code: 'image-load', id: item.id }); };
  let width = 0, height = 0, orientation = 1;
  if (detected === 'png') {
    if (b.length < 33 || dv.getUint32(8) !== 13 || dv.getUint32(12) !== 0x49484452) bad();
    width = dv.getUint32(16); height = dv.getUint32(20);
    let p = 8, ended = false;
    while (p + 12 <= b.length) {
      const n = dv.getUint32(p), tag = dv.getUint32(p + 4);
      if (p + 12 + n > b.length || (p !== 8 && tag === 0x49484452)) bad();
      p += 12 + n;
      if (tag === 0x49454e44) { if (n !== 0 || p !== b.length) bad(); ended = true; break; }
    }
    if (!ended) bad();
  } else {
    const frames = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let p = 2;
    while (p < b.length) {
      if (b[p++] !== 0xff) bad();
      while (b[p] === 0xff) p++;
      const marker = b[p++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (p + 2 > b.length) bad();
      const n = dv.getUint16(p);
      if (n < 2 || p + n > b.length) bad();
      if (frames.has(marker)) {
        if (n < 8 || width) bad();
        height = dv.getUint16(p + 3); width = dv.getUint16(p + 5);
      }
      if (marker === 0xe1 && orientation === 1) orientation = exifOrientation(dv, p + 2, p + n);
      p += n;
    }
  }
  if (!width || !height) bad();
  const positive = (n, fallback) => Number.isSafeInteger(n) && n > 0 ? Math.min(n, fallback) : fallback;
  const pixels = width * height;
  if (width > 32768 || height > 32768 || pixels > positive(limits.maxImagePixels, 16 * 1024 * 1024) ||
    pixels * 16 > positive(limits.maxWorkingBytes, 256 * 1024 * 1024))
    throw Object.assign(new Error(`${item.title || item.id}: resim çözünürlüğü veya çalışma belleği sınırı aşıldı`), { code: 'image-limit', id: item.id });
  return { width, height, orientation };
}
// JPEG ve PNG resim tek sayfaya, kenar boşluğuyla ve oranı korunarak yerleştirilir (yatay resim yatay sayfa).
// pdf-lib EXIF yönünü uygulamaz: telefon fotoğrafı tarayıcıdaki gibi dik görünsün diye 3, 6 ve 8 yönleri döndürülür
// (aynalı yönler ham bırakılır).
async function imagePdf(item, detected, limits) {
  const size = imageSize(item, detected, limits);
  const PDF = globalThis.PDFLib;
  const pdf = await PDF.PDFDocument.create();
  let image;
  try { image = detected === 'jpg' ? await pdf.embedJpg(new Uint8Array(item.bytes)) : await pdf.embedPng(new Uint8Array(item.bytes)); }
  catch { throw Object.assign(new Error(`${item.title || item.id}: resim açılamadı veya bozuk`), { code: 'image-load', id: item.id }); }
  if (image.width !== size.width || image.height !== size.height)
    throw Object.assign(new Error(`${item.title || item.id}: resim ölçüleri başlığıyla uyuşmuyor`), { code: 'image-load', id: item.id });
  const angle = { 3: 180, 6: -90, 8: 90 }[size.orientation] || 0, turned = angle === 90 || angle === -90;
  // vw/vh: resmin sayfada görünen (döndürülmüş) ölçüleri.
  const vw = turned ? image.height : image.width, vh = turned ? image.width : image.height;
  const wide = vw > vh;
  const [w, h] = wide ? [841.89, 595.28] : [595.28, 841.89];
  const margin = 28.35;
  const scale = Math.min((w - 2 * margin) / vw, (h - 2 * margin) / vh, 1.5);
  const iw = image.width * scale, ih = image.height * scale;
  const x = (w - vw * scale) / 2, y = (h - vh * scale) / 2;
  const page = pdf.addPage([w, h]);
  // Döndürme (x, y) çevresinde ve saat yönünün tersinedir; başlangıç noktası görünen kutu yerinde kalacak biçimde kayar.
  if (!angle) page.drawImage(image, { x, y, width: iw, height: ih });
  else page.drawImage(image, { x: x + (angle === -90 ? 0 : angle === 90 ? ih : iw), y: y + (angle === 90 ? 0 : angle === -90 ? iw : ih),
    width: iw, height: ih, rotate: PDF.degrees(angle) });
  return pdf.save();
}
async function fontFile(file) {
  const url = new URL(`vendor/fonts/${file}`, self.location.href);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Yerel font yüklenemedi: ${file}`);
  return new Uint8Array(await res.arrayBuffer());
}
async function hash(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function prepare(item, fonts, signal, onPage, limits = session?.limits || {}) {
  const detected = kind(item);
  const declared = String(item.format || '').toLowerCase();
  const name = globalThis.DurusmaPaketiMetin?.AD || {};
  if (detected === 'zip' && declared !== 'udf')
    throw unsupported(item, `${declared && declared !== 'bin' ? declared.toUpperCase() : 'ZIP'} paketi PDF paketine eklenemiyor; özgün evrakı indirin`);
  if (!['pdf', 'tiff', 'zip', 'html', 'xml', 'text', 'jpg', 'png'].includes(detected))
    throw unsupported(item, `${name[detected] || 'tanınmayan'} biçimindeki evrak PDF paketine eklenemiyor${declared && !['bin', 'bilinmiyor'].includes(declared) ? ` (UYAP türü: ${declared.toUpperCase()})` : ''}; özgün evrakı indirin`);
  const originalSha256 = await hash(item.bytes);
  if (detected === 'pdf') return { ...item, format: 'pdf', originalSha256, sourceFormat: 'pdf' };
  if (detected === 'jpg' || detected === 'png') {
    return { ...item, bytes: await imagePdf(item, detected, limits), format: 'pdf', sourceFormat: detected, originalSha256, sourcePages: 1, warnings: [] };
  }
  if (detected === 'html' || detected === 'xml' || detected === 'text') {
    // Metin evrakı okunur sayfalara çevrilir (UDF paragraf çizicisiyle); görünüm özgün evraktan farklıdır.
    let made;
    try {
      const { model, uyarilar } = globalThis.DurusmaPaketiMetin.model(item.bytes, { mime: item.mime, tur: detected });
      if (limits.completeText && uyarilar.some(x => /sonu aktarılmadı/.test(x)))
        throw Object.assign(new Error('Evrak metni eksiksiz okunamadı'), { code: 'text-limit' });
      if (!globalThis.DurusmaPaketiUDF) importScripts('durusma-paketi-udf.js');
      made = await globalThis.DurusmaPaketiUDF.convert({ model, diagnostics: { complete: true }, signal, limits, fonts, esnek: true, uyarilar });
    } catch (error) {
      if (signal.aborted || error?.code === 'cancelled') throw error;
      // Metin evrakı UDF çizicisiyle çizilir; çizicinin udf-* kodu metin koduna çevrilir, kullanıcıya "UDF" diye görünmez.
      const code = error?.code === 'udf-page-limit' ? 'page-limit' : error?.code === 'udf-budget' ? 'text-limit'
        : !error?.code || /^udf-/.test(error.code) ? 'text-convert' : error.code;
      throw Object.assign(new Error(`${item.title || item.id}: ${error?.code === 'metin-bos' ? error.message : `${name[detected]} evrak PDF’e çevrilemedi`}`),
        { code, id: item.id });
    }
    return { ...item, bytes: made.bytes, format: 'pdf', sourceFormat: detected === 'text' ? 'txt' : detected, originalSha256,
      sourcePages: made.sourcePages, warnings: made.warnings || [] };
  }
  if (detected === 'tiff') {
    if (!globalThis.DurusmaPaketiTIFF) importScripts('durusma-paketi-tiff.js');
    const made = await globalThis.DurusmaPaketiTIFF.convert({ bytes: item.bytes, signal, limits, onPage });
    if (made.diagnostics?.complete !== true) throw Object.assign(new Error('TIFF sayfaları eksiksiz dönüştürülemedi'),
      { code: 'tiff-incomplete', id: item.id });
    return { ...item, bytes: made.bytes, format: 'pdf', sourceFormat: 'tiff', originalSha256,
      sourcePages: made.sourcePages, warnings: made.warnings || [] };
  }
  if (!globalThis.DurusmaPaketiUDF) importScripts('durusma-paketi-udf.js');
  // Yalnız belgede kullanılan yüzler (aile ve biçime göre) yüklenir; paketteki evraklar yüklenmiş yüzleri paylaşır.
  for (const [key, file] of Object.entries(globalThis.DurusmaPaketiUDF.fontDosyalari(item.udfModel)))
    if (!fonts[key]) fonts[key] = await fontFile(file);
  const made = await globalThis.DurusmaPaketiUDF.convert({ bytes: item.bytes, model: item.udfModel,
    diagnostics: item.udfDiagnostics, signal, limits, fonts });
  if (made.diagnostics?.complete !== true) throw Object.assign(new Error('UDF eksiksiz dönüştürülemedi'),
    { code: 'udf-incomplete', id: item.id });
  return { ...item, bytes: made.bytes, format: 'pdf', sourceFormat: 'udf', originalSha256,
    sourcePages: made.sourcePages, warnings: made.warnings || [] };
}
// Tek belge: mevcut biçim dönüştürücüleri kullanılır; paket kapağı, içindekiler ve sayfa numarası eklenmez.
const SINGLE_FORMATS = new Set(['udf', 'tiff', 'tif', 'jpg', 'jpeg', 'png', 'html', 'htm', 'xml', 'txt', 'text']);
const SINGLE_LIMITS = Object.freeze({ pages: 300, maxPages: 300, maxImagePixels: 16 * 1024 * 1024,
  maxWorkingBytes: 256 * 1024 * 1024, outputBytes: 128 * 1024 * 1024, completeText: true });
let singlePdfJob = null;
async function singlePdf(data) {
  const runId = data.runId;
  if (singlePdfJob || controller || textBusy) { post({ type: 'SINGLE_PDF_READY', runId, code: 'document-busy' }); return; }
  const job = { runId, controller: new AbortController() };
  singlePdfJob = job;
  const signal = job.controller.signal;
  try {
    pdfMotoruYukle();
    const item = data.item;
    if (!item || typeof item.id !== 'string' || !item.id || !(item.bytes instanceof ArrayBuffer) || !item.bytes.byteLength)
      throw Object.assign(new Error('Belge girişi geçersiz'), { code: 'document-invalid' });
    if (item.bytes.byteLength > 64 * 1024 * 1024)
      throw Object.assign(new Error('Belge kaynak sınırını aşıyor'), { code: 'source-limit' });
    if (!SINGLE_FORMATS.has(String(item.format || '').toLowerCase())) throw unsupported(item, 'PDF dönüşümü desteklenmiyor');
    const detected = kind(item);
    if (detected === 'pdf' || (detected === 'zip' && String(item.format).toLowerCase() !== 'udf'))
      throw unsupported(item, 'Özgün evrakı indirin');
    if (detected === 'zip' && (!item.udfModel || item.udfDiagnostics?.complete !== true))
      throw Object.assign(new Error('UDF eksik çözüldü'), { code: 'udf-incomplete' });
    // Metin evrakı Serif normal ve kalınla çizilir; UDF'nin yüzleri prepare'de belgeye göre yüklenir.
    const fonts = ['html', 'xml', 'text'].includes(detected)
      ? { regular: await fontFile('LiberationSerif-Regular.ttf'), bold: await fontFile('LiberationSerif-Bold.ttf') } : {};
    signal.throwIfAborted();
    const made = await prepare(item, fonts, signal, (page, total) => {
      if (!signal.aborted && singlePdfJob === job) post({ type: 'SINGLE_PDF_PROGRESS', runId, page, total });
    }, SINGLE_LIMITS);
    signal.throwIfAborted();
    if (singlePdfJob !== job) return;
    const bytes = made.bytes instanceof ArrayBuffer ? new Uint8Array(made.bytes) : made.bytes;
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 5 || bytes.byteLength > SINGLE_LIMITS.outputBytes ||
      bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46 || bytes[4] !== 0x2d)
      throw Object.assign(new Error('PDF çıktısı geçersiz veya çok büyük'), { code: 'output-limit' });
    if (!Number.isSafeInteger(made.sourcePages) || made.sourcePages < 1 || made.sourcePages > SINGLE_LIMITS.pages)
      throw Object.assign(new Error('PDF sayfa sınırı geçersiz'), { code: 'page-limit' });
    const warnings = (made.warnings || []).filter(x => typeof x === 'string').slice(0, 20).map(x => x.slice(0, 500));
    if (['html', 'xml', 'text'].includes(detected)) warnings.unshift('Evrak okunur metin olarak PDF’e çevrildi; özgün sayfa düzeni korunmaz.');
    const output = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    post({ type: 'SINGLE_PDF_READY', runId, bytes: output, warnings }, [output]);
  } catch (error) {
    if (singlePdfJob === job) post({ type: 'SINGLE_PDF_READY', runId,
      code: signal.aborted ? 'cancelled' : /^[a-z][a-z0-9-]{0,40}$/.test(error?.code || '') ? error.code : 'document-convert' });
  } finally { if (singlePdfJob === job) singlePdfJob = null; }
}
// Paket hiç oluşmadığında bildirilen liste: son hatanın evrakları ve daha önce atlananlar (alınamayan, dönüştürülemeyen, elenen).
const paketOlusmadi = (issues, atlananlar, code) => Object.assign(new Error('Paket oluşturulamadı'), { code,
  issues: [...issues, ...atlananlar.map(x => ({ id: x.id, message: x.reason }))] });
// Paket, reddedilen evraklar atlanarak yeniden kurulur. Kusurlu evrak (şifreli, form, bozuk) kalıcı çıkar. Sayfa ya da boyut
// sınırına sığmayan evrak yalnız o seçimde yer olmadığı için çıkar: sonradan kusurlu bir evrak elenirse yer açılır, sığmayanlar
// geri konup yerleştirme baştan yapılır; rapordaki sınır nedeni böylece son seçim için doğrudur. Her turda ya kusurlu ya da
// sığmayan en az bir evrak çıkar, kusurlular geri gelmez: döngü biter. Evraka bağlanamayan hata ya da hiç evrak kalmaması
// paketi düşürür; o zaman daha önce atlananlar da nedeniyle bildirilir.
const SINIR_KODLARI = new Set(['page-limit', 'source-limit']);
async function paketiKur({ items, orderedIds, excluded, skip, signal, options }) {
  let adaylar = items, kept = items, kusurlular = excluded, sigmayanlar = [];
  for (;;) {
    const ids = new Set(kept.map(item => item.id)), skipped = [...kusurlular, ...sigmayanlar];
    try {
      const result = await globalThis.DurusmaPaketiPDF.build({ ...options, items: kept, orderedIds: orderedIds.filter(id => ids.has(id)), excluded: skipped });
      return { ...result, excluded: skipped };
    } catch (error) {
      if (signal.aborted || error?.code === 'cancelled') throw error;
      const found = sorunlari(error);
      const kusurlu = found.filter(issue => !SINIR_KODLARI.has(issue?.code));
      const cikan = new Set((kusurlu.length ? kusurlu : found).map(issue => issue?.id));
      const kalan = (kusurlu.length ? adaylar : kept).filter(item => !cikan.has(item.id));
      if (!found.length || !kalan.length || !found.every(issue => ids.has(issue?.id)))
        throw paketOlusmadi(found, skipped, error?.code);
      kept = kalan;
      if (kusurlu.length) { adaylar = kalan; kusurlular = [...kusurlular, ...skip(kusurlu)]; sigmayanlar = []; }
      else sigmayanlar = [...sigmayanlar, ...skip(found)];
    }
  }
}
async function start(message) {
  const { runId } = message;
  if (!sameRun(runId) || controller) return;
  controller = new AbortController();
  const signal = controller.signal;
  try {
    pdfMotoruYukle();
    // İçindekiler ve rapor, yazı tipinde olmayan karakteri UDF çizicisinin eşdeğer tablosuyla yazar.
    if (!globalThis.DurusmaPaketiUDF) importScripts('durusma-paketi-udf.js');
    // Paket oluşturucu çıktının metnini pdf.js ile denetler.
    pdfOkuyucuYukle();
    if (!Array.isArray(session.items) || session.items.length > 100 ||
      session.items.some(item => typeof item.id !== 'string' || !item.id ||
        !(item.bytes instanceof ArrayBuffer) || item.bytes.byteLength > 64 * 1024 * 1024))
      throw Object.assign(new Error('Paket evrak sınırı veya byte girişi geçersiz'), { code: 'input-limit' });
    if (session.items.reduce((n, item) => n + item.bytes.byteLength, 0) > 64 * 1024 * 1024)
      throw Object.assign(new Error('Paket kaynak boyutu 64 MiB sınırını aşıyor'), { code: 'source-limit' });
    const byId = new Map(session.items.map(item => [item.id, item]));
    if (byId.size !== session.items.length) throw Object.assign(new Error('Yinelenen evrak kimliği'), { code: 'selection' });
    const orderedIds = message.orderedIds || session.items.map(item => item.id);
    if (!Array.isArray(orderedIds) || orderedIds.length > 100 || new Set(orderedIds).size !== orderedIds.length ||
      orderedIds.some(id => !byId.has(id)))
      throw Object.assign(new Error('Sıralı evrak seçimi geçersiz'), { code: 'selection' });
    // Kapak ve içindekiler Serif normal ve kalın ister; evrakların öteki yüzleri prepare'de eklenir.
    const fonts = { regular: await fontFile('LiberationSerif-Regular.ttf'),
      bold: await fontFile('LiberationSerif-Bold.ttf') };
    const items = [], conversionIssues = [];
    for (const id of orderedIds) {
      if (signal.aborted) throw Object.assign(new Error('Durduruldu'), { code: 'cancelled' });
      const item = byId.get(id);
      try {
        if (!item) throw Object.assign(new Error('Seçilen evrak bulunamadı'), { code: 'selection', id });
        const progressText = `${items.length + conversionIssues.length + 1}/${orderedIds.length} evrak hazırlanıyor · ${item.title || 'Evrak'}`;
        post({ type: 'PROGRESS', runId, phase: 'convert', itemId: id, message: progressText });
        // Çok sayfalı TIFF'te her sayfa bildirilir; panel ilerleyen işi süre sınırıyla kesmez.
        items.push(await prepare(item, fonts, signal, (page, total) =>
          post({ type: 'PROGRESS', runId, phase: 'convert', itemId: id, message: `${progressText} · sayfa ${page}/${total}` })));
      } catch (error) {
        if (signal.aborted) throw error;
        conversionIssues.push({ id, code: error?.code || 'convert',
          message: error?.message || 'Evrak dönüştürülemedi' });
      }
    }
    if (conversionIssues.length && !items.length) throw paketOlusmadi(conversionIssues, session.excluded || []);
    const reason = issue => {
      const title = byId.get(issue.id)?.title || issue.id;
      return String(issue.message || '').startsWith(`${title}: `) ? issue.message.slice(title.length + 2) : issue.message;
    };
    const skip = issues => issues.map(issue => ({ id: issue.id, title: byId.get(issue.id)?.title || 'Evrak', reason: reason(issue) }));
    const excluded = [...(session.excluded || []), ...skip(conversionIssues)];
    const result = await paketiKur({ items, orderedIds, excluded, skip, signal, options: { fontRegular: fonts.regular, fontBold: fonts.bold,
      signal, limits: session.limits, onProgress: e => post({ type: 'PROGRESS', runId, ...e }) } });
    if (signal.aborted || !sameRun(runId)) return;
    const output = result.bytes.buffer.slice(result.bytes.byteOffset, result.bytes.byteOffset + result.bytes.byteLength);
    post({ type: 'READY', runId, bytes: output, pageCount: result.pageCount,
      entries: result.entries, incomplete: result.incomplete, excluded: result.excluded }, [output]);
  } catch (error) {
    if (signal.aborted || error?.code === 'cancelled') post({ type: 'CANCELLED', runId });
    else fault(runId, error);
  } finally { if (sameRun(runId)) controller = null; }
}
// Banka cevapları (89/1): seçilen evrakların metni. PDF'in metni pdf.js ile, UYAP'ın KEP/e-yazışma eklerini açtığı ZIP'in
// içindeki PDF ve HTML'ler, HTML'in görünen metni. Metin yalnız dosya ekranına döner; saklanmaz.
const METIN_SINIR = 400000;
const METIN_BYTE_SINIR = 64 * 1024 * 1024;
const METIN_TOPLAM_SINIR = 2 * 1024 * 1024;
// pdf.js metin okumasının ortak ayarları (banka cevabı ve Atıflar): betik, eval, WASM, yazı tipi/CMap indirme kapalı.
const PDF_OKUMA = Object.freeze({ isEvalSupported: false, enableScripting: false, useWasm: false,
  disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, disableAutoFetch: true,
  cMapUrl: null, standardFontDataUrl: null, wasmUrl: null, isOffscreenCanvasSupported: false,
  isImageDecoderSupported: false, verbosity: 0 });
let textBusy = false;
const textError = (message, code = 'text-incomplete') => Object.assign(new Error(message), { code });
function textCap(text) {
  if (text.length > METIN_SINIR) throw textError('Evrak metin sınırını aşıyor; tamamı okunamadı.', 'text-limit');
  return text;
}
// Aynı satırda öncekinin bittiği yerde süren parça (aralık eşiği pdf-markdown.js ile aynı). Taban çizgisi kayan parça
// bitişik değildir: üst simge dipnot işareti önündeki sözcüğe eklenmesin. Konumu bilinmeyen parça da ayrıdır.
function parcaBitisik(a, b) {
  const p = a.transform, q = b.transform, boy = Math.min(a.height, b.height);
  if (!p || !q || !(boy > 0)) return false;
  const uzun = Math.hypot(p[0], p[1]), dx = q[4] - p[4], dy = q[5] - p[5];
  const aralik = (dx * p[0] + dy * p[1]) / uzun - a.width, kayma = Math.abs(dy * p[0] - dx * p[1]) / uzun;
  return kayma <= 0.1 * boy && aralik >= -0.3 * boy && aralik <= Math.max(1.2, 0.12 * boy);
}
// Yazı tipinde bulunmayan harfler ikinci yazı tipiyle yazılınca pdf.js sözcüğü böler: "Dan", "ış", "tay". Araya giren parça
// ASCII harf ve rakam taşımaz. Boşluk yalnız bu parça ile bitişik komşusu arasında kaldırılır: konum tek başına yetmez,
// dolgusuz iki sütun da böyle bitişir; kalın "2018/2" yanındaki "5" ile yanlış karar numarası olur.
const ikameParca = metin => /[\u00c0-\u024f]/.test(metin) && !/[A-Za-z0-9]/.test(metin);
// Küçük harften sonra büyük harf gelmez; büyük harfle başlayan ya da tümü büyük yazılan sözcük geçerlidir.
const sozcukYazimi = metin => (metin.match(/\p{L}+/gu) || []).every(s => /^(?:\p{Lu}?\p{Ll}*|\p{Lu}+)$/u.test(s));
// Sınırın iki yanında boşluk, rakam ya da rakama değen noktalama varsa parçalar ayrı kalır. Komşu da ikame parça olabilir: satır
// sonundaki "Müdürlüğü" sözcüğünde "ğ" ve "ü".
const ikameKomsusu = (a, b) => !!a && !!b && a.fontName !== b.fontName && (ikameParca(a.str) || ikameParca(b.str)) &&
  !/(?:\s|\d[^\p{L}\s]{0,4})$/u.test(a.str) && !/^(?:\s|[^\p{L}\s]{0,4}\d)/u.test(b.str) && parcaBitisik(a, b);
// Tümü büyük harfli iki alanın sınırını yazım göstermez: "HD" + "İLAMI", "2018/2 K" + "İŞ", "GEREĞİ" + "HUKUK GENEL KURULU".
// Künyenin kısaltması, mahkeme adı ya da numara etiketi yandaki sözcüğe eklenirse kunye-ayikla.js mahkemeyi tanımaz ve numara
// önceki mahkemeye yazılır; bu yüzden künye sözcüğünün bittiği ve başladığı yer ayrı kalır. Denetlenen sınır \n ile gösterilir.
const KUNYE_SINIRI = new RegExp([
  // Solda biten kısaltma ve ad. "Kararı", "esasına", "Dairesinin", "Mahkemesiyle" tek sözcüktür.
  '(?<!\\p{L})(?:Y?[HC](?:D|GK|DBK)|[HC]\\.G\\.K|VDDK|[YD]?İB{1,2}G?K|İDDK|BAM|BİM|AYM|YARG[Iı]TAY|DAN[Iı]ŞTAY|DA[İI]RE|ESAS|KARAR)\\n(?!ı(?![hrsşz]))',
  '\\d ?\\.? ?[HC]\\. ?D\\n', '(?<!\\p{L})(?:DAN[Iı]ŞTAY|DAN\\.|D\\.) ?\\d{1,2} ?\\. ?D\\n', '(?:DA[İI]RES|MAHKEMES)[İI]\\n(?=\\p{L})(?!N[İIEDC]|Y[LS]|D[İI]R|Z)',
  // Sağda başlayan ad ve kısaltma; bölge adliye mahkemesinin ili.
  '\\n(?:HUKUK|CEZA|KARAR|ESAS|MAHKEME|YEREL|YARG[Iı]|DAN[Iı]Ş|BÖLGE|ANAYASA|VERG[İI]|BÜYÜK GENEL|BAŞVURU|(?:Y|D|DAN|YARG)\\. ?\\d)',
  '\\n(?:Y?[HC]\\.?G\\.?K|[HC]DBK|DİBK|VDDK|(?:BAM|AYM)(?!\\p{L}))',
  '\\n(?:ADANA|ANKARA|ANTALYA|BURSA|DEN[İI]ZL[İI]|D[İI]YARBAKIR|ERZURUM|GAZ[İI]ANTEP|KAYSER[İI]|KONYA|SAKARYA|SAMSUN|TEK[İI]RDAĞ|TRABZON|VAN) (?:BAM|BÖLGE)',
  '\\p{L}\\n(?:[İi]DAR[İI]|[İi]ÇT[İI]HA|[İi]ST[İI]NAF|[İi]LK DERECE|(?:[İi]STANBUL|[İi]ZM[İI]R) (?:BAM|BÖLGE)|İ\\.?D\\.?D\\.?K)',
  // Yazıyla numaralı daire; bitişik yazılan "Onikinci", "Yirmiüçüncü" ve "Otuzikinci" tek sözcüktür.
  '(?<!(?<!\\p{L})(?:ON|Y[İI]RM[İI]|OTUZ|KIRK|ELL[İI]))\\n(?:(?:ON|Y[İI]RM[İI]|OTUZ|KIRK|ELL[İI]) ?)?(?:B[İI]R|[İi]K|ÜÇ|DÖRD|BEŞ|ALT|YED|SEK[İI]Z|DOKUZ|ON|Y[İI]RM)[İIıUÜ]?NC[İIıUÜ] (?:HUKUK|CEZA|DA[İI]RE)',
  // "YİBK" ve "DİBK" kendi başına kısaltmadır.
  '(?:\\p{L}{2}|(?!Y|D\\nİ\\.?B\\.?K)\\p{L})\\nİ\\.?B\\.?(?:B\\.?)?(?:G\\.?)?K'
].join('|'), 'iu');
// Numaranın ardında biten ya da önünde başlayan E./K. etiketi. "2018/2019 E" + "ĞİTİM", "2018/2 E" + "ŞİT", "2018/2 K" + "ış" tek sözcüktür.
// Cümle sonundaki noktadan sonra büyük harfle başlayan alan da ayrıdır: bitişirse numara önceki cümlenin mahkemesine yazılır. "A.Ş.", "Ltd.Şti." bölünmez.
const YIL_NO = '(?:19|20)\\d{2} ?/ ?';
const ETIKET_SINIRI = new RegExp([
  `${YIL_NO}[\\d()-]{1,14} ?E\\n(?![Ğğ]|[Şş](?:[İi](?:[TtNnYy]|[Kk](?![AaÂâ])|(?!\\p{L}))|[YyLlDd]|(?!\\p{L})))`,
  `${YIL_NO}[\\d()-]{1,14} ?K\\n(?!ı\\p{Ll})`,
  // Esasın ardındaki karar numarasında etiket "Kış", "Kırk" gibi okunsa da ayrı kalır; yoksa karar numarası düşer.
  `(?<!\\p{L})[Ee](?:sas|SAS)?[^\\p{L}\\d]{0,4}(?:(?:ve|ile) )?${YIL_NO}[\\d()-]{1,14} ?K\\nı`,
  `(?:İ\\nE|\\n[EK](?=[.:]| ?NO))[NO .:]{1,8}${YIL_NO}`, `\\nE ${YIL_NO}[\\d()-]{1,14}[ ,;-]{1,3}K ?${YIL_NO}`, '\\p{L}{4}\\.\\n\\p{Lu}'
].join('|'), 'u');
function kunyeSiniri(once, sonra) {
  const yer = `${once}\n${sonra}`.replace(/ +/g, ' ');
  return KUNYE_SINIRI.test(yer) || ETIKET_SINIRI.test(yer);
}
// Araya giren parçanın önündeki ve ardındaki parçayla aynı sözcükte olup olmadığı. satir: satırın o yere kadarki, ardi: parçadan sonraki metni.
function ikameSinirlari(once, parca, sonra, satir, ardi) {
  const kuyruk = ikameKomsusu(once, parca) ? once.str.slice(-40).match(/\p{L}*$/u)[0] : null;
  const bas = ikameKomsusu(parca, sonra) ? sonra.str.match(/^\p{L}*/u)[0] : null;
  let sol = kuyruk !== null && sozcukYazimi(kuyruk + parca.str) && !kunyeSiniri(satir, parca.str + ardi);
  let sag = bas !== null && sozcukYazimi(parca.str + bas) && !kunyeSiniri(satir + parca.str, ardi);
  // "K" + "İ" + "stinaf": büyük harf yeni sözcüğü başlatır. İki yandaki yazı tipi farklıysa hangisine ait olduğu bilinmez.
  if (sol && sag && !sozcukYazimi(kuyruk + parca.str + bas)) sol = false;
  else if (sol && sag && kuyruk && bas && once.fontName !== sonra.fontName) sol = sag = false;
  return { sol, sag };
}
// Aynı yazı tipindeki "5" ile "YİBK" alanını pdf.js "5Y" diye birleştirir. Rakama değen kısaltma tanınmaz, numarası önceki mahkemeye
// yazılır; "D.İ.B.K." de Danıştay yerine Yargıtay kurulu okunur. Kısaltma rakamdan boşlukla ayrılır.
const rakamdanAyir = (yazi, ardi) => /\d(?:[YD]\nİB{1,2}G?K|D\.\nİ\.B\.K)(?!\p{L})/u.test(`${yazi.slice(-3)}\n${ardi}`) ? yazi.replace(/[YD]\.?$/, ' $&') : yazi;
// PDF sayfasının metni parça parça; her parçanın ardında satır sonu, boşluk ya da (sözcük sürüyorsa) hiçbir şey vardır.
// pdf.js sözcük arasını kendi boşluk parçasıyla da bildirir.
function* pdfMetinParcalari(items) {
  const parcalar = items.filter(it => typeof it?.str === 'string'), surer = new Set();
  // Parçanın aynı satırdaki devamı. Yalnız ikame parça komşusuna bitişebilir; öteki parçaların arası boşluktur.
  const ardi = i => {
    const sonu = parcalar.slice(i, i + 8).findIndex(p => p.hasEOL);
    return parcalar.slice(i + 1, i + 1 + (sonu < 0 ? 8 : sonu)).reduce((metin, p, n) => metin + (n && !ikameParca(p.str) && !ikameParca(parcalar[i + n].str) ? ' ' : '') + p.str, '');
  };
  let satir = '';
  for (const [i, it] of parcalar.entries()) {
    if (ikameParca(it.str)) {
      const { sol, sag } = ikameSinirlari(parcalar[i - 1], it, parcalar[i + 1], satir, ardi(i).slice(0, 40));
      if (sol) surer.add(i - 1);
      if (sag) surer.add(i);
    }
    satir = (satir + (surer.has(i - 1) ? '' : ' ') + it.str).slice(-60);
  }
  for (const [i, it] of parcalar.entries()) {
    const yazi = surer.has(i) && /\d[YD]\.?$/.test(it.str) ? rakamdanAyir(it.str, ardi(i)) : it.str;
    const sonraki = parcalar[i + 1];
    const bosluksuz = sonraki && (/\s$/.test(it.str) || /^\s/.test(sonraki.str) || surer.has(i));
    yield yazi + (it.hasEOL ? '\n' : bosluksuz ? '' : ' ');
  }
}
async function metinCikar(bytes, budget, derinlik = 0, progress = () => {}, sources = [], yol = []) {
  const b = new Uint8Array(bytes);
  const kaynak = (type, metin) => {
    // ZIP sırası ve tam yol birlikte tutulur: aynı ada sahip iki ek birbirine karışmaz.
    sources.push({ yol, type, metin, bytes: b.slice().buffer });
    return metin;
  };
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) {
    const pdfjs = pdfOkuyucuYukle();
    const task = pdfjs.getDocument({ data: b.slice(), ...PDF_OKUMA });
    try {
      const doc = await task.promise;
      if (!Number.isSafeInteger(doc.numPages) || !doc.numPages) throw textError('PDF sayfa sayısı geçersiz.', 'pdf-text');
      if (doc.numPages > 30) throw textError('PDF 30 sayfa metin okuma sınırını aşıyor; tamamı okunamadı.', 'text-limit');
      let s = '';
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        try {
          const items = (await page.getTextContent()).items;
          if (!Array.isArray(items)) throw textError('PDF metni eksik çözüldü.', 'pdf-text');
          let pageText = '';
          for (const parca of pdfMetinParcalari(items)) pageText = textCap(pageText + parca);
          if (!pageText.trim()) throw textError('PDF sayfasında okunabilir metin yok; taranmış evrakı özgün haliyle inceleyin.', 'text-ocr');
          s = textCap(s + pageText + '\n');
          progress();
        } finally { page.cleanup(); }
      }
      return kaynak('application/pdf', s);
    } catch (error) {
      if (error?.code) throw error;
      throw textError('PDF açılamadı veya metni eksiksiz okunamadı.', 'pdf-text');
    } finally { await task.destroy(); }
  }
  if (b[0] === 0x50 && b[1] === 0x4b) {
    if (derinlik >= 2) throw textError('İç içe ZIP okuma sınırı aşıldı; tamamı okunamadı.', 'text-limit');
    if (!globalThis.DurusmaPaketiZip) importScripts('durusma-paketi-zip.js');
    const zip = globalThis.DurusmaPaketiZip.girdiler(b);
    let s = '';
    for (const [indis, g] of zip.liste.entries()) {
      // UYAP dosya dökümü talep ve taraf bilgileri taşır; banka cevabı değildir.
      if (/(^|[\\/])dosyabilgileriv2\.xml$/i.test(g.ad) || /[\\/]$/.test(g.ad)) continue;
      if (/\.(docx?|odt|rtf|eml|msg|xlsx?|pptx?)$/i.test(g.ad))
        throw textError('ZIP içinde metni okunamayan evrak var; paketin tamamı okunamadı.', 'text-unsupported');
      if (!/\.(pdf|html?|txt|xml|zip|eyp|udf|jpe?g|png|tiff?)$/i.test(g.ad)) continue;
      if (++budget.entries > 200) throw textError('ZIP toplam girdi sınırı aşıldı; tamamı okunamadı.', 'text-limit');
      const opened = await globalThis.DurusmaPaketiZip.ac(zip, g, { maxBytes: METIN_BYTE_SINIR - budget.expanded });
      budget.expanded += opened.byteLength;
      s = textCap(s + '\n' + await metinCikar(opened, budget, derinlik + 1, progress, sources, [...yol, { indis, ad: g.ad }]));
      progress();
    }
    if (!s.trim()) throw textError('ZIP paketinde okunabilir evrak metni bulunamadı.', 'text-empty');
    return s;
  }
  if (!globalThis.DurusmaPaketiMetin) importScripts('durusma-paketi-metin.js');
  const tur = globalThis.DurusmaPaketiMetin.tur(b);
  if (tur !== 'html' && tur !== 'text' && tur !== 'xml') throw textError('Evrak biçiminden metin çıkarılamıyor; özgün evrakı inceleyin.', 'text-unsupported');
  if (b.byteLength > 4 * 1024 * 1024) throw textError('Metin kaynak boyutu sınırı aşıldı; tamamı okunamadı.', 'text-limit');
  if (tur === 'text') return kaynak('text/plain', textCap(globalThis.DurusmaPaketiMetin.coz(b, '')));
  const { model, uyarilar } = globalThis.DurusmaPaketiMetin.model(b, { tur });
  if (model.kesildi || model.paketTani?.complete === false || uyarilar.some(x => /çok uzun|sonu aktarılmadı|kesildi|eksik/i.test(x)))
    throw textError('Evrak metni eksik çözüldü.', 'text-limit');
  return kaynak(tur === 'html' ? 'text/html' : 'application/xml',
    textCap(model.bolumler.flat().map(block => block.parcalar.map(part => part.yazi).join('')).join('\n')));
}
// Önizleme için yalnız özgün dosyaları çıkarır: metin, muhatap veya cevap sonucu okunmaz.
async function kaynaklariAc(bytes, budget, sources, yol = []) {
  const b = new Uint8Array(bytes), name = yol.at(-1)?.ad || '';
  if (b[0] === 0x50 && b[1] === 0x4b && !/\.(udf|usf|docx|xlsx|pptx|odt)$/i.test(name)) {
    if (yol.length >= 2) throw textError('İç içe ZIP okuma sınırı aşıldı.', 'source-limit');
    if (!globalThis.DurusmaPaketiZip) importScripts('durusma-paketi-zip.js');
    const zip = globalThis.DurusmaPaketiZip.girdiler(b);
    for (const [indis, entry] of zip.liste.entries()) {
      if (/[\\/]$/.test(entry.ad) || /(^|[\\/])dosyabilgileriv2\.xml$/i.test(entry.ad)) continue;
      if (++budget.entries > 200) throw textError('ZIP toplam girdi sınırı aşıldı.', 'source-limit');
      const opened = await globalThis.DurusmaPaketiZip.ac(zip, entry, { maxBytes: METIN_BYTE_SINIR - budget.expanded });
      budget.expanded += opened.byteLength;
      await kaynaklariAc(opened, budget, sources, [...yol, { indis, ad: entry.ad }]);
    }
    return;
  }
  if (!b.byteLength || sources.length >= 200) throw textError('Özgün belge kaynağı sınırı geçersiz.', 'source-limit');
  // MIME yalnız özgün ad ve biçim imzasından gelir. Etkin HTML içerik sayfa önizlemesinde temizlenir.
  let type = 'application/octet-stream';
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) type = 'application/pdf';
  else if (/\.html?$/i.test(name)) type = 'text/html';
  else if (/\.txt$/i.test(name)) type = 'text/plain';
  else if (/\.xml$/i.test(name)) type = 'application/xml';
  else if (/\.(udf|usf)$/i.test(name)) type = 'text/udf';
  else if (b[0] === 0xff && b[1] === 0xd8) type = 'image/jpeg';
  else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) type = 'image/png';
  else if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) type = 'image/gif';
  else if (b[0] === 0x42 && b[1] === 0x4d) type = 'image/bmp';
  else if (b[0] === 0x49 && b[1] === 0x49 || b[0] === 0x4d && b[1] === 0x4d) type = 'image/tiff';
  sources.push({ yol, type, bytes: b.slice().buffer });
}
async function metinler(data) {
  if (textBusy) { post({ type: 'TEXT_READY', runId: data.runId, texts: [], error: 'Metin işçisi başka bir evrakı okuyor.' }); return; }
  const items = data.items;
  if (!Array.isArray(items) || !items.length || items.length > 200 ||
    items.some(x => typeof x?.id !== 'string' || !x.id || x.id.length > 512 || !(x.bytes instanceof ArrayBuffer) || !x.bytes.byteLength) ||
    new Set(items.map(x => x.id)).size !== items.length || items.reduce((n, x) => n + x.bytes.byteLength, 0) > METIN_BYTE_SINIR) {
    post({ type: 'TEXT_READY', runId: data.runId, texts: [], error: 'Metin evrak seçimi veya 64 MiB kaynak sınırı geçersiz.' }); return;
  }
  textBusy = true;
  const out = [];
  const budget = { entries: 0, expanded: 0, characters: 0 };
  try {
    for (const item of items) {
      try {
        const sources = [];
        if (data.sourcesOnly === true) {
          await kaynaklariAc(item.bytes, budget, sources);
          if (!sources.length) throw textError('Pakette özgün belge bulunamadı.', 'source-empty');
          out.push({ id: item.id, complete: true, sources });
          continue;
        }
        const metin = await metinCikar(item.bytes, budget, 0,
          () => post({ type: 'TEXT_PROGRESS', runId: data.runId, itemId: item.id }), sources);
        if (!metin.trim()) throw textError('Evrakta okunabilir metin bulunamadı.', 'text-empty');
        if (budget.characters + metin.length > METIN_TOPLAM_SINIR) throw textError('Toplam metin sınırı aşıldı; tamamı okunamadı.', 'text-limit');
        budget.characters += metin.length;
        out.push({ id: item.id, metin, complete: true, sources });
      } catch (error) {
        out.push({ id: item.id, metin: '', complete: false, code: error?.code || 'text-incomplete',
          hata: error?.code ? error.message : 'Metin eksiksiz çıkarılamadı; özgün evrakı inceleyin.' });
      }
    }
    post({ type: 'TEXT_READY', runId: data.runId, texts: out }, out.flatMap(x => (x.sources || []).map(s => s.bytes)));
  } finally {
    textBusy = false;
  }
}
// Atıflar (1.19.47): dosya ekranında açık tek PDF'in sayfa sayfa metni. Metni olmayan ve okunamayan sayfalar ayrı sayılır;
// yalnız okunamayan sayfalardan oluşan sonuç hata verir. Sayfa ve karakter sınırından sonrası okunmaz (kesildi). pdf.js'in
// hata iletisi evrak bilgisi taşıyabileceği için yalnız kod döner. Metin yalnız dosya ekranına gider, saklanmaz.
const PDF_SAYFA_SINIR = 300;
const PDF_METIN_SINIR = 2 * 1024 * 1024;
async function pdfSayfalari(data) {
  const b = data.bytes instanceof ArrayBuffer ? new Uint8Array(data.bytes) : null;
  const sinir = Number.isSafeInteger(data.sayfaSiniri) && data.sayfaSiniri > 0 ? Math.min(data.sayfaSiniri, PDF_SAYFA_SINIR) : PDF_SAYFA_SINIR;
  const sayfalar = [];
  let sonuc, task = null, bosSayfa = 0, hataSayfa = 0, karakter = 0;
  if (!b || b.byteLength < 5 || b.byteLength > METIN_BYTE_SINIR || b[0] !== 0x25 || b[1] !== 0x50 || b[2] !== 0x44 || b[3] !== 0x46) sonuc = { code: 'pdf-invalid' };
  else {
    try {
      task = pdfOkuyucuYukle().getDocument({ data: b.slice(), ...PDF_OKUMA });
      const doc = await task.promise;
      const toplamSayfa = doc.numPages;
      if (!Number.isSafeInteger(toplamSayfa) || toplamSayfa < 1) throw textError('PDF sayfa sayısı geçersiz.', 'pdf-text');
      const son = Math.min(toplamSayfa, sinir);
      let kesildi = toplamSayfa > son;
      for (let no = 1; no <= son; no++) {
        // Sayfalar arasına "\n" konur; sınıra ulaşıldıysa kalan sayfalar okunmaz.
        if (karakter >= PDF_METIN_SINIR) { kesildi = true; break; }
        let metin = '';
        try {
          const page = await doc.getPage(no);
          try {
            const items = (await page.getTextContent()).items;
            if (!Array.isArray(items)) throw textError('PDF sayfası okunamadı.', 'pdf-text');
            for (const parca of pdfMetinParcalari(items)) {
              metin += parca;
              if (karakter + metin.length > PDF_METIN_SINIR) break;
            }
          } finally { page.cleanup(); }
        } catch { hataSayfa++; continue; }
        if (!metin.trim()) { bosSayfa++; continue; }
        if (karakter + metin.length > PDF_METIN_SINIR) { metin = metin.slice(0, PDF_METIN_SINIR - karakter); kesildi = true; }
        sayfalar.push({ no, metin });
        karakter += metin.length + 1;
      }
      sonuc = { sayfalar, toplamSayfa, bosSayfa, kesildi,
        ...(hataSayfa ? { hataSayfa } : {}), ...(!sayfalar.length && hataSayfa ? { code: 'pdf-text' } : {}) };
    } catch (error) {
      sonuc = { code: error?.code === 'document-runtime' ? 'document-runtime' : 'pdf-text' };
    } finally {
      try { await task?.destroy(); } catch { /* işçi iş bitince kapatılır */ }
    }
  }
  post({ type: 'PDF_TEXT_READY', runId: data.runId, sayfalar: [], toplamSayfa: 0, bosSayfa: 0, kesildi: false, ...sonuc });
}
function pdfMarkdownYukle() {
  if (!globalThis.UHD?.pdfMarkdown) {
    try { importScripts('pdf-markdown.js'); } catch { /* aşağıda kodlu hata verilir */ }
  }
  if (typeof globalThis.UHD?.pdfMarkdown?.donustur !== 'function')
    throw Object.assign(new Error('Markdown çevirici yüklenemedi'), { code: 'document-worker' });
  return globalThis.UHD.pdfMarkdown;
}
function fontStiliOku(page, styles, fontName, md) {
  let font = null;
  if (typeof fontName === 'string' && fontName) {
    try { if (page.commonObjs?.has?.(fontName)) font = page.commonObjs.get(fontName); } catch { /* yazı tipi nesnesi olmayabilir */ }
  }
  const style = fontName && styles ? styles[fontName] : null;
  return md.yaziTipi({ name: font?.name || style?.fontFamily || '', loadedName: font?.loadedName || fontName || '',
    bold: font?.bold === true, black: font?.black === true, italic: font?.italic === true });
}
async function sayfaOkuMd(page, pdfjs, md, butce) {
  const vp = page.getViewport({ scale: 1 });
  const ops = await page.getOperatorList();
  const gorsel = md.gorselOlc(ops?.fnArray || [], ops?.argsArray || [], pdfjs.OPS || {}, vp.width * vp.height);
  const tc = await page.getTextContent();
  if (!Array.isArray(tc?.items)) throw Object.assign(new Error('PDF metni okunamadı'), { code: 'md-okunamadi' });
  const ogeler = [], stiller = new Map();
  for (const it of tc.items) {
    const ad = typeof it?.fontName === 'string' ? it.fontName : '';
    let stil = stiller.get(ad);
    if (!stil) { stil = fontStiliOku(page, tc.styles, ad, md); stiller.set(ad, stil); }
    const oge = md.ogeKur(it, vp.transform, stil);
    if (!oge) continue;
    butce.karakter += oge.m.length;
    if (butce.karakter > md.SINIR.metin) throw Object.assign(new Error('PDF metin sınırını aşıyor'), { code: 'md-metin-siniri' });
    ogeler.push(oge);
  }
  return { boy: vp.height, gorsel: gorsel.adet, gorselOran: gorsel.oran, ogeler };
}
function pdfMdBaytDogrula(bytes) {
  const b = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : null;
  if (!b || b.byteLength < 5 || b.byteLength > METIN_BYTE_SINIR ||
    b[0] !== 0x25 || b[1] !== 0x50 || b[2] !== 0x44 || b[3] !== 0x46)
    throw Object.assign(new Error('PDF geçersiz'), { code: 'md-gecersiz' });
  return b;
}
async function pdfMdSayfalari(doc, pdfjs, md, signal) {
  if (!Number.isSafeInteger(doc.numPages) || doc.numPages < 1)
    throw Object.assign(new Error('PDF sayfa sayısı geçersiz'), { code: 'md-okunamadi' });
  if (doc.numPages > md.SINIR.sayfa)
    throw Object.assign(new Error('PDF sayfa sınırını aşıyor'), { code: 'md-sayfa-siniri' });
  const sayfalar = [], butce = { karakter: 0 };
  for (let no = 1; no <= doc.numPages; no++) {
    signal.throwIfAborted();
    const page = await doc.getPage(no);
    try { sayfalar.push(await sayfaOkuMd(page, pdfjs, md, butce)); }
    finally { page.cleanup(); }
  }
  return sayfalar;
}
function pdfMdHataKodu(error, aborted) {
  if (aborted) return 'cancelled';
  const code = typeof error?.code === 'string' ? error.code : '';
  if (code === 'document-runtime' || code === 'document-worker') return code;
  return /^md-[a-z0-9-]{1,36}$/.test(code) ? code : 'md-okunamadi';
}
async function pdfMarkdownDonustur(data) {
  const runId = data.runId;
  if (singlePdfJob || controller || textBusy) { post({ type: 'PDF_MARKDOWN_READY', runId, code: 'document-busy' }); return; }
  const job = { runId, controller: new AbortController() };
  singlePdfJob = job;
  const signal = job.controller.signal;
  let task = null;
  try {
    const b = pdfMdBaytDogrula(data.bytes);
    const pdfjs = pdfOkuyucuYukle(), md = pdfMarkdownYukle();
    task = pdfjs.getDocument({ data: b.slice(), ...PDF_OKUMA });
    const sayfalar = await pdfMdSayfalari(await task.promise, pdfjs, md, signal);
    signal.throwIfAborted();
    if (singlePdfJob !== job) return;
    const sonuc = md.donustur({ sayfalar });
    if (sonuc.kod) post({ type: 'PDF_MARKDOWN_READY', runId, code: sonuc.kod });
    else post({ type: 'PDF_MARKDOWN_READY', runId, markdown: sonuc.markdown, warnings: sonuc.uyarilar || [] });
  } catch (error) {
    if (singlePdfJob === job) post({ type: 'PDF_MARKDOWN_READY', runId, code: pdfMdHataKodu(error, signal.aborted) });
  } finally {
    try { await task?.destroy(); } catch { /* işçi iş bitince kapatılır */ }
    if (singlePdfJob === job) singlePdfJob = null;
  }
}
self.onmessage = ({ data }) => {
  if (!data || typeof data.runId !== 'string') return;
  if (data.type === 'SINGLE_PDF') { void singlePdf(data); return; }
  if (data.type === 'PDF_MARKDOWN') { void pdfMarkdownDonustur(data); return; }
  if (data.type === 'CANCEL_SINGLE_PDF') { if (singlePdfJob?.runId === data.runId) singlePdfJob.controller.abort(); return; }
  if (data.type === 'TEXT') { void metinler(data); return; }
  if (data.type === 'PDF_TEXT') { void pdfSayfalari(data); return; }
  if (data.type === 'INIT') {
    controller?.abort();
    session = { runId: data.runId, items: data.items || [], excluded: data.excluded || [], limits: data.limits || {} };
    return;
  }
  if (data.type === 'CANCEL') {
    if (sameRun(data.runId)) controller?.abort();
    return;
  }
  if (data.type === 'START') void start(data);
};
