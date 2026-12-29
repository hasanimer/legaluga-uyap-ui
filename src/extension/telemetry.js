'use strict';
// Yakalanan eklenti hatası yalnız yerel konsola yazılır; uzak bir adrese gönderilmez (10.12.2026'dan beri).
// Konsola da yalnız süzülmüş alanlar (işlem, hata türü, izinli kod, HTTP durumu, eklenti dosyası:satır) gider; ham hata
// metni, UYAP yanıtı ve sayfa adresi yazılmaz.
(() => {
  if (globalThis.UHDReporter) return;
  const FILES = new Set(['background.js', 'common.js', 'content.js', 'popup.js', 'options.js', 'onboarding.js', 'tabs.js', 'ui.js', 'udf.js', 'udf-markdown.js', 'tiff.js', 'kunye-ayikla.js', 'atif-paneli.js',
    'ana-sayfa.js', 'atif-ocr.js', 'banka-api.js', 'banka-takip.js', 'belge-pdf.js', 'dilekce-sablonu.js', 'durusma-sayfasi.js', 'durusma-paketi-bridge.js', 'durusma-paketi-metin.js', 'durusma-paketi-zip.js',
    'evrak-indirme.js', 'evrak-indirme-motoru.js', 'evrak-zip.js', 'gunluk-hatirlatma.js', 'havuz-denetim.js', 'hesap-kimligi.js', 'icra-toplu-ozet.js', 'indirme-gecmisi.js', 'indirme-panel.js', 'indirme-agaci.js', 'malvarligi-sorgu.js', 'masaustu-senkron.js', 'mazeret-dilekcesi.js', 'panel-kilidi.js', 'ptt-report.js', 'storage.js',
    'tebligat-barkod.js', 'tebligat-ptt.js', 'tebligat-ui.js', 'uyap-document-native.js', 'uyap-dosya-penceresi.js', 'uyap-kapi.js', 'vault-crypto.js']);
  const TYPES = new Set(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'DOMException', 'Fatal', 'UdfHatasi', 'TiffHatasi']);
  const CODES = new Set(['PRTL_GNL_100026', 'PRTL_GNL_100063', 'giris-sayfasi', 'baska-oturum', 'safahat-art-arda',
    'havuz-zaman-asimi', 'havuz-baglanti', 'havuz-http', 'havuz-boyut', 'havuz-yonlendirme', 'kapi-kapandi', 'kapi-hata',
    'depo-gecici', 'depo-yanitsiz', 'depo-acilamadi', 'depo-boyut']);
  const OPERATIONS = Object.freeze({
    unhandled: 'Beklenmeyen uzantı hatası', scheduled: 'Zamanlı işlem hatası',
    update: 'Güncelleme hatası', 'file-open': 'Dosya açma hatası', 'evrak-open': 'Evrak açma hatası',
    safahat: 'Safahat görüntüleme hatası', ozet: 'Dosya özeti hatası', 'ozet-kalan-kaydi': 'Dosya özeti kalan kaydı hatası',
    udf: 'UDF görüntüleme hatası', tiff: 'TIFF görüntüleme hatası', html: 'HTML evrak görüntüleme hatası', storage: 'Yerel depolama hatası',
    atif: 'Atıf tarama hatası', havuz: 'Künye havuzu hatası', setup: 'Kurulum bağlantısı hatası', download: 'Parçalı indirme hatası',
    vergi: 'Vergi Takibi devri hatası'
  });
  // Beklenen hataların nedeni (err.kind) ve denetim akışı türleri yalnız ozet() satırında kullanılır; hepsi kaynaktaki sabitlerdir.
  const KINDS = new Set(['baglanti', 'belgeYok', 'bos', 'bulunamadi', 'gecici', 'guvenlik', 'kapi', 'kimlik', 'koruma', 'motorKapali', 'motorZaman', 'reddedildi', 'secenek', 'sunucu', 'uyari', 'zaman']);
  const AKIS = new Set(['AbortError', 'Stopped', 'Superseded', 'Blocked', 'TimeoutError', 'NetworkError', 'QuotaExceededError']);
  const SOURCES = new Set(['background', 'popup', 'content']);
  const source = typeof document === 'undefined' ? 'background' : location.protocol === 'chrome-extension:' ? 'popup' : 'content';
  const prefix = chrome.runtime.getURL('');
  const safeInteger = n => Number.isInteger(n) && n > 0 && n < 1000000;
  function cleanFrame(frame) {
    if (!frame || !FILES.has(frame.file) || !safeInteger(frame.line)) return null;
    const out = { file: frame.file, line: frame.line };
    if (safeInteger(frame.column)) out.column = frame.column;
    return out;
  }
  function framesOf(stack) {
    const out = [];
    for (const line of String(stack || '').slice(0, 12000).split('\n').slice(1, 30)) {
      const start = line.indexOf(prefix);
      if (start < 0) continue;
      const match = /^([^/?#:]+\.js):(\d+):(\d+)/.exec(line.slice(start + prefix.length));
      if (!match) continue;
      const frame = cleanFrame({ file: match[1], line: Number(match[2]), column: Number(match[3]) });
      if (frame) out.push(frame);
    }
    return out.slice(-10).reverse();
  }
  function normalize(value) {
    if (!value || !Object.hasOwn(OPERATIONS, value.operation) || !SOURCES.has(value.source)) return null;
    const out = { operation: value.operation, source: value.source, type: TYPES.has(value.type) ? value.type : 'Error' };
    if (CODES.has(value.code)) out.code = value.code;
    if (Number.isInteger(value.status) && value.status >= 400 && value.status <= 599) out.status = value.status;
    out.frames = (Array.isArray(value.frames) ? value.frames.slice(0, 10) : []).map(cleanFrame).filter(Boolean);
    return out;
  }
  // Konsol satırı: işlem adı, hata türü, varsa kod ve HTTP durumu, ardından en içteki çerçeve önde olmak üzere dosya:satır:sütun.
  function consoleLine(value) {
    const parts = [OPERATIONS[value.operation], value.type];
    if (value.code) parts.push(value.code);
    if (value.status) parts.push(String(value.status));
    const stack = (value.frames || []).slice().reverse().map(f => `    at ${f.file}:${f.line}${f.column ? ':' + f.column : ''}`);
    return [parts.join(' · '), ...stack].join('\n');
  }
  // Raporlayıcı dışındaki konsol satırları için hatanın süzülmüş özeti: tür, UYAP kaynaklı mı, neden, kod, HTTP durumu ve en içteki
  // eklenti satırı. Ham ileti (UYAP yanıtından metin taşıyabilir) ve tanınmayan değer yazılmaz.
  function ozet(error) {
    try {
      const { name, kind, code, status, uyap, stack } = Object(error);
      const parts = [TYPES.has(name) || AKIS.has(name) ? name : 'Error'];
      if (uyap === true) parts.push('UYAP');
      if (KINDS.has(kind)) parts.push(kind);
      if (CODES.has(code)) parts.push(code);
      if (Number.isInteger(status) && status >= 400 && status <= 599) parts.push(String(status));
      const f = framesOf(stack).at(-1);
      if (f) parts.push(`${f.file}:${f.line}${f.column ? ':' + f.column : ''}`);
      return parts.join(' · ');
    } catch { return 'Error'; }
  }
  function report(error, operation = 'unhandled') {
    try {
      if (!error || ['AbortError', 'Stopped', 'Superseded', 'Blocked'].includes(error.name) ||
          ['Stopped', 'Superseded', 'Blocked'].includes(error.constructor?.name) ||
          /extension context invalidated|context invalidated|Zamanl[ıi] i[şs]lem hatas[ıi]/i.test(String(error.message || '')) ||
          (error.name === 'Fatal' && (error.status === 401 || error.status === 403)) ||
          // UYAP'tan gelen beklenen hatalar (ağ, HTTP, bakım sayfası, UYAP hata yanıtı) eklenti hatası sayılmaz.
          error.uyap === true) return;
      const value = normalize({ operation, source, type: error.name, code: error.code, status: error.status, frames: framesOf(error.stack) });
      if (!value) return;
      console.error('Legaluga eklenti hatası:', consoleLine(value));
    } catch { /* raporlama hatası kullanıcı işlemini kesmez */ }
  }
  globalThis.UHDReporter = { report, normalize, consoleLine, ozet };
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('error', event => {
      if (framesOf(event.error?.stack).length) report(event.error);
    });
    globalThis.addEventListener('unhandledrejection', event => {
      if (framesOf(event.reason?.stack).length) report(event.reason);
    });
  }
})();
