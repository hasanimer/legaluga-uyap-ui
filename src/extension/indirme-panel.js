'use strict';
/* global module */
(() => {
  'use strict';
  if (globalThis.UHDBulkPanel) return;
  const CSS = `
.bdp{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;max-width:100%;color:var(--text,var(--shell-text,#102f42));font:inherit;container-type:inline-size}
.bdp [hidden]{display:none!important}
.bdp-heading{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.bdp-heading h3{margin:0;font:540 19px/1.3 var(--serif,Georgia,serif);letter-spacing:-.01em}
.bdp-count,.bdp-help,.bdp-meta,.bdp-current,.bdp-empty{color:var(--muted,var(--shell-muted,#546974));font-size:13px;line-height:1.55;font-variant-numeric:tabular-nums}
.bdp-help,.bdp-empty,.bdp-current,.bdp-error{margin:0;overflow-wrap:anywhere}
.bdp-list{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px}
.bdp-card{flex:none;min-width:0;border:1px solid var(--line,var(--shell-line,#d6dfdc));border-radius:14px;background:var(--card,var(--shell-bg,#fff));padding:14px 16px}
.bdp-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
.bdp-file{flex:1;min-width:150px;overflow-wrap:anywhere}
.bdp-file h4{margin:0;font:560 17px/1.35 var(--serif,Georgia,serif);font-variant-numeric:lining-nums tabular-nums}
.bdp-court{font-size:13px;color:var(--muted,var(--shell-muted,#546974));overflow-wrap:anywhere}
.bdp-state{font-size:12px;font-weight:650;line-height:1.35;padding:3px 8px;border-radius:6px;background:var(--grey-bg,var(--shell-soft,#f3f5f0));overflow-wrap:anywhere}
.bdp-card[data-status=running] .bdp-state{background:var(--soft,var(--shell-secili,#e9f5f0));color:var(--accent-text,var(--shell-accent,#08746d))}
.bdp-card[data-status=complete] .bdp-state{background:var(--green-bg,var(--shell-success-bg,#ecfdf3));color:var(--green,var(--shell-success,#12805c))}
.bdp-card[data-yarim=true] .bdp-state{background:var(--warn-bg,var(--shell-warn-bg,#fff4e5));color:var(--warn-text,var(--shell-warn-text,#7a4b00))}
.bdp-remote{margin-top:6px;font-size:13px;color:var(--muted,var(--shell-muted,#546974))}
.bdp-card[data-status=error] .bdp-state{background:var(--err-bg,var(--shell-error-bg,#fdecea));color:var(--red,var(--shell-error,#a93a26))}
.bdp-card[data-koruma=true] .bdp-state,.bdp-card[data-koruma=true] .bdp-error{background:var(--warn-bg,var(--shell-warn-bg,#fff4e5));color:var(--warn-text,var(--shell-warn-text,#7a4b00))}
.bdp-saved{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:12px 0 6px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.bdp progress{appearance:none;display:block;width:100%;height:6px;margin:0 0 10px;border:0;border-radius:3px;background:var(--line,var(--shell-line,#d6dfdc));overflow:hidden}
.bdp progress::-webkit-progress-bar{background:transparent}
.bdp progress::-webkit-progress-value{border-radius:3px;background:var(--focus,var(--shell-focus,#0b7972))}
@media(forced-colors:active){.bdp progress{border:1px solid CanvasText}.bdp progress::-webkit-progress-value{background:Highlight;forced-color-adjust:none}}
.bdp-meta{display:flex;gap:4px 12px;flex-wrap:wrap}
.bdp-current{margin-top:6px}
.bdp-error{margin-top:10px;padding:10px 12px;border-radius:10px;font-size:13px;line-height:1.5;background:var(--err-bg,var(--shell-error-bg,#fdecea));color:var(--red,var(--shell-error,#a93a26))}
.bdp-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.bdp button{font:inherit;font-size:13px;font-weight:600;line-height:1.4;min-height:38px;padding:7px 13px;border:1px solid var(--line2,var(--shell-line2,#b3c7c4));border-radius:10px;background:var(--card,var(--shell-bg,#fff));color:inherit;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
.bdp button:hover:not(:disabled){border-color:var(--focus,var(--shell-focus,#0b7972))}
.bdp button:disabled{opacity:.55;cursor:default}
.bdp :focus-visible{outline:2px solid var(--focus,var(--shell-focus,#0b7972));outline-offset:2px}
.bdp-live{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
@media(max-width:420px){.bdp-card{padding:12px}.bdp-actions{gap:6px}.bdp-actions button{flex:1 1 auto}.bdp-file{min-width:120px}}
@container (max-width:420px){.bdp-card{padding:12px}.bdp-actions{gap:6px}.bdp-actions button{flex:1 1 auto}.bdp-file{min-width:120px}}
`;
  let sequence = 0;
  const labels = { queued: 'Sırada', running: 'İndiriliyor', paused: 'Duraklatıldı', complete: 'Tamamlandı', error: 'İndirme durdu' };
  const phases = { waiting: 'Sırada', fetching: 'Evraklar alınıyor', packing: 'ZIP hazırlanıyor', saving: 'ZIP diske kaydediliyor', idle: '' };
  const literal = (value, max = 220) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const number = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  // tr-TR gruplaması 1000'den başlar; küçük sayılarda yerel biçimlendiricinin pahalı ilk kurulumuna gerek yok.
  const fmt = value => { const v = number(value); return v < 1000 ? String(v) : v.toLocaleString('tr-TR'); };
  const elapsed = value => {
    const seconds = Math.floor(number(value) / 1000), minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
    return hours ? `${hours} sa ${minutes % 60} dk` : minutes ? `${minutes} dk ${seconds % 60} sn` : `${seconds} sn`;
  };
  // Kalan süre kaba bir tahmindir: 5 dakikaya yuvarlanır, kesin süre gibi gösterilmez.
  const remaining = value => {
    const minutes = Math.ceil(number(value) / 300000) * 5;
    return minutes <= 5 ? '5 dakikadan az' : `yaklaşık ${minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ''}`}`;
  };
  const clock = value => new Date(value).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const STUCK = { bos: 'UYAP bu evrakı boş döndürüyor', buyuk: 'Bu evrak 128 MiB sınırını aşıyor', reddedildi: 'UYAP bu evrakı vermiyor',
    sunucu: 'UYAP bu evrakta uzun süredir sunucu hatası veriyor', zaman: 'UYAP bu evrakı uzun süredir zamanında vermiyor' };
  const bytes = value => value >= 1024 * 1024 ? `${(value / (1024 * 1024)).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MiB`
    : value >= 1024 ? `${(value / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} KiB` : `${fmt(value)} B`;
  const zipLabels = { running: 'İndiriliyor', paused: 'Durduruldu', complete: 'ZIP indirildi', error: 'İndirme durdu' };
  const isZip = state => state?.kind === 'zip';
  // Sayının okunuşuna göre iyelik eki, kesme işaretiyle (evrak teyidi metniyle aynı TDK kuralı; panel common.js'siz sayfalarda da çizilir): 205’i, 210’u.
  const iyelik = n => {
    const v = number(n), birler = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'], onlar = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
    return `${fmt(v)}’${v === 0 ? 'ı' : v % 10 ? birler[v % 10] : v % 100 ? onlar[Math.floor(v / 10) % 10] : v % 1000 ? 'ü' : v % 1e6 ? 'i' : v % 1e9 ? 'u' : 'ı'}`;
  };
  // Liste indirme sürerken yenilendiği için hepsinin indiği doğrulanamayan, kayda girmeyen belgeler (tek ZIP iletisi ve parçalı sayım).
  // Biten planın sayımı ekranda durur: cümle, belgeler sonraki bir ZIP'te indikten sonra da doğru kalmalıdır.
  const karisikMetni = n => number(n) ? `Evrak listesi indirme sırasında yenilendi; birbirinden ayırt edilemeyen ${fmt(n)} belgenin hepsinin indiği doğrulanamadı. Bu belgeler bu indirmede inmiş sayılmadı; hepsi aynı ZIP’te inene dek “İnmemişler” seçiminde kalır.` : '';
  // Parçalı indirmenin sayımı. saved planın ilerlemesidir ve "İNDİRİLEMEDİ" notuyla geçilen hedefleri de sayar: inen belge
  // saved - skipped'tır. Notla geçilenler (kaçı ek) ve aynı bilgileri taşıdığı için plana ayrı alınamayanlar (dusen) ayrı söylenir;
  // sıfır olan kısım yazılmaz. inen false: inen sayı yazılmaz (ilerleme satırı onu zaten gösteriyor).
  function sayimMetni(state, { inen: inenYaz = true } = {}) {
    const saved = number(state?.saved), skipped = Math.min(number(state?.skipped), saved), ek = Math.min(number(state?.skippedEk), skipped);
    const inen = saved - skipped, dusen = number(state?.dusen), cumleler = [];
    if (inenYaz && inen) cumleler.push(`${fmt(inen)} evrak indi.`);
    if (skipped) cumleler.push(`${fmt(skipped)} evrak indirilemedi${ek ? ` (${iyelik(ek)} ek)` : ''}; ZIP içinde yerine “İNDİRİLEMEDİ” notu var.`);
    if (dusen) cumleler.push(`${fmt(dusen)} evrak aynı bilgileri taşıdığı için ayrı ayrı alınamadı.`);
    if (number(state?.karisik)) cumleler.push(karisikMetni(state.karisik));
    return cumleler.join(' ');
  }
  // Dosya ekranının Toplu indir kartı ve iletisi. Motor özeti yoksa saklanan plandan sayılır: notlar parça kayıtlarından, düşen
  // sayı planın dusen alanından (alanı olmayan eski planda 0). Tamamlanınca inen sayı da yazılır; sürerken ilerleme sayısı zaten
  // gösterildiğinden yalnız inemeyen evrak varsa.
  function kartSayimi(state, job) {
    const topla = alan => state ? [] : (Array.isArray(job?.parts) ? job.parts : []).flatMap(part => Array.isArray(part?.[alan]) ? part[alan] : []), notlar = topla('skipped');
    const sayim = state || { saved: job?.cursor, skipped: notlar.length, skippedEk: notlar.filter(i => job?.targets?.[i]?.ana != null).length, dusen: job?.dusen, karisik: topla('karisik').length };
    const tamam = (state ? state.status : job?.status) === 'complete';
    return sayimMetni(sayim, { inen: tamam || number(sayim.skipped) > 0 || number(sayim.dusen) > 0 });
  }
  // Parça “…_Parça_0001_<planın ilk 8 hanesi>.zip” adıyla istenir; Chrome kaydındaki gerçek ad bu kalıpta değilse adı başka bir
  // indirme eklentisi değiştirmiş olabilir (ör. indirme adresinden türeyen GUID adı); o zaman dosyaya özel klasör de çoğu kez
  // yok sayılır. Uyarı gerçek adı gösterir, klasörü “Son parçayı klasörde göster” açar; Chrome’un aynı ada eklediği “ (1)”
  // beklenen sayılır. Motor özeti yoksa kayıtlı planın son parçasına bakılır; son parça ya da plan kimliği yoksa (tek ZIP,
  // eski kayıt) uyarı yazılmaz.
  function adUyarisi(state, job) {
    const id = state ? state.id : job?.id, son = state ? state.lastPart : Array.isArray(job?.parts) ? job.parts.at(-1) : null;
    const ad = literal(son?.filename, 300).normalize('NFC');
    if (isZip(state) || !ad || typeof id !== 'string' || !/^[0-9a-f]{8}/i.test(id)) return '';
    if (new RegExp(`_Parça_\\d{4}_${id.slice(0, 8)}(?: \\(\\d+\\))?\\.zip$`, 'iu').test(ad)) return '';
    return `Parçalar beklenen adla kaydedilmedi; başka bir indirme eklentisi adı değiştiriyor olabilir. Son parça diskte “${ad}” adıyla kayıtlı.`;
  }
  const rowKey = state => isZip(state) && typeof state.key === 'string' && state.key.startsWith('zip:') ? state.key : state.fileKey;
  const pausing = state => !isZip(state) && state.status === 'paused' && state.phase !== 'idle' && !state.persistentPending;
  // Mola: motor UYAP’a yük bindirmemek için evrak aralarında bekler; iş takılmış görünmesin diye açıkça yazılır. Durdurulan işte mola sürmez.
  const resting = (state, simdi = Date.now()) => state.status === 'running' && state.phase === 'fetching' && state.stopping !== true && Number.isSafeInteger(state.restUntil) && state.restUntil > simdi;
  const kalanSn = (state, simdi = Date.now()) => resting(state, simdi) ? Math.max(1, Math.ceil((state.restUntil - simdi) / 1000)) : 0;
  const stopping = state => isZip(state) && state.status === 'running' && state.stopping === true;
  const active = state => !state.yarim && (['queued', 'running'].includes(state.status) || pausing(state));
  const phaseText = (state, simdi = Date.now()) => state.yarim ? 'Yarım kaldı' : stopping(state) ? 'Durduruluyor…' : pausing(state) ? 'Duraklatılıyor…'
    : resting(state, simdi) ? 'Mola veriliyor' : state.status === 'running' || state.status === 'queued' ? phases[state.phase] || labels[state.status]
    : isZip(state) ? state.status === 'complete' && number(state.missing) ? 'ZIP indirildi (eksik)' : zipLabels[state.status] || 'Durum bekleniyor'
    : state.status === 'complete' && (number(state.skipped) || number(state.dusen)) ? 'Tamamlandı (eksik)' : labels[state.status] || 'Durum bekleniyor';
  const canliSure = (state, goruldu, simdi) => {
    const taban = number(state?.elapsedMs);
    if (!state || state.status !== 'running' || state.yarim || pausing(state) || stopping(state)) return taban;
    return taban + (goruldu > 0 ? Math.max(0, simdi - goruldu) : 0);
  };
  // UYAP koruması: kilit ve nedeni service worker ile ortak depoda durur; burada yalnız okunur, kilit hiçbir yerden açılmaz.
  // Panel ve dosya ekranı tek dinleyiciyi paylaşır; son abone ayrılınca dinleyici kalkar.
  const KORUMA_KAYITLARI = ['uhdUyapKoruma', 'uhdUyapKorumaAyrinti'], KORUMA_PAYI_MS = 60000;
  const korumaAboneleri = new Set();
  let koruma = {}, korumaBirak = null;
  function korumaBaslat(chrome) {
    const depo = chrome.storage;
    let birakildi = false;
    const guncelle = yeni => {
      if (birakildi) return;
      koruma = { ...koruma, ...yeni };
      for (const fn of [...korumaAboneleri]) fn();
    };
    const dinle = (degisen, alan) => {
      const adlar = alan === 'local' ? KORUMA_KAYITLARI.filter(ad => Object.hasOwn(degisen, ad)) : [];
      if (adlar.length) guncelle(Object.fromEntries(adlar.map(ad => [ad, degisen[ad].newValue])));
    };
    try { depo.onChanged?.addListener?.(dinle); } catch { /* yenilenmiş eklentinin eski sayfası */ }
    // Okuma sürerken gelen değişiklik daha yenidir; okunan eski değer onun yerine geçmez.
    Promise.resolve().then(() => depo.local.get(KORUMA_KAYITLARI)).then(kayit => guncelle({ ...kayit, ...koruma })).catch(() => {});
    return () => {
      birakildi = true; koruma = {};
      try { depo.onChanged?.removeListener?.(dinle); } catch { /* yenilenmiş eklentinin eski sayfası */ }
    };
  }
  function korumaIzle(fn, chrome = globalThis.chrome) {
    if (typeof chrome?.storage?.local?.get !== 'function') return () => {};
    const abone = () => fn();
    korumaAboneleri.add(abone);
    korumaBirak ||= korumaBaslat(chrome);
    return () => {
      if (!korumaAboneleri.delete(abone) || korumaAboneleri.size) return;
      korumaBirak?.(); korumaBirak = null;
    };
  }
  // Duran işin koruma iletisi; iş koruma yüzünden durmadıysa ya da kilit açıldıysa boştur. gecmis: motorun özetinde işaret
  // yoksa (sayfa yenilendi) aynı planın kaydına bakılacak liste. İş durduktan sonra başka nedenle kapanan kilit ona yazılmaz.
  function korumaMetni(state, gecmis = null) {
    if (koruma.uhdUyapKoruma?.durdu !== true || !state || isZip(state) || active(state) || !['paused', 'error'].includes(state.status)) return '';
    const an = number(state.koruma) || number(gecmis?.list?.().find(s => !isZip(s) && s.fileKey === state.fileKey && s.id === state.id)?.koruma);
    const ayrinti = koruma.uhdUyapKorumaAyrinti;
    if (!an || number(ayrinti?.at) > an + KORUMA_PAYI_MS) return '';
    const neden = literal(ayrinti?.mesaj, 400);
    return `UYAP koruması indirmeyi durdurdu.${neden ? ` Neden: ${neden}${Number.isInteger(ayrinti.durum) ? ` (HTTP ${ayrinti.durum})` : ''}` : ''}`
      + ' Ayarlar → UYAP bağlantısı ve koruma bölümünden otomatik işlemleri yeniden açtıktan sonra kaldığı yerden devam edebilirsiniz.';
  }
  // Dosya ekranının aboneliği: yönetici değişiklikleri ve bu dosyanın koruma metni. Metin değişmediyse ekrandaki ileti yenilenmez.
  function korumaliAbone(manager, fn, /** @type {{ chrome?: any, fileKey?: string, gecmis?: any }} */ { chrome, fileKey = '', gecmis = null } = {}) {
    let son = '';
    const metin = states => korumaMetni(states.find(s => s.fileKey === fileKey && !isZip(s)), gecmis);
    const ayril = manager.subscribe(states => { son = metin(states); fn(states); });
    const birak = korumaIzle(() => {
      const states = manager.list();
      if (metin(states) !== son) { son = metin(states); fn(states); }
    }, chrome);
    return () => { birak(); ayril?.(); };
  }
  // Parçalı indirmede işlenen hedef notla geçilenleri de sayar; diske kaydedilen (inen) yalnız inen belgelerdir.
  const alinanlar = state => {
    const total = number(state.total), saved = Math.min(number(state.saved), total);
    const zip = isZip(state), fetched = zip ? saved : Math.min(total, saved + number(state.inPart));
    const percent = total ? Math.floor(100 * fetched / total) : 0;
    const width = total ? Math.min(100, Math.max(0, Math.round(1000 * fetched / total) / 10)) : 0;
    return { total, inen: saved - Math.min(number(state.skipped), saved), zip, fetched, percent, width };
  };
  // Süren iş varken 1 saniyede bir süre ve mola geri sayımını yeniler; iş yokken zamanlayıcı tutmaz.
  function canliSaat(fn, { setI = globalThis.setInterval, clearI = globalThis.clearInterval } = {}) {
    let id = null;
    return {
      ayarla(acik) {
        if (acik && !id && typeof setI === 'function') id = setI(fn, 1000);
        else if (!acik && id != null && typeof clearI === 'function') { clearI(id); id = null; }
      },
      durdur() { if (id != null && typeof clearI === 'function') { clearI(id); id = null; } }
    };
  }
  const BAR_CSS = `
.uhd-dl-float{width:min(380px,calc(100vw - 72px));box-sizing:border-box;background:var(--shell-bg);color:var(--shell-text);border:1px solid var(--shell-line);border-radius:14px;padding:12px 14px;box-shadow:var(--shell-golge);font:13px/1.45 var(--yazi,"Segoe UI",system-ui,sans-serif);display:flex;flex-direction:column;gap:8px}
.uhd-dl-strip{flex:none;box-sizing:border-box;padding:10px 16px 11px 24px;border-bottom:1px solid var(--shell-line);background:var(--shell-secili);color:var(--shell-text);font:13px/1.45 var(--yazi,"Segoe UI",system-ui,sans-serif);display:flex;flex-direction:column;gap:7px}
.uhd-dl-strip[data-mola=true]{background:var(--shell-warn-bg)}
.uhd-dl-float[hidden],.uhd-dl-strip[hidden],.uhd-dl-bar [hidden]{display:none!important}
.uhd-dl-head{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.uhd-dl-dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--shell-accent)}
.uhd-dl-bar[data-mola=true] .uhd-dl-dot{background:var(--shell-warn)}
.uhd-dl-bar[data-hareket=true] .uhd-dl-dot{animation:bdpPulse 1.4s ease-in-out infinite}
.uhd-dl-title{font-weight:700;color:var(--shell-text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.uhd-dl-phase{font-weight:600;color:var(--shell-accent);white-space:nowrap}
.uhd-dl-bar[data-mola=true] .uhd-dl-phase{color:var(--shell-warn-text)}
.uhd-dl-queue{font-size:12px;font-weight:600;padding:1px 7px;border-radius:6px;border:1px solid var(--shell-line2);color:var(--shell-muted);white-space:nowrap}
.uhd-dl-pct{margin-left:auto;font-weight:700;font-variant-numeric:tabular-nums;color:var(--shell-accent);white-space:nowrap}
.uhd-dl-bar[data-mola=true] .uhd-dl-pct{color:var(--shell-warn-text)}
.uhd-dl-track{position:relative;width:100%;height:6px;border-radius:3px;background:var(--shell-line2);overflow:hidden}
.uhd-dl-strip .uhd-dl-track{height:4px}
.uhd-dl-fill{position:relative;height:100%;min-width:0;border-radius:3px;background:var(--shell-accent);transition:width .35s cubic-bezier(.22,1,.36,1);overflow:hidden}
.uhd-dl-bar[data-mola=true] .uhd-dl-fill{background:var(--shell-warn)}
.uhd-dl-bar[data-belirsiz=true] .uhd-dl-fill{width:35%!important;animation:bdpSlide 1.4s ease-in-out infinite}
.uhd-dl-meta{display:flex;align-items:center;gap:4px 10px;flex-wrap:wrap;font-size:12.5px;color:var(--shell-muted);font-variant-numeric:tabular-nums}
.uhd-dl-cur{min-width:0;flex:1 1 140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--shell-muted);font-size:12.5px}
.uhd-dl-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.uhd-dl-acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto}
.uhd-dl-bar button{flex:none;min-height:32px;padding:4px 11px;border:1px solid var(--shell-line2);border-radius:9px;background:var(--shell-bg);color:var(--shell-text);font:inherit;font-weight:600;cursor:pointer}
.uhd-dl-bar button:hover:not(:disabled){border-color:var(--shell-accent)}
@container ekran (max-width:760px){.uhd-dl-strip{padding-inline:16px}}
.uhd-dl-bar button:disabled{opacity:.55;cursor:default}
.uhd-dl-bar button:focus-visible{outline:2px solid var(--shell-focus);outline-offset:2px}
@keyframes bdpPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}
@keyframes bdpSlide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
@media(prefers-reduced-motion:reduce){.uhd-dl-fill{transition:none}.uhd-dl-bar[data-hareket=true] .uhd-dl-dot,.uhd-dl-bar[data-belirsiz=true] .uhd-dl-fill{animation:none}}
`;

  // Kart durumları: süren (bu ya da başka UYAP sekmesinde), duraklatılmış, yarım kalmış (sahibi kapandı ya da çöktü), hata ve
  // tamamlanmış. Kayıtlar kullanıcı "Kaldır"a basana kadar durur (manager.forget); kaldırma iki adımlıdır, diskteki ZIP'lere dokunmaz.
  function mount(container, /** @type {{ manager?: any, openFile?: (fileKey: string) => unknown,
    showPart?: (parca: { fileKey: string, jobId: string, downloadId: number }) => unknown,
    now?: () => number, setInterval?: typeof setInterval, clearInterval?: typeof clearInterval, chrome?: any }} */
    { manager, openFile, showPart, now = Date.now, setInterval: setI = globalThis.setInterval, clearInterval: clearI = globalThis.clearInterval, chrome: api = globalThis.chrome } = {}) {
    if (!container || typeof manager?.list !== 'function' || typeof manager?.subscribe !== 'function')
      throw new Error('İndirme yöneticisi yüklenemedi.');
    const doc = container.ownerDocument || document, key = `bdp-${++sequence}`, rows = new Map();
    let destroyed = false, unsubscribe = null, korumaAyril = null, updates = 0;
    const el = (tag, attrs, ...children) => {
      const node = doc.createElement(tag);
      for (const [name, value] of Object.entries(attrs || {})) if (value !== false && value != null)
        node.setAttribute(name, value === true ? '' : String(value));
      node.append(...children.filter(value => value != null));
      return node;
    };
    const data = (name, attrs = {}) => ({ 'data-download': name, ...attrs });
    const heading = el('h3', { id: `${key}-heading`, tabindex: '-1' }, 'İndirmeler');
    const count = el('span', data('count', { class: 'bdp-count' }));
    const empty = el('p', data('empty', { class: 'bdp-empty' }), 'Henüz indirme yok. Dosyanın Toplu indir sekmesinden indirme başlatabilirsiniz.');
    const problem = el('p', data('problem', { class: 'bdp-error', hidden: true }));
    const retry = el('button', data('retry', { type: 'button', hidden: true }), 'Tekrar dene');
    const live = el('p', data('live', { class: 'bdp-live', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }));
    const list = el('div', data('list', { class: 'bdp-list', role: 'list', 'aria-label': 'İndirme işleri' }));
    const root = el('section', data('panel', { class: 'bdp', 'aria-labelledby': `${key}-heading` }),
      el('div', { class: 'bdp-heading' }, heading, count),
      el('p', { class: 'bdp-help' }, 'Bütün UYAP sekmelerindeki indirmeler burada canlı görünür ve siz kaldırana kadar listede kalır. Yüzde UYAP’tan alınan evrakları gösterir; diske kaydedilen sayı ayrıca yazılır. Parçalı indirmede mevcut parçadaki evraklar ZIP kaydı tamamlanana kadar geçicidir. Yarım kalan parçalı indirmeyi buradan kaldığı yerden sürdürebilirsiniz.'),
      problem, retry, empty, list, live);
    container.append(root);
    // Panel gölge kökünde çizilebilir: içerideki odağı belge değil kök bildirir (belge yalnız gölge ana öğesini gösterir).
    const etkin = () => {
      const kok = typeof root.getRootNode === 'function' ? root.getRootNode() : null;
      return (kok && 'activeElement' in kok ? kok : doc).activeElement;
    };
    const announce = text => { if (!destroyed && text) live.textContent = text; };
    const stuck = state => state.status === 'error' && state.stuck && Object.hasOwn(STUCK, state.stuck.neden) &&
      typeof state.stuck.jobId === 'string' && state.stuck.jobId && Number.isSafeInteger(state.stuck.cursor) && state.stuck.cursor >= 0 ? state.stuck : null;
    // Motor, taze listede kimliği kesin doğrulanamayan evrakı yanlış belge indirmemek için atlar ve yerine not koyar.
    // İnen sayı ilerleme satırında yazılıdır; burada yalnız inemeyenler söylenir.
    const skippedText = state => isZip(state) ? number(state.missing) ? `${fmt(state.missing)} evrak alınamadı; adları ve nedenleri ZIP içindeki indirme raporunda.` : ''
      : sayimMetni(state, { inen: false });
    const stateError = state => literal(state.error, 400);
    const removable = state => typeof manager.forget === 'function' && !state.uzak && !active(state) && !state.persistentPending && !stopping(state);
    const remoteText = state => state.uzak ? 'Bu indirme başka bir UYAP sekmesinde sürüyor; ilerleme canlı yansır. Duraklatırsanız o sekmede durur.'
      : state.yarim && !isZip(state) ? 'İndirmeyi yürüten UYAP sekmesi kapandı ya da yanıt vermiyor. Diske kaydedilen parçalar duruyor; kaldığı yerden devam edebilirsiniz.' : '';
    // Takılan evrakın iletisi kartta ve ekran okuyucu duyurusunda aynıdır; atlama seçeneğini de söyler.
    const stuckText = state => { const t = stuck(state); return t ? `${STUCK[t.neden]}: ${[literal(t.tur, 200), literal(t.tarih, 40)].filter(Boolean).join(' · ') || 'evrak'}. Devam et yeniden dener; “Bu evrakı atla ve sürdür” ZIP’e bu evrakın yerine “İNDİRİLEMEDİ” notu koyar.` : ''; };
    const durumText = (state, simdi) => korumaMetni(state) ? 'Koruma durdurdu' : phaseText(state, simdi);
    const zamanCiz = (row, simdi) => {
      const state = row.state;
      if (!state) return;
      const sure = canliSure(state, row.seenAt, simdi);
      row.duration.hidden = !sure;
      row.duration.textContent = `Etkin süre: ${elapsed(sure)}`;
      const mola = kalanSn(state, simdi);
      row.status.textContent = durumText(state, simdi) + (mola ? ` · ${fmt(mola)} sn` : '');
      const current = literal(state.currentTitle);
      row.current.hidden = !mola && (!current || !['running', 'queued'].includes(state.status));
      row.current.textContent = mola ? `Eklenti UYAP’a art arda istek göndermemek için bekliyor. İndirme ${clock(state.restUntil)} civarında kendiliğinden devam eder.`
        : current ? `Evrak: ${current}` : '';
    };
    const saat = canliSaat(() => {
      if (destroyed) return;
      const simdi = now();
      let calisan = false;
      for (const row of rows.values()) if (row.alive && row.state?.status === 'running' && !row.state.yarim) {
        calisan = true;
        zamanCiz(row, simdi);
      }
      if (!calisan) saat.durdur();
    }, { setI, clearI });

    function createRow(jobKey, fileKey) {
      const titleId = `${key}-file-${rows.size + 1}-${++sequence}`;
      const title = el('h4', data('title', { id: titleId, tabindex: '-1' }));
      const court = el('div', data('court', { class: 'bdp-court' }));
      const status = el('span', data('status', { class: 'bdp-state' }));
      const saved = el('span', data('saved'));
      const percent = el('span', data('percent'));
      const progress = el('progress', data('progress', { max: 100, value: 0, 'aria-label': 'Diske kaydedilen evraklar' }));
      const parts = el('span', data('parts'));
      const received = el('span', data('received'));
      const measured = el('span', data('bytes'));
      const duration = el('span', data('elapsed'));
      const eta = el('span', data('eta'));
      const last = el('span', data('last'));
      const current = el('p', data('current', { class: 'bdp-current' }));
      const skipped = el('p', data('skipped', { class: 'bdp-current', hidden: true }));
      const named = el('p', data('filename', { class: 'bdp-current', hidden: true }));
      const error = el('p', data('error', { class: 'bdp-error', hidden: true }));
      const remote = el('p', data('remote', { class: 'bdp-remote', hidden: true }));
      const control = el('button', data('control', { type: 'button' }));
      const remove = el('button', data('remove', { type: 'button', hidden: true }), 'Kaldır');
      const skip = el('button', data('skip', { type: 'button', hidden: true }), 'Bu evrakı atla ve sürdür');
      const open = el('button', data('open', { type: 'button', hidden: typeof openFile !== 'function' }), 'Dosyayı aç');
      const folder = el('button', data('folder', { type: 'button', hidden: true }), 'Son parçayı klasörde göster');
      const card = el('div', data('job', { class: 'bdp-card', role: 'listitem', 'data-file-key': fileKey, 'data-job-key': jobKey, 'aria-labelledby': titleId }),
        el('div', { class: 'bdp-top' }, el('div', { class: 'bdp-file' }, title, court), status),
        el('div', { class: 'bdp-saved' }, saved, percent), progress,
        el('div', { class: 'bdp-meta' }, parts, received, measured, duration, eta, last), current, remote, skipped, named, error,
        el('div', { class: 'bdp-actions' }, control, skip, open, folder, remove));
      const row = { card, title, court, status, saved, percent, progress, parts, received, measured, duration, eta, last, current, remote, skipped, named, error,
        control, skip, open, folder, remove, confirm: null, state: null, seenAt: 0, pending: null, issue: '', stamp: '', alive: true };
      const call = async (name, fn) => {
        if (destroyed || !row.alive || row.pending?.name === name) return;
        const token = {}; row.pending = { name, token }; row.issue = ''; drawRow(row);
        try {
          await fn();
          if (!destroyed && row.alive && row.pending?.token === token) row.issue = '';
        } catch (err) {
          if (!destroyed && row.alive && row.pending?.token === token) {
            row.issue = err?.code === 'SOURCE_REQUIRED' ? name === 'skip' ? 'Atlamak için UYAP dosyasını açın; Toplu indir sekmesinde “Bu evrakı atla ve sürdür”e basın.'
              : 'Devam etmek için UYAP dosyasını açın; Toplu indir sekmesinden kaldığınız yerden devam edin.'
              : literal(err?.message, 400) || 'İşlem tamamlanamadı. Tekrar deneyin.';
            announce(`${row.title.textContent}: ${row.issue}`);
          }
        } finally {
          if (!destroyed && row.alive && row.pending?.token === token) { row.pending = null; drawRow(row); }
        }
      };
      control.addEventListener('click', () => {
        const state = row.state;
        if (destroyed || !row.alive || control.hidden || control.disabled || !state) return;
        const name = active(state) ? 'pause' : 'resume';
        if (isZip(state) && name !== 'pause') return;
        if (typeof manager[name] === 'function') return call(name, () => manager[name](jobKey));
      });
      // Atlama yalnız motorun bildirdiği evrak için ve o evrakın kimliğiyle istenir; motor eşleşmeyi yeniden doğrular.
      skip.addEventListener('click', () => {
        const target = row.state && stuck(row.state);
        if (destroyed || !row.alive || skip.hidden || skip.disabled || !target || typeof manager.resume !== 'function') return;
        return call('skip', () => manager.resume(jobKey, { skip: { jobId: target.jobId, cursor: target.cursor } }));
      });
      open.addEventListener('click', () => !destroyed && !open.hidden && !open.disabled && call('open', () => openFile(fileKey)));
      // Kaldırma iki adımlıdır: ilk basış onay ister, 6 sn içinde ikinci basış kaydı (ve parçalı indirmenin planını) siler.
      remove.addEventListener('click', () => {
        if (destroyed || !row.alive || remove.hidden || remove.disabled || !row.state) return;
        if (!row.confirm) {
          row.confirm = setTimeout(() => { row.confirm = null; if (!destroyed && row.alive) drawRow(row); }, 6000);
          drawRow(row);
          announce(`${row.title.textContent}: kaldırmak için yeniden basın. Diskteki ZIP dosyaları silinmez.`);
          return;
        }
        clearTimeout(row.confirm); row.confirm = null;
        return call('remove', () => manager.forget(jobKey));
      });
      folder.addEventListener('click', () => {
        const state = row.state, id = state?.lastPart?.downloadId;
        if (destroyed || folder.hidden || folder.disabled || !Number.isSafeInteger(id) || id < 0) return;
        return call('folder', () => showPart({ fileKey, jobId: state.id, downloadId: id }));
      });
      return row;
    }

    function drawRow(row) {
      const state = row.state;
      if (!state) return;
      // Yüzde alınan evrakla ilerler: ilk parça diske yazılana kadar indirme donmuş görünmesin.
      const { total, inen, zip, fetched, percent } = alinanlar(state);
      const label = literal(state.rec?.dosyaNo, 100) || 'Dosya';
      row.card.setAttribute('data-status', state.status);
      row.title.textContent = label;
      row.court.textContent = literal(state.rec?.birimAdi, 220);
      zamanCiz(row, now());
      const text = zip ? `${fmt(fetched)} / ${fmt(total)} evrak alındı`
        : `${fmt(fetched)} / ${fmt(total)} evrak işlendi · ${fmt(inen)} diske kaydedildi`;
      row.saved.textContent = text;
      row.percent.textContent = `%${percent}`;
      row.progress.setAttribute('value', percent);
      row.progress.setAttribute('aria-label', 'Alınan evraklar');
      row.progress.setAttribute('aria-valuetext', `${text}, yüzde ${percent}`);
      row.parts.hidden = zip;
      row.parts.textContent = `${fmt(state.partCount)} ZIP parçası kaydedildi`;
      row.received.hidden = !number(state.inPart);
      row.received.textContent = `Bu parçada ${fmt(state.inPart)} evrak alındı; henüz kaydedilmedi`;
      row.measured.hidden = !number(state.partBytes);
      row.measured.textContent = `Bu parça: ${bytes(number(state.partBytes))}`;
      row.eta.hidden = state.status !== 'running' || !number(state.etaMs);
      row.eta.textContent = row.eta.hidden ? '' : `Kalan süre: ${remaining(state.etaMs)}`;
      const time = state.lastPart?.completedAt, date = Number.isSafeInteger(time) && time > 0 ? new Date(time) : null;
      row.last.hidden = !date || !Number.isFinite(date.getTime());
      row.last.textContent = row.last.hidden ? '' : `Son kayıt: ${date.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}`;
      row.skipped.textContent = skippedText(state);
      row.skipped.hidden = !row.skipped.textContent;
      row.named.textContent = adUyarisi(state);
      row.named.hidden = !row.named.textContent;
      const takilan = stuck(state);
      // Devam isteğinin hatası koruma nedenini gizlemez; ikisi birlikte yazılır.
      const korumaNotu = korumaMetni(state);
      const message = korumaNotu ? [row.issue, korumaNotu].filter(Boolean).join(' ') : row.issue || stuckText(state) || stateError(state);
      row.error.hidden = !message;
      row.error.textContent = message;
      const action = active(state) ? 'pause' : 'resume';
      row.control.hidden = zip ? !(state.status === 'running' && !state.yarim) : state.status === 'complete' || !['queued', 'running', 'paused', 'error'].includes(state.status);
      row.control.disabled = pausing(state) || typeof manager[action] !== 'function' || row.pending?.name === action || row.pending?.name === 'remove';
      row.control.textContent = pausing(state) ? 'Duraklatılıyor…' : row.pending?.name === action ? action === 'pause' ? 'Duraklatılıyor…' : 'Başlatılıyor…'
        : action === 'pause' ? 'Duraklat' : state.persistentPending ? 'İndirme durumunu kontrol et' : 'Kaldığı yerden devam et';
      row.remote.textContent = remoteText(state);
      row.remote.hidden = !row.remote.textContent;
      row.card.setAttribute('data-yarim', String(!!state.yarim));
      row.card.setAttribute('data-koruma', String(!!korumaNotu));
      row.card.setAttribute('data-uzak', String(!!state.uzak));
      // Kaldırma, süren devam ve atlama istekleriyle birlikte yürümez; onay beklerken devam başlarsa onay düşer.
      const kaldir = removable(state), mesgul = ['remove', 'resume', 'skip'].includes(row.pending?.name);
      if ((!kaldir || (mesgul && row.pending.name !== 'remove')) && row.confirm) { clearTimeout(row.confirm); row.confirm = null; }
      if (!kaldir && etkin() === row.remove) (row.control.hidden || row.control.disabled ? row.title : row.control).focus();
      // Onaylanan kaldırmada düğme kilitlenmeden odak başlığa geçer: kart kalkınca odak kaybolmaz.
      if (row.pending?.name === 'remove' && etkin() === row.remove) row.title.focus();
      row.remove.hidden = !kaldir;
      row.remove.disabled = mesgul;
      row.remove.textContent = row.pending?.name === 'remove' ? 'Kaldırılıyor…' : row.confirm ? 'Kaldırmayı onayla' : 'Kaldır';
      row.remove.setAttribute('aria-label', `${label}: ${row.confirm ? 'kaldırmayı onayla' : 'indirmeyi listeden kaldır'}`);
      if (zip) {
        row.control.disabled = row.control.disabled || stopping(state);
        row.control.textContent = stopping(state) || row.pending?.name === 'pause' ? 'Durduruluyor…' : 'Durdur';
      }
      // Tek ZIP dosya ekranı kapalıyken de sürer: Dosyayı aç süren işi ekranda gösterir, indirmeyi durdurmaz.
      const openHidden = typeof openFile !== 'function';
      if (openHidden && etkin() === row.open) (row.control.hidden || row.control.disabled ? row.title : row.control).focus();
      row.open.hidden = openHidden;
      row.control.setAttribute('aria-label', `${label}: ${zip ? 'ZIP indirmesini durdur' : action === 'pause' ? 'indirmeyi duraklat' : state.persistentPending ? 'indirme durumunu kontrol et' : 'indirmeye kaldığı yerden devam et'}`);
      row.skip.hidden = !takilan || !!state.uzak;
      row.skip.disabled = row.pending?.name === 'skip' || row.pending?.name === 'resume';
      row.skip.setAttribute('aria-label', `${label}: alınamayan evrakı atla ve indirmeyi sürdür`);
      row.open.disabled = row.pending?.name === 'open';
      const downloadId = state.lastPart?.downloadId;
      row.folder.hidden = zip || typeof showPart !== 'function' || !Number.isSafeInteger(downloadId) || downloadId < 0 || !state.id;
      row.folder.disabled = row.pending?.name === 'folder';
      const odak = etkin();
      if (odak === row.control && row.control.hidden) (row.folder.hidden ? row.open.hidden ? row.title : row.open : row.folder).focus();
      else if (odak === row.skip && row.skip.hidden) (!row.control.hidden ? row.control : !row.folder.hidden ? row.folder : !row.open.hidden ? row.open : row.title).focus();
    }

    function render(states) {
      if (destroyed || !Array.isArray(states)) return;
      updates++;
      problem.hidden = true; retry.hidden = true;
      const present = new Set(), announcements = [];
      let running = 0, queued = 0;
      for (const state of states) {
        if (typeof state?.fileKey !== 'string' || !state.fileKey) continue;
        const jobKey = rowKey(state);
        if (present.has(jobKey)) continue;
        present.add(jobKey);
        if (state.status === 'running' && !state.yarim) running++;
        if (state.status === 'queued') queued++;
        let row = rows.get(jobKey);
        if (!row) {
          row = createRow(jobKey, state.fileKey); rows.set(jobKey, row);
          // Yeni kart listedeki sırasına girer (süren işler ve en yeniler üstte); var olan kartlar yerinden oynamaz, odak korunur.
          const sonraki = states.slice(states.indexOf(state) + 1).map(next => rows.get(rowKey(next))).find(next => next && next.card.parentNode === list);
          if (sonraki) list.insertBefore(row.card, sonraki.card); else list.append(row.card);
        }
        const sorun = korumaMetni(state) || stuckText(state) || stateError(state);
        const simdi = now();
        const stamp = JSON.stringify([state.status, state.phase, number(state.partCount), sorun, number(state.skipped), number(state.missing), resting(state, simdi), stopping(state), !!state.yarim]);
        const previous = row.state;
        row.state = state;
        row.seenAt = simdi;
        if (previous && previous.status !== state.status && ['running', 'queued', 'complete'].includes(state.status)) row.issue = '';
        drawRow(row);
        if (row.stamp && row.stamp !== stamp) announcements.push(`${row.title.textContent}: ${durumText(state, simdi)}. ${fmt(state.saved)} / ${fmt(state.total)} evrak ${isZip(state) ? 'alındı' : 'işlendi'}.${skippedText(state) ? ' ' + skippedText(state) : ''}${sorun ? ' ' + sorun : ''}`);
        row.stamp = stamp;
      }
      for (const [jobKey, row] of rows) if (!present.has(jobKey)) {
        if ([row.title, row.control, row.skip, row.open, row.folder, row.remove].includes(etkin())) heading.focus();
        if (row.confirm) clearTimeout(row.confirm);
        row.alive = false; row.card.remove(); rows.delete(jobKey);
      }
      count.textContent = `${fmt(rows.size)} indirme${running ? ` · ${fmt(running)} sürüyor` : ''}${queued ? ` · ${fmt(queued)} sırada` : ''}`;
      empty.hidden = rows.size > 0;
      saat.ayarla(running > 0);
      if (announcements.length) announce(announcements.slice(0, 3).join(' ') + (announcements.length > 3 ? ` ${announcements.length - 3} başka indirme güncellendi.` : ''));
    }
    const fail = err => {
      if (destroyed) return;
      saat.durdur();
      problem.textContent = literal(err?.message, 400) || 'İndirme kayıtları okunamadı. Tekrar deneyin.';
      problem.hidden = false; retry.hidden = false;
      empty.hidden = true;
      announce(problem.textContent);
    };
    const refresh = () => {
      if (destroyed) return;
      try { render(manager.list()); } catch (err) { fail(err); }
    };
    retry.addEventListener('click', refresh);
    try { unsubscribe = manager.subscribe(render); } catch (err) { fail(err); }
    korumaAyril = korumaIzle(refresh, api);
    // subscribe ilk listeyi hemen verir. Daha sonra gelecek olayları eski list() sonucu ile geri alma.
    if (!updates) refresh();
    return { destroy() {
      if (destroyed) return;
      destroyed = true;
      saat.durdur(); korumaAyril?.();
      try { if (typeof unsubscribe === 'function') unsubscribe(); }
      finally { for (const row of rows.values()) { row.alive = false; if (row.confirm) clearTimeout(row.confirm); } rows.clear(); root.remove(); }
    } };
  }

  // Aktif indirmeyi seçer: dosya ekranında önce bu dosyanın indirmesi, yoksa başka dosyada süren indirme gösterilir.
  function seciliIs(states, fileKey = '') {
    const etkinler = (Array.isArray(states) ? states : []).filter(s => typeof s?.fileKey === 'string' && s.fileKey && active(s));
    if (!etkinler.length) return { state: null, aktifSayisi: 0, ayniDosya: false };
    const bu = fileKey ? etkinler.filter(s => s.fileKey === fileKey) : [];
    const havuz = bu.length ? bu : etkinler;
    const state = havuz.find(s => s.status === 'running') || havuz[0];
    return { state, aktifSayisi: etkinler.length, ayniDosya: !!fileKey && state.fileKey === fileKey };
  }

  function barDom(doc, { strip, hasPanel }) {
    const el = (tag, attrs, ...children) => {
      const node = doc.createElement(tag);
      for (const [name, value] of Object.entries(attrs || {})) if (value !== false && value != null)
        node.setAttribute(name, value === true ? '' : String(value));
      node.append(...children.filter(value => value != null));
      return node;
    };
    const data = (name, attrs = {}) => ({ 'data-dlbar': name, ...attrs });
    const title = el('span', data('title', { class: 'uhd-dl-title' }));
    const phase = el('span', data('phase', { class: 'uhd-dl-phase' }));
    const queue = el('span', data('queue', { class: 'uhd-dl-queue', hidden: true }));
    const pct = el('span', data('percent', { class: 'uhd-dl-pct' }));
    const fill = el('div', data('fill', { class: 'uhd-dl-fill' }));
    const track = el('div', data('progress', { class: 'uhd-dl-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'İndirme ilerlemesi' }), fill);
    const meta = el('span', data('meta', { class: 'uhd-dl-meta' }));
    const current = el('span', data('current', { class: 'uhd-dl-cur', hidden: true }));
    const btnPause = el('button', data('pause', { type: 'button' }), 'Duraklat');
    const btnTab = el('button', data('tab', { type: 'button', hidden: true }), 'Toplu İndir');
    const btnPanel = el('button', data('open', { type: 'button', hidden: !hasPanel }), 'İndirmeler');
    const root = el('div', data('root', { class: `uhd-dl-bar ${strip ? 'uhd-dl-strip' : 'uhd-dl-float'}`, role: 'region', 'aria-label': 'Süren indirme', hidden: true }),
      el('div', { class: 'uhd-dl-head' }, el('span', { class: 'uhd-dl-dot', 'aria-hidden': 'true' }), title, phase, queue, pct),
      track,
      el('div', { class: 'uhd-dl-foot' }, meta, current, el('div', { class: 'uhd-dl-acts' }, btnPause, btnTab, btnPanel)));
    return { root, title, phase, queue, pct, fill, track, meta, current, btnPause, btnTab, btnPanel };
  }
  function barMetaYazi(state, ozet, zip, sure) {
    const parcalar = [ozet];
    if (!zip && number(state.partBytes)) parcalar.push(`Bu parça: ${bytes(number(state.partBytes))}`);
    if (sure) parcalar.push(elapsed(sure));
    if (state.status === 'running' && number(state.etaMs)) parcalar.push(`Kalan: ${remaining(state.etaMs)}`);
    return parcalar.join(' · ');
  }
  function barDurdurCiz(btn, state, duruyor, hasPause) {
    const zip = isZip(state), dosya = literal(state.rec?.dosyaNo, 100) || 'Dosya';
    btn.disabled = duruyor || !hasPause;
    btn.textContent = duruyor ? (zip ? 'Durduruluyor…' : 'Duraklatılıyor…') : (zip ? 'Durdur' : 'Duraklat');
    btn.setAttribute('aria-label', `${dosya}: ${zip ? 'ZIP indirmesini durdur' : 'indirmeyi duraklat'}`);
  }
  function barCiz(dom, { state, aktifSayisi, ayniDosya, strip, simdi, seenAt, pausingKey, hasPause, showTab, hasPanel }) {
    const { total, inen, zip, fetched, percent, width } = alinanlar(state);
    const mola = kalanSn(state, simdi), duruyor = pausing(state) || stopping(state) || pausingKey === rowKey(state);
    const belirsiz = total === 0 && state.status === 'running';
    const dosya = literal(state.rec?.dosyaNo, 100) || 'Dosya';
    const asama = mola ? `Mola · ${fmt(mola)} sn` : phaseText(state, simdi);
    const ozet = `${fmt(fetched)} / ${fmt(total)} evrak ${zip ? 'alındı' : `işlendi · ${fmt(inen)} kaydedildi`}`;
    dom.root.setAttribute('data-status', state.status);
    dom.root.setAttribute('data-mola', String(mola > 0));
    dom.root.setAttribute('data-hareket', String(state.status === 'running' && !duruyor));
    dom.root.setAttribute('data-belirsiz', String(belirsiz));
    dom.title.textContent = strip && !ayniDosya ? `Başka dosya: ${dosya}` : dosya;
    dom.phase.textContent = asama;
    dom.queue.hidden = aktifSayisi <= 1;
    dom.queue.textContent = aktifSayisi > 1 ? `+${fmt(aktifSayisi - 1)} sırada` : '';
    dom.pct.textContent = total ? `%${percent}` : '…';
    dom.fill.setAttribute('style', `width:${belirsiz ? 35 : width}%`);
    dom.track.setAttribute('aria-valuenow', String(percent));
    dom.track.setAttribute('aria-valuetext', `${dosya}, ${asama}, ${ozet}, yüzde ${percent}`);
    dom.meta.textContent = barMetaYazi(state, ozet, zip, canliSure(state, seenAt, simdi));
    const evrak = literal(state.currentTitle, 140);
    const altYazi = mola ? `UYAP molası · ${clock(state.restUntil)} civarında sürecek` : evrak ? `Evrak: ${evrak}` : '';
    dom.current.hidden = !altYazi;
    dom.current.textContent = altYazi;
    barDurdurCiz(dom.btnPause, state, duruyor, hasPause);
    dom.btnTab.hidden = !showTab;
    dom.btnPanel.hidden = !hasPanel;
  }

  // Canlı indirme barı: hem UYAP ekranında yüzen bar (yuzenBar) hem dosya ekranı üstünde sabit bar (ekranBari) bunu kullanır.
  function canliBar(container, opts) {
    const { manager, tip = 'float', fileKey = '', before = null, gorunur = () => true,
      aktifSekme = () => '', openTab, openDownloads, now = Date.now,
      setInterval: setI = globalThis.setInterval, clearInterval: clearI = globalThis.clearInterval } = opts || {};
    if (!container || typeof manager?.list !== 'function' || typeof manager?.subscribe !== 'function') return null;
    const strip = tip === 'strip', hasPanel = typeof openDownloads === 'function', hasPause = typeof manager.pause === 'function';
    const dom = barDom(container.ownerDocument || document, { strip, hasPanel });
    if (before && before.parentNode === container) container.insertBefore(dom.root, before);
    else container.append(dom.root);
    let destroyed = false, unsubscribe = null, states = [], sonAnahtar = '', seenAt = 0, pausingKey = '';
    const draw = () => {
      if (destroyed) return;
      const { state, aktifSayisi, ayniDosya } = seciliIs(states, fileKey);
      const acik = !!state && !!gorunur();
      dom.root.hidden = !acik;
      saat.ayarla(acik && state.status === 'running' && !state.yarim);
      if (!acik) return;
      const showTab = strip && ayniDosya && typeof openTab === 'function' && aktifSekme() !== 'indir';
      barCiz(dom, { state, aktifSayisi, ayniDosya, strip, simdi: now(), seenAt, pausingKey, hasPause, showTab, hasPanel });
    };
    const saat = canliSaat(draw, { setI, clearI });
    const onStates = next => {
      if (destroyed || !Array.isArray(next)) return;
      states = next;
      const { state } = seciliIs(states, fileKey);
      const k = state ? rowKey(state) : '';
      if (pausingKey && k !== pausingKey) pausingKey = '';
      sonAnahtar = k; seenAt = now(); draw();
    };
    dom.btnPause.addEventListener('click', async () => {
      if (destroyed || dom.btnPause.disabled || !sonAnahtar || !hasPause) return;
      const hedef = sonAnahtar; pausingKey = hedef; draw();
      try { await manager.pause(hedef); } finally { if (!destroyed && pausingKey === hedef) { pausingKey = ''; draw(); } }
    });
    dom.btnTab.addEventListener('click', () => { if (!destroyed && !dom.btnTab.hidden) openTab?.(); });
    dom.btnPanel.addEventListener('click', () => { if (!destroyed && !dom.btnPanel.hidden) openDownloads?.(); });
    try { unsubscribe = manager.subscribe(onStates); } catch { /* yönetici yoksa bar gizli kalır */ }
    return {
      guncelle() { draw(); },
      destroy() {
        if (destroyed) return;
        destroyed = true; saat.durdur();
        try { if (typeof unsubscribe === 'function') unsubscribe(); } finally { dom.root.remove(); }
      }
    };
  }
  const yuzenBar = (container, opts) => canliBar(container, { ...opts, tip: 'float' });
  const ekranBari = (container, opts) => canliBar(container, { ...opts, tip: 'strip' });
  // Yarım kalmış plan Toplu indir ekranında yeni parçalı indirmeyi kapattığında düğmenin altında yazılan neden.
  // Tamamlanmış plan engel değildir; yenisi yerine geçer. bos: plan hiçbir parçayı diske yazmadı.
  function planEngeli(bos = false) {
    if (bos) return 'Kaydedilmiş planda henüz hiçbir evrak kaydedilmedi. Yukarıdaki seçimle indirmek için “Yeni indirme planı”na basın.';
    return 'Bu dosyada yarım kalmış bir indirme planı var. Kalan evraklar için “Kaldığı yerden devam et”e, yukarıdaki seçimle baştan indirmek için “Yeni indirme planı”na basın.';
  }
  // Plan hiçbir parçayı diske yazmadıysa sıfırlamak kayıp doğurmaz; onay sorulmaz.
  function bosPlan(state, job) {
    return state ? state.saved === 0 && !state.partCount && !state.persistentPending
      : !!job && job.cursor === 0 && !job.parts?.length && !job.pendingDownload;
  }
  // Tempo tahmini: service worker'ın verdiği 100 evraklık bekleme bütçesini ([en az, en çok] ms) dakikayla yazar.
  function tempoTahmini(bekleme) {
    if (!Array.isArray(bekleme) || bekleme.length !== 2 || !bekleme.every(ms => Number.isFinite(ms) && ms >= 0)) return '';
    const [az, cok] = bekleme.map(ms => Math.round(ms / 60000)).sort((a, b) => a - b);
    const sure = cok < 1 ? '1 dakikadan az' : az < 1 ? `en çok yaklaşık ${cok} dakika` : az === cok ? `yaklaşık ${az} dakika` : `yaklaşık ${az}–${cok} dakika`;
    return `100 evrakta ${sure} bekleme (indirme süresi hariç).`;
  }
  const TEMPO_CSS = `
.ti-tempo :is(select,input){box-sizing:border-box;max-width:100%;min-width:0;border:1px solid var(--shell-alan);border-radius:10px;min-height:42px;padding:8px 12px;background:var(--shell-bg);color:var(--shell-text);font:inherit}
.ti-tempo select{align-self:flex-start}
.ti-tempo-ozel:not([hidden]){display:flex;flex-direction:column;gap:6px}
.ti-tempo label{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px}
.ti-tempo label input{width:110px}
.ti-tempo [role=alert]{color:var(--shell-error,#a93a26)}
`;
  const TEMPO_KIPLER = [['temkinli', 'Temkinli'], ['otomatik', 'Otomatik (varsayılan)'], ['hizli', 'Hızlı'], ['ozel', 'Özel']];
  // [tercih, etiket, üst sınır, tam sayı alanında sıfırdan sonraki en küçük değer]
  const TEMPO_ALANLAR = /** @type {[string, string, number, number?][]} */ ([['indirmeAraMin', 'Evrak arası bekleme, en az (sn)', 60], ['indirmeAraMax', 'Evrak arası bekleme, en çok (sn)', 60],
    ['indirmeMolaHer', 'Kaç evrakta bir mola (0 = mola yok)', 1000, 5],
    ['indirmeMolaMin', 'Mola süresi, en az (sn)', 600], ['indirmeMolaMax', 'Mola süresi, en çok (sn)', 600]]);
  // Otomatik kipin mola satırı: service worker'ın verdiği [sıklık en az, en çok, mola en az, en çok, yavaş yanıtta en uzun] (sn).
  function otomatikMolaYazisi(mola) {
    if (!Array.isArray(mola) || mola.length !== 5 || !mola.every(n => Number.isFinite(n) && n >= 0)) return '';
    const [herAz, herCok, molaAz, molaCok, enUzun] = mola.map(n => Math.round(n));
    return `Normalde ${herAz}–${herCok} evrakta bir ${molaAz}–${molaCok} sn mola verilir. UYAP yavaş yanıt verir ya da hata dönerse aralar kendiliğinden uzar; mola en çok ${enUzun} sn olur. Yanıtlar hızlanınca tempo yeniden kısalır. `;
  }
  const tempoIzi = prefs => JSON.stringify(['indirmeTempo', 'hizliIndirme', ...TEMPO_ALANLAR.map(([key]) => key)].map(key => prefs?.[key] ?? null));
  const baglamGitti = error => /context invalidated|Extension context/i.test(String(error?.message || error));
  // Tercih değişikliği tek dinleyiciyle izlenir ve son çizilen denetime gider: dosya ekranı her açılışta yeniden kurulur.
  let tempoDinlenen = null, tempoGuncel = null;

  // İndirme temposu denetimi (Toplu indir sekmesi). Tercihler uhdPrefs'te durur ve bütün toplu indirmelere uygulanır. Hazır kiplerin
  // sayıları ve Özel değerlerinin son denetimi service worker'dadır; burada yalnız Özel alanlarının giriş sınırları durur. Denetim
  // etkin kipi, 100 evraklık bekleme bütçesini ve Özel alanlarının başlangıç değerlerini service worker'a sorar; yanıt gelmezse
  // tahmin satırı boş kalır, tercih yine kaydedilir.
  function tempoAyari(/** @type {{ el?: any, chrome?: any, depo?: any }} */ { el, chrome: api = globalThis.chrome, depo = globalThis.UHDStorage } = {}) {
    let prefs = {}, soru = 0;
    const pref = key => prefs[key];
    // Kayıtlı kip: yeni tercih yoksa eski “Hızlı evrak indirme” işareti okunur (kapatılmışsa temkinli); ikisi de yoksa Otomatik.
    // Bilinmeyen değer temkinlidir. Service worker da aynı sırayı uygular.
    const kip = () => {
      const v = pref('indirmeTempo'), eski = pref('hizliIndirme');
      if (v == null) return eski == null ? 'otomatik' : eski === true ? 'hizli' : 'temkinli';
      return TEMPO_KIPLER.some(([kod]) => kod === v) ? v : 'temkinli';
    };
    const yazi = v => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
    const tahmin = el('p', { class: 'dp-muted', role: 'status', 'data-tempo': 'tahmin' }), hata = el('p', { class: 'dp-muted', role: 'alert', 'data-tempo': 'hata' });
    const hataYaz = ileti => { hata.textContent = ileti; hata.hidden = !ileti; };
    const sor = async () => {
      const istek = { indirmeTempo: kip() };
      for (const [key] of TEMPO_ALANLAR) istek[key] = pref(key) ?? null;
      try {
        const yanit = await api.runtime.sendMessage({ type: 'uhd-indirme-tempo', prefs: istek });
        return yanit?.ok === true ? yanit : null;
      } catch { return null; }
    };
    const tahminYaz = async () => {
      const no = ++soru, secili = kip(), yanit = await sor();
      if (no !== soru) return;   // daha yeni bir soru yolda
      tahmin.textContent = !yanit ? ''
        : (secili === 'ozel' && yanit.kip !== 'ozel' ? 'Özel değerler eksik ya da geçersiz; düzeltilene kadar temkinli tempo uygulanır. ' : '') + otomatikMolaYazisi(yanit.kip === 'otomatik' && yanit.mola) + tempoTahmini(yanit.bekleme);
    };
    // Kayıt reddedilirse denetim geri alınır ve hata gösterilir. Eklenti güncellenince eski sayfadaki kayıt "context invalidated"
    // ile düşer; bu hata yutulmaz ki sayfa “Yenile”yi göstersin, kullanıcıya yanlış “kaydedilemedi” yazılmasın.
    const yaz = async (yama, geriAl) => {
      try {
        if (depo?.patchPrefs) prefs = await depo.patchPrefs(yama);
        else {
          const next = { ...((await api.storage.local.get('uhdPrefs')).uhdPrefs || {}), ...yama };
          await api.storage.local.set({ uhdPrefs: next });
          prefs = next;
        }
        hataYaz('');
        return true;
      } catch (error) { if (baglamGitti(error)) throw error; geriAl(); hataYaz('Tercih kaydedilemedi. Tekrar deneyin.'); return false; }
    };
    const girisler = TEMPO_ALANLAR.map(([key, label, ust, enKucuk]) => {
      const giris = el('input', { type: 'number', inputmode: enKucuk ? 'numeric' : 'decimal', min: '0', max: String(ust), step: enKucuk ? '1' : 'any', 'aria-label': label, 'data-pref': key });
      giris.addEventListener('change', async () => {
        const v = String(giris.value).trim() === '' ? NaN : Number(giris.value);
        if (!(Number.isFinite(v) && v >= 0 && v <= ust && (!enKucuk || (Number.isInteger(v) && (v === 0 || v >= enKucuk))))) {
          giris.value = yazi(pref(key));
          return hataYaz(enKucuk ? `${label}: 0 ya da ${enKucuk}–${ust} arasında tam sayı girin.` : `${label}: 0–${ust} arasında bir sayı girin.`);
        }
        if (await yaz({ [key]: v }, () => { giris.value = yazi(pref(key)); })) tahminYaz();
      });
      return giris;
    });
    const ozelKutu = el('div', { class: 'ti-tempo-ozel', role: 'group', 'aria-label': 'Özel tempo değerleri' },
      girisler.map((giris, i) => el('label', null, el('span', null, TEMPO_ALANLAR[i][1]), giris)),
      el('p', { class: 'dp-muted' }, `Her evraktan sonra en az ile en çok arasında rastgele bir süre beklenir; en az değeri büyükse ikisi yer değiştirir. Bekleme en çok ${TEMPO_ALANLAR[0][2]} sn, mola süresi en çok ${TEMPO_ALANLAR[3][2]} sn, mola sıklığı 0 ya da ${TEMPO_ALANLAR[2][3]}–${TEMPO_ALANLAR[2][2]} evrak olabilir. Bekleme 0 olsa da istekler arasındaki kısa alt sınır korunur.`));
    const secim = el('select', { 'aria-label': 'İndirme temposu', 'data-pref': 'indirmeTempo' }, TEMPO_KIPLER.map(([kod, ad]) => el('option', { value: kod }, ad)));
    const ciz = () => {
      secim.value = kip();
      ozelKutu.hidden = kip() !== 'ozel';
      girisler.forEach((giris, i) => { giris.value = yazi(pref(TEMPO_ALANLAR[i][0])); });
      tahminYaz();
    };
    secim.addEventListener('change', async () => {
      const secilen = secim.value;
      // Eski işaret de eşitlenir: eski sürüme dönülürse seçilmemiş hızlı kip geri gelmez.
      const yama = { indirmeTempo: secilen, hizliIndirme: secilen === 'hizli' };
      if (secilen === 'ozel' && TEMPO_ALANLAR.some(([key]) => typeof pref(key) !== 'number')) {
        // Özel ilk kez seçiliyor: boş alanlar o an geçerli temponun değerleriyle dolar.
        const ilk = (await sor())?.alanlar;
        for (const [key] of TEMPO_ALANLAR) if (typeof pref(key) !== 'number' && typeof ilk?.[key] === 'number') yama[key] = ilk[key];
      }
      if (await yaz(yama, () => { secim.value = kip(); })) ciz();
    });
    hataYaz('');
    // Başka sekmede ya da yedekten yüklemeyle değişen tempo açık denetime yansır; tempo dışındaki tercihler yeniden sorulmaz.
    tempoGuncel = yeni => { const degisti = tempoIzi(yeni) !== tempoIzi(prefs); prefs = yeni || {}; if (degisti) ciz(); };
    const olaylar = api?.storage?.onChanged;
    if (olaylar?.addListener && tempoDinlenen !== olaylar) {
      tempoDinlenen = olaylar;
      olaylar.addListener((ch, area) => { if (area === 'local' && ch.uhdPrefs) tempoGuncel?.(ch.uhdPrefs.newValue); });
    }
    Promise.resolve(api?.storage?.local?.get?.('uhdPrefs')).then(v => { prefs = v?.uhdPrefs || {}; }).catch(() => {}).then(ciz);
    return el('fieldset', { class: 'ti-alan ti-tempo', 'data-zip': 'tempo' }, el('legend', null, 'İndirme temposu'), secim,
      el('p', { class: 'dp-muted', 'data-tempo': 'aciklama' }, 'Evraklar arasındaki bekleme ve molalar. Bu seçim kaydedilir ve bütün dosyalardaki toplu indirmeler için geçerlidir. Otomatik tempo varsayılandır; UYAP’ın yanıt hızına göre aralığı ve molayı kendiliğinden ayarlar. Temkinli tempo daha uzun bekler ve daha sık mola verir. Kısa aralık indirmeyi hızlandırır ama UYAP’ın otomatik etkinlik korumasına takılma olasılığını artırır; koruma devreye girerse bütün otomatik işlemler yine durur, kendiliğinden devam etmez ve kilidi Ayarlar’daki “Otomatik işlemleri yeniden aç” düğmesiyle elle açmanız gerekir.'),
      ozelKutu, tahmin, hata, el('style', null, TEMPO_CSS));
  }
  const api = { CSS, BAR_CSS, mount, yuzenBar, ekranBari, planEngeli, bosPlan, sayimMetni, karisikMetni, kartSayimi, adUyarisi, tempoAyari, tempoTahmini, korumaMetni, korumaliAbone };
  globalThis.UHDBulkPanel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
