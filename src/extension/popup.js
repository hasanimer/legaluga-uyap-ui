'use strict';
// Avukat Portalı’nda simge doğrudan paneli açar. Vatandaş Portalı izni verildiyse o sekmede yalnız kendi paneli açılır.
// Diğer sekmelerde hızlı bakış ve Vatandaş Portalı için isteğe bağlı izin düğmesi bulunur.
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

/** @type {UHDArayuz} */
let ui;
function avukatKur() {
  ui = mountUI(document.getElementById('app'), {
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
  setTimeout(() => ui.focus(), 50);
}

// Arama metni müvekkil adı içerebileceği için saklanmaz; önceki sürümden kalan kaydı da sil.
try { localStorage.removeItem('uhd-q'); } catch {}

const VATANDAS = 'https://vatandas.uyap.gov.tr/';
const vatandasIzni = { origins: [VATANDAS + '*'] };
const bolum = document.getElementById('vatandas');
const bilgi = document.getElementById('vatandas-bilgi');
const dugme = /** @type {HTMLButtonElement} */ (document.getElementById('vatandas-izin'));

function izinGoster(acik, ileti = '') {
  dugme.dataset.acik = String(acik);
  dugme.setAttribute('aria-label', acik ? 'Vatandaş Portalı desteğini kapat' : 'Vatandaş Portalı desteğini etkinleştir');
  dugme.textContent = acik ? 'Kapat' : 'Etkinleştir';
  bilgi.textContent = ileti || (acik ? 'Destek açık. Dosya Sorgulama ekranına gidin.' : 'Dosya ve evrak tarama, seçili belgeleri toplu indirme.');
  dugme.disabled = false;
  bolum.hidden = false;
}

// Etkin Vatandaş sekmesinde Avukat dizini okunmadan doğrudan kendi paneline geçilir.
// Sekme bu sırada değişirse arka plan işlemi reddeder.
async function popupKur() {
  if (!chrome.permissions?.contains || !dugme) return avukatKur();
  const acik = await chrome.permissions.contains(vatandasIzni);
  const [sekme] = acik ? await chrome.tabs.query({ active: true, currentWindow: true }) : [];
  if (!sekme?.url?.startsWith(VATANDAS)) {
    izinGoster(acik);
    if (!ui) avukatKur();
    return;
  }
  document.getElementById('app').hidden = true;
  if (!sekme.url.startsWith(VATANDAS + 'main/jsp/vatandas/')) return izinGoster(true, 'Giriş yapıp Dosya Sorgulama ekranına gidin.');
  const yanit = await chrome.runtime.sendMessage({ type: 'uhd-vatandas-panel', tabId: sekme.id }).catch(() => null);
  if (yanit?.ok) window.close();
  else izinGoster(true, 'Panel açılamadı. Portalı yenileyip tekrar deneyin.');
}

async function izinDegistir() {
  const acik = dugme.dataset.acik === 'true';
  dugme.disabled = true;
  try {
    // İzin çağrısı doğrudan tıklamanın içinde kalır.
    if (acik) {
      if (await chrome.permissions.remove(vatandasIzni)) izinGoster(false, 'Vatandaş Portalı desteği kapatıldı.');
      else izinGoster(true, 'İzin kaldırılamadı. Chrome site ayarlarını kontrol edin.');
    } else if (await chrome.permissions.request(vatandasIzni)) await popupKur();
    else izinGoster(false, 'Site izni verilmedi. Destek kapalı.');
  } catch {
    izinGoster(await chrome.permissions.contains(vatandasIzni).catch(() => acik), 'Chrome site iznini kontrol edip tekrar deneyin.');
  }
}

if (chrome.permissions?.contains && dugme) {
  dugme.addEventListener('click', izinDegistir);
  document.getElementById('vatandas-git').addEventListener('click', () => {
    chrome.tabs.create({ url: VATANDAS }).then(() => window.close(), () => {
      bilgi.textContent = 'Portal açılamadı. Tarayıcıdan vatandas.uyap.gov.tr adresine gidin.';
    });
  });
}
popupKur().catch(() => {
  document.getElementById('app').hidden = true;
  izinGoster(false, 'Site izni okunamadı. Tekrar deneyin.');
});
