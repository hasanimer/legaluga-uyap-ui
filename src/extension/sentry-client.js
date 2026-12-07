'use strict';
// İsteğe bağlı teknik hata raporunu Sentry'ye SDK'sız gönderir: yalnız UHDReporter.toSentryEvent çıktısı, Sentry
// envelope biçiminde tek bir çerezsiz HTTPS isteğiyle gider. Arka plan işçisinde yüklenir; rapor izni ve saatlik bütçe
// background.js'tedir. Olaya kullanıcı, istek, bağlam veya gezinme alanı eklenmez; Sentry'den IP çıkarmaması istenir.
(() => {
  if (globalThis.UHDSentry) return;
  const DSN = 'https://c12fb6ef286c98a566b72826ef09f4e6@o4511620723703808.ingest.de.sentry.io/4512175340126288';
  const SDK = 'legaluga.uyap-asistani';
  const SURE_MS = 5000;
  const dsn = new URL(DSN);
  const proje = dsn.pathname.slice(1);
  const surum = () => globalThis.chrome.runtime.getManifest().version;
  function adres() {
    const url = new URL(`/api/${proje}/envelope/`, dsn.origin);
    url.searchParams.set('sentry_version', '7');
    url.searchParams.set('sentry_key', dsn.username);
    url.searchParams.set('sentry_client', `${SDK}/${surum()}`);
    return url.href;
  }
  async function send(report) {
    let olay;
    try {
      const temel = globalThis.UHDReporter.toSentryEvent(report);
      if (!temel) return { ok: false, sent: false };
      const eventId = globalThis.crypto.randomUUID().replace(/-/g, '');
      olay = { ...temel, event_id: eventId, timestamp: Date.now() / 1000, release: 'legaluga-uyap-asistani@' + surum(),
        environment: 'production', platform: 'javascript', sdk: { name: SDK, version: surum(), settings: { infer_ip: 'never' } } };
    } catch { return { ok: false, sent: false }; }
    const govde = [JSON.stringify({ event_id: olay.event_id, sent_at: new Date().toISOString() }),
      JSON.stringify({ type: 'event' }), JSON.stringify(olay)].join('\n');
    try {
      const yanit = await globalThis.fetch(adres(), { method: 'POST', body: govde, credentials: 'omit', referrerPolicy: 'no-referrer',
        cache: 'no-store', signal: AbortSignal.timeout(SURE_MS) });
      return { ok: true, sent: yanit.status >= 200 && yanit.status < 300, eventId: olay.event_id };
    } catch { return { ok: true, sent: false, eventId: olay.event_id }; } // ağ hatası ya da zaman aşımı: rapor düşer
  }
  globalThis.UHDSentry = { send };
})();
