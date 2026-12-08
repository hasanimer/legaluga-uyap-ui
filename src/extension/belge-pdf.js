'use strict';
/* global module */
// Tek evrak PDF'i yerel uzantı çerçevesinde hazırlanır. Özgün Blob değişmez; baytların kopyası aktarılır.
(() => {
  'use strict';
  if (globalThis.UHD?.belgePdf) return;
  const SINIR = Object.freeze({ kaynak: 64 * 1024 * 1024, udf: 40 * 1024 * 1024, sonuc: 128 * 1024 * 1024, hazir: 20000, sure: 125000, yokla: 400 });
  const FORMAT = new Set(['udf', 'tiff', 'tif', 'png', 'jpg', 'jpeg', 'html', 'htm', 'xml', 'txt', 'text']);
  const format = ext => typeof ext === 'string' ? ext.toLowerCase().replace(/^\./, '') : '';
  const destekli = ext => FORMAT.has(format(ext));
  // İletiler yalnız nedeni söyler; özgün evrakı indirme önerisini görüntüleyici görünen düğmeye göre ekler.
  const ILETI = {
    'document-busy': 'Başka bir belge işlemi sürüyor. Tamamlanınca PDF indirmeyi tekrar deneyin.',
    'document-stopped': 'PDF dönüşümü başka bir belge işlemi nedeniyle durdu.',
    'document-invalid': 'PDF dönüşümü için evrak geçersiz.',
    'document-worker': 'PDF dönüştürücü başlatılamadı.',
    'document-convert': 'Evrak PDF’e dönüştürülemedi.',
    'document-runtime': 'Tarayıcınız bu dönüşüm için gereken özelliği desteklemiyor.',
    'document-connect': 'PDF dönüştürücüye bağlanılamadı. Sayfayı yenileyip tekrar deneyin.',
    'document-context': 'Eklenti yeniden yüklendiği için PDF dönüştürücü açılamadı. Sayfayı yenileyip tekrar deneyin.',
    'source-limit': 'Evrak PDF dönüşümü için çok büyük (64 MB üstü).',
    'output-limit': 'PDF çıktısı geçersiz veya çok büyük.',
    'page-limit': 'PDF sayfa sınırı aşıldı.',
    'document-timeout': 'PDF dönüşümü süre sınırını aştı.',
    cancelled: 'PDF dönüşümü durduruldu.',
    'format-unsupported': 'Bu evrak türü PDF’e dönüştürülemiyor.',
    'udf-size': 'UDF 40 MB sınırını aşıyor.',
    'udf-zip': 'UDF paketi açılamadı; dosya bozuk ya da UDF değil.',
    'udf-xml': 'UDF’deki belge içeriği okunamadı.',
    'udf-timeout': 'UDF’nin okunması süre sınırını aştı. Tekrar deneyin.',
    'udf-incomplete': 'UDF içeriği eksiksiz çözülemedi.',
    'udf-unsupported': 'Bu UDF’nin düzeni henüz PDF’e aktarılamıyor.',
    'udf-profile': 'UDF düzeni bu PDF dönüştürücüsünde desteklenmiyor.',
    'udf-glyph': 'UDF’de PDF yazı tipinde bulunmayan bir karakter var.',
    'udf-control': 'UDF metninde desteklenmeyen bir denetim karakteri var.',
    'udf-line': 'UDF’de satıra sığmayan uzun bir sözcük var.',
    'udf-overflow': 'UDF satırı metin alanından taşıyor.',
    'udf-font': 'UDF için gereken yazı tipi yüklenemedi.',
    'udf-font-symbol': 'UDF’de simge yazı tipi (ör. Symbol, Wingdings) var; simgeler PDF’e doğru aktarılamıyor.',
    'udf-indent': 'UDF girintisi metin alanını kapatıyor.',
    'udf-line-height': 'UDF satırı sayfaya sığmıyor.',
    'udf-page-limit': 'UDF 300 sayfa sınırını aşıyor.',
    'udf-budget': 'UDF metin ya da öğe sınırını aşıyor.',
    'udf-model': 'UDF modeli geçersiz.',
    'udf-page': 'UDF sayfa ölçüleri geçersiz.',
    'udf-text-loss': 'UDF metni PDF’e eksiksiz aktarılamadı.',
    'udf-image': 'UDF’deki bir resim PDF’e aktarılamadı.',
    'image-load': 'Resim açılamadı ya da bozuk.',
    'image-limit': 'Resim çözünürlüğü ya da bellek sınırı aşıldı.',
    'tiff-incomplete': 'TIFF’in tüm sayfaları eksiksiz dönüştürülemedi.',
    'tiff-memory': 'TIFF çalışma belleği sınırını aşıyor.',
    'tiff-limit': 'TIFF sayfa ya da boyut sınırını aşıyor.',
    'text-limit': 'Evrak metni eksiksiz okunamadı.',
    'text-convert': 'Evrak metni PDF’e çevrilemedi.',
    'metin-bos': 'Evrakta aktarılacak metin yok.'
  };
  // Çerçeveden gelen neden kodları yalnız bu sözlükteki Türkçe adlara çevrilir; bilinmeyen kod atılır.
  const NEDEN = {
    table: 'tablo', image: 'resim', header: 'üst bilgi', footer: 'alt bilgi', watermark: 'filigran',
    template: 'şablon alanı', tab: 'sekme', 'tab-stop': 'sekme durağı', element: 'tanınmayan öğe',
    attribute: 'tanınmayan biçim özelliği', background: 'yazı zemini', color: 'yazı rengi',
    'font-style': 'yazı boyutu ya da biçimi', style: 'yazı stili', paragraph: 'paragraf düzeni', page: 'sayfa ölçüsü',
    format: 'biçim sürümü', list: 'liste numaralandırması', truncated: 'okuma sınırı', offset: 'metin konumları', 'unknown-element': 'tanınmayan öğe',
    'image-unreadable': 'okunamayan resim', 'package-entry': 'ek paket girdisi', 'uncovered-text': 'gösterilmeyen metin',
    limit: 'denetim sınırı'
  };
  const liste = adlar => adlar.length > 1 ? `${adlar.slice(0, -1).join(', ')} ve ${adlar.at(-1)}` : adlar[0];
  // Tek cümle: düzen nedenleri "Bu UDF’deki tablo ve sekme ...", içerik kaybı ise genel iletiye ayraç içinde eklenir.
  function hata(code, reasons) {
    const nedenler = [...new Set((Array.isArray(reasons) ? reasons : [])
      .filter(x => typeof x === 'string' && /^[a-z][a-z-]{0,31}$/.test(x) && Object.hasOwn(NEDEN, x)))].slice(0, 5);
    const adlar = [...new Set(nedenler.map(x => NEDEN[x]))];
    let ileti = Object.hasOwn(ILETI, code) ? ILETI[code] : 'PDF oluşturulamadı.';
    if (adlar.length && code === 'udf-unsupported') ileti = `Bu UDF’deki ${liste(adlar)} henüz PDF’e aktarılamıyor.`;
    else if (adlar.length && code === 'udf-incomplete') ileti = `UDF içeriği eksiksiz çözülemedi (${liste(adlar)}).`;
    return Object.assign(new Error(ileti), { code }, nedenler.length ? { reasons: nedenler } : {});
  }
  let active = null;
  // Eklenti yeniden yüklenince ya da güncellenince bu sayfadaki bağlam kopar (chrome.runtime.id kalmaz).
  const uzantiBagli = () => { try { return !!globalThis.chrome?.runtime?.id; } catch { return false; } };

  // Markdown kopyası (PDF): yalnız her sayfası metin katmanlı, tek sütunlu belge çevrilir; ileti üretilmeme nedenini söyler.
  const MD_ILETI = {
    'md-taranmis': 'Bu PDF taranmış (metin katmanı yok); Markdown’a çevrilemez.',
    'md-kismen-taranmis': 'Bu PDF’in bazı sayfaları taranmış (metin katmanı yok); Markdown’a çevrilemez.',
    'md-cok-sutun': 'Bu PDF çok sütunlu ya da yan yana metin blokları içeriyor; Markdown’a güvenilir biçimde çevrilemez.',
    'md-tablo': 'Bu PDF tablo yoğun; Markdown’a güvenilir biçimde çevrilemez.',
    'md-rtl': 'Bu PDF sağdan sola yazılmış metin içeriyor; Markdown’a çevrilemez.',
    'md-dondurulmus': 'Bu PDF’te döndürülmüş metin var; Markdown’a güvenilir biçimde çevrilemez.',
    'md-bos': 'Bu PDF’te Markdown’a aktarılacak metin yok.',
    'md-metin-kaybi': 'PDF metni Markdown’a eksiksiz aktarılamadı; eksik kopya üretilmedi.',
    'md-sayfa-siniri': 'PDF 300 sayfa sınırını aşıyor; Markdown’a çevrilemez.',
    'md-metin-siniri': 'PDF metni 2 MB sınırını aşıyor; Markdown’a çevrilemez.',
    'md-okunamadi': 'PDF açılamadı ya da metni okunamadı (şifreli ya da bozuk olabilir).',
    'md-gecersiz': 'Markdown dönüşümü için PDF geçersiz.',
    'document-busy': 'Başka bir belge işlemi sürüyor. Tamamlanınca Markdown indirmeyi tekrar deneyin.',
    'document-stopped': 'Markdown dönüşümü başka bir belge işlemi nedeniyle durdu.',
    'document-invalid': 'Markdown dönüşümü için evrak geçersiz.',
    'document-worker': 'Markdown dönüştürücü başlatılamadı.',
    'document-runtime': 'Tarayıcınız bu dönüşüm için gereken özelliği desteklemiyor.',
    'document-connect': 'Markdown dönüştürücüye bağlanılamadı. Sayfayı yenileyip tekrar deneyin.',
    'document-context': 'Eklenti yeniden yüklendiği için Markdown dönüştürücü açılamadı. Sayfayı yenileyip tekrar deneyin.',
    'source-limit': 'PDF Markdown dönüşümü için çok büyük (64 MB üstü).',
    'document-timeout': 'Markdown dönüşümü süre sınırını aştı.'
  };
  const mdHata = code => Object.assign(new Error(Object.hasOwn(MD_ILETI, code) ? MD_ILETI[code] : 'Markdown oluşturulamadı.'), { code });
  // Çeviricinin uyarı kodları sabit Türkçe cümlelere çevrilir; sayfa listesi ve adet yalnız sayı olarak girer.
  const sayfaListesi = sayfalar => {
    const sayilar = (Array.isArray(sayfalar) ? sayfalar : []).filter(n => Number.isSafeInteger(n) && n > 0 && n <= 300);
    return sayilar.slice(0, 8).join(', ') + (sayilar.length > 8 ? ' …' : '');
  };
  const sayfaEki = sayfalar => { const s = sayfaListesi(sayfalar); return s ? ` (s. ${s})` : ''; };
  const MD_UYARI = {
    'ust-alt': u => `Sayfalarda yinelenen üst/alt bilgi çıkarıldı (${u.adet} satır).`,
    dondurulmus: u => `Döndürülmüş ${u.adet} metin parçası (filigran olabilir) aktarılmadı.`,
    'yan-yana': u => `Yan yana metin blokları düz metne çevrildi; okuma sırasını denetleyin${sayfaEki(u.sayfalar)}.`,
    tablo: u => `Tablo benzeri satırlar düz metne çevrildi${sayfaEki(u.sayfalar)}.`
  };
  const mdUyarilari = uyarilar => (Array.isArray(uyarilar) ? uyarilar : []).slice(0, 8)
    .filter(u => u && typeof u.kod === 'string' && Object.hasOwn(MD_UYARI, u.kod))
    .map(u => MD_UYARI[u.kod]({ adet: Number.isSafeInteger(u.adet) && u.adet > 0 ? u.adet : 0, sayfalar: u.sayfalar }));
  const MD_METIN_SINIR = 16 * 1024 * 1024;
  // İş türü: çerçeveye giden istek, beklenen sonuç iletisi ve sonucun doğrulanması. Köprü oturumu ikisinde aynıdır.
  const PDF_ISI = { on: 'pdf', cerceve: 'PDF dönüştürücü', hata, sonucTuru: 'DOCUMENT_PDF_RESULT',
    istek: (jobId, bytes, { ext, title, blob }) => ({ type: 'CONVERT_DOCUMENT', jobId, item: { bytes, format: format(ext),
      title: typeof title === 'string' ? title.slice(0, 200) : 'Evrak', mime: typeof blob.type === 'string' ? blob.type.slice(0, 200) : '' } }),
    sonuc(message) {
      const output = message.bytes;
      const prefix = output instanceof ArrayBuffer && output.byteLength >= 5 ? new Uint8Array(output, 0, 5) : null;
      if (!prefix || output.byteLength > SINIR.sonuc || ![37, 80, 68, 70, 45].every((n, i) => prefix[i] === n)) throw hata('output-limit');
      return { bytes: output, warnings: (Array.isArray(message.warnings) ? message.warnings : []).filter(x => typeof x === 'string').slice(0, 20).map(x => x.slice(0, 500)) };
    } };
  const MD_ISI = { on: 'md', cerceve: 'Markdown dönüştürücü', hata: mdHata, sonucTuru: 'DOCUMENT_MD_RESULT',
    istek: (jobId, bytes) => ({ type: 'CONVERT_PDF_MARKDOWN', jobId, bytes }),
    sonuc(message) {
      const metin = message.markdown;
      if (typeof metin !== 'string' || !metin.trim() || metin.length > MD_METIN_SINIR) throw mdHata('md-bos');
      return { markdown: metin, warnings: mdUyarilari(message.warnings) };
    } };

  // Köprü oturumu: görünmez çerçeve eklenir, motor hazır olunca (LIST_REQUEST) baytların kopyası bir kez aktarılır, işin
  // sonuç iletisi beklenir. Her sonda köprü kapanır ve çerçeve kaldırılır. Aynı anda tek iş çalışır (active).
  function calistir(is, secenek) {
    const { blob, signal, container } = secenek;
    const job = { id: `${is.on}-${globalThis.crypto.randomUUID()}` };
    active = job;
    return new Promise((resolve, reject) => {
      let frame = null, session = null, done = false, sent = false, readyTimer = null, pollTimer = null;
      const finish = (error, result) => {
        if (done) return;
        done = true;
        clearTimeout(timer); clearTimeout(readyTimer); clearTimeout(pollTimer);
        signal?.removeEventListener('abort', abort);
        if (error && sent && !session?.closed) { try { session?.send({ type: 'CANCEL_DOCUMENT', jobId: job.id }); } catch {} }
        try { session?.close(); } catch {}
        try { frame?.remove(); } catch {}
        if (active === job) active = null;
        if (error) reject(error); else resolve(result);
      };
      const abort = () => finish(new DOMException('Durduruldu.', 'AbortError'));
      const timer = setTimeout(() => finish(is.hata('document-timeout')), SINIR.sure);
      signal?.addEventListener('abort', abort, { once: true });
      const poll = () => {
        if (done) return;
        if (signal?.aborted || container.isConnected === false) { abort(); return; }
        if (session?.closed) { finish(is.hata('document-stopped')); return; }
        pollTimer = setTimeout(poll, SINIR.yokla);
      };
      const al = (message, bytes) => {
        if (done || !message || message.sessionId !== session?.sessionId) return;
        if (message.type === 'LIST_REQUEST' && !sent) {
          if (signal?.aborted) { abort(); return; }
          clearTimeout(readyTimer);
          try {
            session.send(is.istek(job.id, bytes, secenek), [bytes]);
            sent = true;
          } catch { finish(is.hata('document-worker')); }
        } else if (message.type === is.sonucTuru && sent && message.jobId === job.id) {
          if (message.code) { finish(is.hata(/^[a-z][a-z0-9-]{0,40}$/.test(message.code) ? message.code : 'document-convert', message.reasons)); return; }
          try { finish(null, is.sonuc(message)); } catch (error) { finish(error); }
        }
      };
      (async () => {
        const bytes = await blob.arrayBuffer();
        if (done) return;
        if (signal?.aborted || container.isConnected === false) { abort(); return; }
        if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== blob.size || bytes.byteLength > SINIR.kaynak) { finish(is.hata('document-invalid')); return; }
        frame = globalThis.document.createElement('iframe');
        frame.className = 'paket-motor'; frame.title = is.cerceve; frame.hidden = true; frame.tabIndex = -1;
        frame.setAttribute('aria-hidden', 'true');
        container.append(frame);
        session = globalThis.UHD.durusmaPaketiBridge.create(frame, message => al(message, bytes), { exclusive: true });
        // El sıkışma süresi dönüşüm süresi değildir: çerçeve hiç bağlanmadıysa yenileme önerilir.
        readyTimer = setTimeout(() => finish(is.hata(uzantiBagli() ? 'document-connect' : 'document-context')), SINIR.hazir);
        poll();
      })().catch(error => {
        if (!done) finish(is.hata(error?.code === 'document-busy' ? error.code : uzantiBagli() ? 'document-worker' : 'document-context'));
      });
    });
  }
  // Köprü açılmadan verilen ret: iptal, süren iş, desteklenmeyen biçim, geçersiz kaynak.
  /** @param {any} is @param {{ blob?: any, signal?: any, container?: any }} secenek */
  function onDenetim(is, { blob, signal, container }, bicim = () => null) {
    if (signal?.aborted) return new DOMException('Durduruldu.', 'AbortError');
    if (active) return is.hata('document-busy');
    const ret = bicim();
    if (ret) return ret;
    if (!blob || typeof blob.arrayBuffer !== 'function' || !Number.isSafeInteger(blob.size) || blob.size < 1 || typeof container?.append !== 'function')
      return is.hata('document-invalid');
    return null;
  }
  // Çok büyük kaynak, kopmuş eklenti bağlamı ve eksik köprü.
  /** @param {any} is @param {{ blob?: any }} secenek */
  function sonDenetim(is, { blob }) {
    if (blob.size > SINIR.kaynak) return is.hata('source-limit');
    if (!uzantiBagli()) return is.hata('document-context');
    if (typeof globalThis.UHD?.durusmaPaketiBridge?.create !== 'function') return is.hata('document-worker');
    return null;
  }
  // model/diagnostics önizleme kapsamında sınırlı olabilir; UDF her zaman çerçevede paket:true ile yeniden okunur.
  /** @param {{ blob?: any, ext?: string, container?: any, signal?: any, title?: string, onProgress?: any }} [secenek] */
  function donustur(secenek = {}) {
    const { blob, ext } = secenek;
    // Çerçevedeki UDF okuyucusu 40 MB üstünü zaten reddeder; köprü açılmadan somut nedenle döner.
    const ret = onDenetim(PDF_ISI, secenek, () => destekli(ext) ? null : hata('format-unsupported')) ||
      (format(ext) === 'udf' && blob.size > SINIR.udf ? hata('udf-size') : null) || sonDenetim(PDF_ISI, secenek);
    return ret ? Promise.reject(ret) : calistir(PDF_ISI, { title: 'Evrak', ...secenek });
  }
  // PDF evrakının Markdown kopyası: baytların kopyası çerçevedeki işçiye gider, PDF.js ile okunur ve bu cihazda çevrilir.
  // Sonuç { markdown, warnings }; üretilmediyse hata `code` (md-…) ve nedeni söyleyen ileti taşır.
  /** @param {{ blob?: any, container?: any, signal?: any, onProgress?: any }} [secenek] */
  function markdown(secenek = {}) {
    const ret = onDenetim(MD_ISI, secenek) || sonDenetim(MD_ISI, secenek);
    return ret ? Promise.reject(ret) : calistir(MD_ISI, secenek);
  }
  // Süren dönüşüm (panelin ya da UYAP görüntüleyicisinin): köprüyü özel olmadan açan işler bu sürerken başlamaz, yoksa oturumu
  // kapatıp dönüşümü düşürürler.
  const mesgul = () => !!active;
  const api = Object.freeze({ SINIR, destekli, donustur, markdown, mesgul });
  globalThis.UHD = { ...(globalThis.UHD || {}), belgePdf: api };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
