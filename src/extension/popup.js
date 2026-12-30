'use strict';
// Araç çubuğu popup'ı: UYAP dışındayken hızlı bakış (ara, dosyayı UYAP'ta aç; duruşma ve yeni evrak özeti). UYAP
// sekmesinde simge popup yerine sayfadaki paneli açar (background.js); popup orada yalnız panel yanıt vermezse görünür.
const { ORIGIN, openPath, mountUI, uyapTab, focusTab, unresponsive, requestUpdate, stopUpdateAll, onayIzle } = UHD;

// UYAP sekmesi yoksa: UYAP açılır; oturum açıksa istenen dosya ya da görünüm kendiliğinden açılır; giriş gerekiyorsa
// istek bırakılır, girişten sonra kullanıcı yeniden açar.
function noTab(pending) {
  const ne = pending ? (pending.record ? 'dosya' : 'panel') : null;
  ui.setNotice(ne
    ? `UYAP’ta açık sekme yok. “UYAP’ı aç”a basın; oturumunuz açıksa ${ne} kendiliğinden açılır, giriş gerekirse girişten sonra yeniden açın.`
    : 'UYAP’ta açık sekme yok. “UYAP’ı aç”a basıp giriş yapın; sonra tekrar deneyin.', 'err', {
    label: 'UYAP’ı aç',
    fn: async () => {
      if (pending) await chrome.storage.local.set({ uhdPending: { ...pending, at: Date.now() } });
      await chrome.tabs.create({ url: ORIGIN + (pending && pending.record ? openPath(pending.record) : '/') });
      window.close();
    }
  });
}

// Önce istek gönderilir, sekmeye en son geçilir (focusTab): popup sekme değişince kapanır.
async function ask(tab, msg) {
  try { return !!(await chrome.tabs.sendMessage(tab.id, msg, { frameId: 0 }))?.ok; } catch { return false; }
}

/** @param {UHDKayit} rec @param {{ newTab?: boolean }} [openOpts] */
async function openRecord(rec, openOpts) {
  const tab = await uyapTab();
  if (!tab) return noTab({ record: rec });
  if (openOpts?.newTab) {
    const res = await chrome.runtime.sendMessage({
      type: 'uhd-open-new-tab', key: rec.key, url: ORIGIN + openPath(rec),
      ...(Number.isInteger(tab.windowId) ? { windowId: tab.windowId } : {}),
      ...(Number.isInteger(tab.id) ? { openerTabId: tab.id } : {})
    }).catch(() => null);
    if (res?.ok) ui.setNotice('Dosya yeni sekmede açıldı. Sekmeye geçtiğinizde yüklenecek.', 'ok');
    else ui.setNotice(res?.neden === 'dolu'
      ? 'Bekleyen çok fazla yeni sekme var. Önce açtığınız sekmelere geçin ya da kapatın.'
      : 'Dosya yeni sekmede açılamadı. Tekrar deneyin.', 'err');
    return;
  }
  if (await ask(tab, { type: 'uhd-open', record: rec })) await focusTab(tab);
  else {
    // Sekme eklenti yüklenmeden önce açılmışsa içerik betiği yoktur: sayfa dosya sorgulama adresine gider, dosya orada açılır.
    await chrome.storage.local.set({ uhdPending: { record: rec, at: Date.now() } });
    await focusTab(tab, ORIGIN + openPath(rec));
  }
  window.close();
}

// Özet satırı (duruşmalar, yeni evrak): UYAP sekmesindeki panel o görünümde açılır.
async function openView(view) {
  const tab = await uyapTab();
  if (!tab) return noTab({ type: 'view', view });
  if (!(await ask(tab, { type: 'uhd-panel', action: 'view', view }))) return unresponsive(ui, tab);   // popup açık, ileti görünür
  await focusTab(tab);
  window.close();
}

const ui = mountUI(document.getElementById('app'), {
  mode: 'popup',
  onOpen: openRecord,
  onView: openView,
  onSettings: () => chrome.runtime.openOptionsPage().finally(() => window.close()),
  onSetupConnection: request => chrome.runtime.sendMessage({ type: 'uhd-setup-connection', ...request }),
  onSetupOpenUyap: () => chrome.runtime.sendMessage({ type: 'uhd-setup-open' }),
  onSetupScan: () => chrome.runtime.sendMessage({ type: 'uhd-setup-scan' }),
  onUpdate: (full, evrak) => requestUpdate(ui, full, () => noTab(), evrak),
  onStop: stopUpdateAll,
  onayBekler: onayIzle(() => ui.refreshStatus())
});

// Vatandaş Portalı sekmesinde simge, açık dosyanın evraklarını indiren paneli sayfaya ekler. Eklentinin bu sitede kalıcı izni yoktur:
// activeTab yalnız simgeye basılan sekmede, sayfa değişene dek geçerlidir.
const VATANDAS_ORIGIN = 'https://vatandas.uyap.gov.tr/';
async function vatandasPaneli() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith(VATANDAS_ORIGIN)) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['durusma-paketi-zip.js', 'evrak-zip.js', 'uyap-kapi.js', 'vatandas-indirme.js'] });
    window.close();
  } catch {
    ui.setNotice('Evrak indirme paneli bu sekmede açılamadı. Sayfayı yenileyip simgeye yeniden basın.', 'err');
  }
}
vatandasPaneli().catch(() => {});

// Arama metni müvekkil adı içerebileceği için saklanmaz; önceki sürümden kalan kaydı da sil.
try { localStorage.removeItem('uhd-q'); } catch {}
setTimeout(() => ui.focus(), 50);
