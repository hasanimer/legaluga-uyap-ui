'use strict';
// Vatandaş sekmesinde geçici ZIP erişimi ve isteğe bağlı tarama paneli ayrı açılır.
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

const panel = /** @type {HTMLButtonElement} */ (document.getElementById('vatandas-panel'));
const zipDugme = /** @type {HTMLButtonElement} */ (document.getElementById('vatandas-zip'));
const gitDugme = document.getElementById('vatandas-git');
const portal = sekme => Number.isInteger(sekme?.id) && sekme.id >= 0 && sekme.active === true &&
  sekme.url?.startsWith(VATANDAS + 'main/jsp/vatandas/');
const etkinSekme = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

// İki panel aynı anda açılmaz. Kullanıcı bir düğmeye basana kadar hiçbir betik eklenmez.
async function vatandasAc(id, zip) {
  panel.disabled = zipDugme.disabled = dugme.disabled = true;
  try {
    const sekme = await etkinSekme();
    if (!portal(sekme) || sekme.id !== id) {
      bilgi.textContent = 'Sekme değişti. Vatandaş Portalı’nda simgeye yeniden basın.';
      return;
    }
    if (zip) {
      const [sonuc] = await chrome.scripting.executeScript({ target: { tabId: id, frameIds: [0] }, files: ['durusma-paketi-zip.js', 'evrak-zip.js', 'uyap-kapi.js', 'vatandas-indirme.js'] });
      if (sonuc?.result === 'mesgul') {
        bilgi.textContent = 'Önce devam eden tarama veya indirme işlemini bitirin.';
        return;
      }
      if (sonuc?.result !== 'acik') throw new Error('ZIP paneli açılamadı.');
    } else {
      const yanit = await chrome.runtime.sendMessage({ type: 'uhd-vatandas-panel', tabId: id });
      if (!yanit?.ok) {
        bilgi.textContent = yanit?.mesgul ? 'Önce ZIP indirmesini bitirin.' : 'Panel açılamadı. Portalı yenileyip tekrar deneyin.';
        return;
      }
    }
    window.close();
  } catch {
    bilgi.textContent = 'Panel açılamadı. Portalı yenileyip tekrar deneyin.';
  } finally {
    panel.disabled = zipDugme.disabled = dugme.disabled = false;
  }
}

// activeTab ile görülen sekmede Avukat dizinini açma. Site izni yalnız tarama paneli içindir.
async function popupKur(hemen = false) {
  if (!chrome.permissions?.contains || !dugme) return avukatKur();
  const acik = await chrome.permissions.contains(vatandasIzni);
  const sekme = await etkinSekme();
  const vatandas = sekme?.url?.startsWith(VATANDAS);
  gitDugme.hidden = !!vatandas;
  panel.hidden = !acik || !portal(sekme);
  zipDugme.hidden = !portal(sekme);
  document.getElementById('app').hidden = !!vatandas;
  if (!vatandas) {
    izinGoster(acik);
    if (!ui) avukatKur();
    return;
  }
  if (!portal(sekme)) return izinGoster(acik, 'Giriş yapıp Dosya Sorgulama ekranına gidin.');
  panel.onclick = () => vatandasAc(sekme.id, false);
  zipDugme.onclick = () => vatandasAc(sekme.id, true);
  izinGoster(acik, acik
    ? 'Dosya aramak ve evrakları ayrı indirmek için paneli açın. ZIP için açık dosyanın Evrak sekmesine geçin.'
    : 'Açık dosyadan ZIP indirmek için bu sekme yeterli. Dosya tarama paneli için site erişimini etkinleştirin.');
  if (hemen && acik) await vatandasAc(sekme.id, false);
}

async function izinDegistir() {
  const acik = dugme.dataset.acik === 'true';
  dugme.disabled = true;
  try {
    // İzin çağrısı doğrudan tıklamanın içinde kalır.
    if (acik) {
      if (await chrome.permissions.remove(vatandasIzni)) {
        panel.hidden = true;
        izinGoster(false, 'Vatandaş Portalı desteği kapatıldı.');
      }
      else izinGoster(true, 'İzin kaldırılamadı. Chrome site ayarlarını kontrol edin.');
    } else if (await chrome.permissions.request(vatandasIzni)) await popupKur(true);
    else izinGoster(false, 'Site izni verilmedi. Destek kapalı.');
  } catch {
    izinGoster(await chrome.permissions.contains(vatandasIzni).catch(() => acik), 'Chrome site iznini kontrol edip tekrar deneyin.');
  }
}

if (chrome.permissions?.contains && dugme) {
  dugme.addEventListener('click', izinDegistir);
  gitDugme.addEventListener('click', () => {
    chrome.tabs.create({ url: VATANDAS }).then(() => window.close(), () => {
      bilgi.textContent = 'Portal açılamadı. Tarayıcıdan vatandas.uyap.gov.tr adresine gidin.';
    });
  });
}
popupKur().catch(() => {
  document.getElementById('app').hidden = true;
  izinGoster(false, 'Site izni okunamadı. Tekrar deneyin.');
});
