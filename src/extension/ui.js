'use strict';
// Arama arayüzü: hem eklenti popup'ında hem UYAP sayfasındaki yan panelde aynı kod kullanılır.
(() => {
  if (globalThis.UHD.mountUI) return;
  const { onayIste, search, passFilter, fileNoQuery, fmtTrDate, fmtNum, fmtDate, norm, detectMyName, myKeys, isClient, nameKey, BRAND, csvCell, csvDosyaNo, unseenEvrak, trDateTs, lastEvrak, personFiles, trTitle, cleanDurum, cleanBirim, kunyeOf, evrakTakipAcik, evrakIziniGom, CBS, ILLER, ilAdi, BACKUP_APP, BACKUP_FORMAT, BACKUP_KEYS, checkBackup, todayIso, daysLeft, upcomingDurusmalar, durusmaSaati, durusmaYapilmaz, siradakiDurusma, durusmaBirlestir, durusmaAraligi, durusmaGunleri, durusmaAra, durusmaOzeti, durusmaCakismalari, CAKISMA_DK, durusmaIcs, taramaCanli, TARAF_V, SON_ACILAN_MAX } = globalThis.UHD;
  const LIMIT = 60;
  // Duruşmalarım aralık düğmeleri. “30 gün” yalnız taranan süre 30 günü aşıyorsa, “Çakışan” yalnız çakışma varsa çıkar.
  const DURUSMA_ARALIKLARI = [['today', 'Bugün'], ['week', '7 gün'], ['month', '30 gün'], ['all', 'Tümü'], ['cakisma', 'Çakışan']];
  const DURUSMA_ESKI_MS = 24 * 3600000;   // bundan eski duruşma listesi “güncel olmayabilir” diye işaretlenir
  // Cam ve Yılbaşı temaları (uhdPrefs.anaSayfaTema): UYAP portal sayfalarındaki seçim popup'ı, Ayarlar'ı ve UYAP panelini de
  // boyar. İşaret kökte data-tema'dır; renkler yalnız tema simgelerinden gelir, açık/koyu kip (data-theme) korunur.
  const EK_TEMALAR = Object.freeze([['yok', 'Varsayılan (UYAP)'], ['lite', 'Lite · Hızlı'], ['cam-berrak', 'Cam · Berrak'], ['cam-derin', 'Cam · Derin'], ['cam-renkli', 'Cam · Renkli'], ['yilbasi', 'Yılbaşı · Kış Masalı']]);
  const ekTema = deger => (deger !== 'yok' && EK_TEMALAR.some(([k]) => k === deger) ? deger : '');
  function ekTemaUygula(kok, deger) { const ek = ekTema(deger); if (ek) kok.dataset.tema = ek; else delete kok.dataset.tema; }
  // UYAP sayfa kabuğunun (content.js PAGE_CSS) simgeleri: vurgu ve odak kipe göre, kenardaki açma düğmesi iki kipte de
  // temanın koyu vurgusuyla (üstünde beyaz yazı). Renkler aşağıdaki panel simgeleriyle aynıdır.
  const EK_TEMA_KABUK_CSS = [
    ['cam-berrak', '#3b4cc0', '#4655d4', '#aab6ff', '#a5b0ff', '#2f3da3'],
    ['cam-derin', '#3e3ab8', '#4c47d0', '#b8b5ff', '#b0adff', '#322ea0'],
    ['cam-renkli', '#4b3fd0', '#5b4ae0', '#c3b8ff', '#c0b4ff', '#3f33b8'],
    ['yilbasi', '#b3262d', '#b3262d', '#ff9fa5', '#ff9aa0', '#921d23']
  ].map(([t, vurgu, odak, koyuVurgu, koyuOdak, basili]) => `
:host([data-theme=light][data-tema=${t}]){--shell-accent:${vurgu};--shell-focus:${odak}}
:host([data-theme=dark][data-tema=${t}]){--shell-accent:${koyuVurgu};--shell-focus:${koyuOdak}}
:host([data-tema=${t}]){--shell-launch:${vurgu};--shell-launch-hover:${basili}}`).join('')
    // Lite: renk aynı, kabuktaki geçişler kapalı. Kabuktaki animasyonlar yalnız çalışma göstergeleridir (bildirimdeki dönen
    // halka, indirme çubuğu); onlar sürer.
    + '\n:host([data-tema=lite]) *{transition:none!important}';
  const REMIND_DAYS = 7;

  const CSS = `
.uhd{--navy:${BRAND.primary};--navy2:${BRAND.primaryDark};--navy-tx:#fff;--deep:${BRAND.deep};--soft:${BRAND.soft};--bord:${BRAND.border};--focus:${BRAND.focus};
  --yazi:"Legaluga Sans","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;--serif:"Legaluga Serif",Georgia,"Times New Roman",serif;
  --shadow:0 1px 2px #163c4608;--golge:0 16px 40px -16px #163c4659;--accent-text:#076f69;
  --bg:#fbfaf6;--card:#fff;--text:#102f42;--text2:#4c626d;--muted:#5d727b;--line:#d6dfdc;--line2:#b3c7c4;--alan:#78918f;
  --green:#1c7048;--green-bg:#e7f4ec;--grey:#8ea3a6;--grey-bg:#f3f5f0;--amber:#8f5a0a;--amber-bg:#fcf2df;--blue:#2f5f8c;--blue-bg:#ebf2f9;--red:#a93a26;
  --note-bg:#fdf8ea;--note-bd:#dcb871;--note-red:#a93a26;--ev-bg:#ebf2f9;--ev-bd:#aac6e0;--ev-tx:#2f5f8c;--warn-bg:#fcf2df;--warn-tx:#7d4f09;
  --tur-bg:#f1eef9;--tur-tx:#695692;--err-bg:#fcece8;--err-tx:#a93a26;--mark:#bdeee5;
  font:13.5px/1.5 var(--yazi);color:var(--text);background:var(--bg);
  display:flex;flex-direction:column;height:100%;min-height:0;box-sizing:border-box;color-scheme:light;accent-color:var(--navy);container-type:inline-size}
.uhd[data-theme=dark]{--navy:#73ded0;--navy2:#93eadf;--navy-tx:#0b2c33;--deep:#8fe5d8;--soft:#1b3f45;--bord:#4a7b7f;--shadow:0 1px 2px #010c1840;--golge:0 18px 44px -16px #010c18b3;--accent-text:#78dfcf;--focus:#78dfcf;
  --bg:#0e2430;--card:#132e3b;--text:#f2f3eb;--text2:#bed0d3;--muted:#9fb6bc;--line:#2f4a55;--line2:#4a6771;--alan:#6f949a;
  --green:#7fdca8;--green-bg:#15403a;--grey:#6f8b93;--grey-bg:#183643;--amber:#f0c274;--amber-bg:#3a3524;--blue:#9cc6ee;--blue-bg:#1a3a55;--red:#ff9a7d;
  --note-bg:#262f2d;--note-bd:#8a7443;--note-red:#ff9a7d;--ev-bg:#1a3a55;--ev-bd:#3a6285;--ev-tx:#9cc6ee;--warn-bg:#3a3524;--warn-tx:#f0c274;
  --tur-bg:#2f3555;--tur-tx:#cbbcf0;--err-bg:#40292a;--err-tx:#ff9a7d;--mark:#2c6b67;color-scheme:dark}
.uhd[data-theme=dark] :is(.onboard b,.ib:hover,.ib.on,.pmore,.pname:hover,.lnk:hover,.rolein:not(.other),.dayhead:not(.today),.results .dursaat:not(.yok),.tag:not(.auto)){color:var(--accent-text)}
.uhd *{box-sizing:border-box}
.uhd [hidden]{display:none!important}
.uhd :focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.uhd button{font:inherit;color:inherit}
.uhd svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.uhd header{display:flex;flex-shrink:0;align-items:center;gap:6px;min-height:58px;padding:8px 12px 8px 16px;background:var(--card);color:var(--text);border-bottom:1px solid var(--line)}
.uhd header strong{display:flex;flex:1;align-items:baseline;gap:7px;min-width:0;overflow:hidden;font-size:17.5px;font-weight:760;letter-spacing:-.03em;white-space:nowrap}
.uhd header strong small{overflow:hidden;color:var(--muted);font-size:13px;font-weight:500;letter-spacing:0;text-overflow:ellipsis}
.uhd .brand-mark{display:block;width:28px;height:28px;margin-left:-3px;flex:none;color:var(--focus);fill:none;stroke:none}
.uhd .settings-toggle{flex:none}
.uhd .settings-toggle.on{background:var(--soft);color:var(--accent-text);border-color:var(--bord)}
.uhd .x{background:none;border:0;color:var(--muted);font-size:23px;line-height:1;cursor:pointer;width:34px;height:34px;border-radius:10px}
.uhd .x:hover{background:var(--grey-bg)}
.uhd .search{position:relative;padding:12px 14px 10px;background:var(--card)}
.uhd .search>svg{position:absolute;left:28px;top:26px;pointer-events:none;color:var(--accent-text)}
.uhd .q{width:100%;height:44px;border:1px solid var(--alan);border-radius:10px;padding:0 74px 0 40px;font:inherit;font-size:15px;outline:none;background:var(--card);color:var(--text);transition:border-color .16s,box-shadow .16s}
.uhd .q::-webkit-search-cancel-button{display:none}
.uhd .q:focus{outline:2px solid transparent;border-color:var(--focus);box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 22%,transparent)}
.uhd .q::placeholder{color:var(--muted);opacity:1}.uhd .q:placeholder-shown{text-overflow:ellipsis}
.uhd .sbtn{position:absolute;top:18px;width:32px;height:32px;border:0;background:none;border-radius:8px;color:var(--muted);cursor:pointer;display:flex;align-items:center;justify-content:center}
.uhd .sbtn:hover{background:var(--grey-bg);color:var(--text)}
.uhd .sbtn.clear{right:54px}
.uhd .sbtn.help{right:20px}
.uhd .views{display:flex;flex-shrink:0;align-items:center;min-width:0;max-width:100%;gap:8px;padding:0 14px;background:var(--card);border-bottom:1px solid var(--line)}
.uhd .view-tabs{display:flex;flex:1;min-width:0;gap:2px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;scroll-padding-inline:4px}
.uhd .view{flex:1 0 auto;min-width:max-content;display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:2px 8px 0;border:0;border-radius:0;color:var(--text2);background:none;font-weight:600;cursor:pointer;font-size:13px;white-space:nowrap}
.uhd .view:hover{color:var(--text)}
.uhd .view.ftoggle{flex:none;min-width:36px;min-height:34px;padding:0 10px;gap:5px;border:1px solid var(--line2);border-radius:10px;color:var(--text)}
.uhd .view.ftoggle[aria-expanded=true]{background:var(--soft);border-color:var(--bord);color:var(--accent-text)}
.uhd .view.on{background:var(--card);color:var(--accent-text);box-shadow:inset 0 -2px var(--focus)}
.uhd .view small{flex:none;font-size:12px;font-weight:600;padding:0 6px;border-radius:6px;background:var(--grey-bg);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.uhd :is(.view,.q):focus-visible{outline-offset:-3px}
.uhd .filters{display:flex;flex-direction:column;gap:8px;padding:8px 14px 0;min-height:0;max-height:min(40%,320px);overflow:auto;overscroll-behavior:contain}
.uhd .filters:empty{display:none}
.uhd .filter-top{display:flex;gap:8px;align-items:center;justify-content:space-between}
.uhd .filter-summary{color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.uhd .filter-body{display:flex;flex-direction:column;gap:10px;padding:12px 14px;background:var(--card);border:1px solid var(--line);border-radius:14px}
.uhd .cbs-filters{display:grid;gap:6px}
.uhd .cbs-filters label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}
.uhd .cbs-filters select{width:100%;max-width:100%}
.uhd .frow{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.uhd .frow .lbl{font-size:12px;color:var(--muted);margin-right:2px}
.uhd .filter-pin{display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;white-space:nowrap}
.uhd .chip{border:1px solid var(--line2);background:var(--card);color:var(--text);border-radius:8px;min-height:32px;padding:4px 11px;font-size:13px;cursor:pointer;transition:border-color .16s}
.uhd .chip:hover{border-color:var(--focus)}
.uhd .chip.on{background:var(--navy);border-color:var(--navy);color:var(--navy-tx);font-weight:600}
.uhd .chip.client.on{background:var(--deep);border-color:var(--deep)}
.uhd .chip.new{border-color:var(--ev-bd);color:var(--ev-tx)}
.uhd .chip.new.on{background:var(--ev-tx);border-color:var(--ev-tx);color:var(--card)}
.uhd .chip.dur.on{background:var(--text2);border-color:var(--text2);color:var(--card)}
.uhd .notice{margin:10px 14px 0;padding:10px 12px;border-radius:10px;background:var(--warn-bg);color:var(--warn-tx);font-size:13px;line-height:1.45;display:flex;gap:10px;align-items:flex-start;min-height:0;max-height:min(30%,180px);overflow:auto;overscroll-behavior:contain}
.uhd .notice.err{background:var(--err-bg);color:var(--err-tx)}
.uhd .notice>span{flex:1;min-width:0;overflow-wrap:anywhere}
.uhd .notice button{flex:none;border:1px solid currentColor;background:none;color:inherit;border-radius:8px;min-height:32px;padding:3px 10px;font-weight:600;cursor:pointer}
.uhd .notice .dismiss{border:0;font-size:18px;padding:0 6px}
.uhd .results{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:14px}
.uhd .empty{padding:44px 20px;text-align:center;color:var(--text2)}
.uhd .empty .btn{margin-top:10px}
.uhd .more{padding:8px 10px 12px;text-align:center;font-size:13px;color:var(--muted)}
.uhd .section{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 2px 10px;font-size:13px;color:var(--muted)}
.uhd .section b{font-weight:600;color:var(--text2)}
.uhd .section.eylem{justify-content:flex-start;flex-wrap:wrap;margin-top:-4px}
.uhd .section.sarmal{flex-wrap:wrap}
.uhd .sort{max-width:190px;min-height:32px;padding:4px 8px;border:1px solid var(--alan);border-radius:8px;font:inherit;font-size:13px;color:var(--text);background:var(--card)}
.uhd .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.uhd .empty strong{display:block;margin-bottom:8px;color:var(--text);font:500 20px/1.3 var(--serif);letter-spacing:-.015em}
.uhd .empty p{margin:4px 0 12px}
.uhd .desk-nav,.uhd .desk-tags,.uhd .case-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.uhd .desk-btn,.uhd .client-entry{display:flex;align-items:center;justify-content:center;gap:6px;min-height:38px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--text);font-size:13px;cursor:pointer;padding:6px 10px}
.uhd .desk-btn{flex:1 0 auto}
.uhd .desk-btn b{color:var(--accent-text);font-variant-numeric:tabular-nums}
.uhd .desk-btn svg{color:var(--accent-text)}
.uhd .desk-btn:hover,.uhd .client-entry:hover,.uhd .desk-btn[aria-pressed=true]{background:var(--soft);border-color:var(--bord);color:var(--accent-text)}
.uhd .desk-btn[aria-pressed=true]{font-weight:700;box-shadow:inset 0 -2px var(--focus)}
.uhd .client-entry{width:100%;margin-bottom:6px;justify-content:space-between;text-align:left;padding:11px 14px}
.uhd .client-entry strong{overflow-wrap:anywhere}
.uhd .client-entry span{flex:none;color:var(--accent-text)}
.uhd .case-tags{margin:4px 0;gap:5px}
.uhd .case-tag{--color:var(--accent-text);color:var(--color);font-size:12px;border-radius:6px;background:color-mix(in srgb,currentColor 9%,var(--card));padding:2px 8px;font-weight:600}
.uhd .case-tag.acil{--color:var(--note-red)}
.uhd .case-tag.odeme{--color:var(--amber)}
.uhd .case-tag.istinaf{--color:var(--tur-tx)}
.uhd .case-tag.bilirkisi{--color:var(--ev-tx)}
.uhd button.case-tag{cursor:pointer;border:1px solid currentColor;min-height:30px}
.uhd button.case-tag[aria-pressed=false]{color:var(--text2);background:var(--card);border-color:var(--line2)}
.uhd button.case-tag[aria-pressed=true]::before{content:"✓ "}
.uhd .star-btn[aria-pressed=true]{color:var(--amber);background:var(--amber-bg)}
.uhd .star-btn[aria-pressed=true] svg{fill:currentColor}
.uhd .tag-btn[aria-expanded=true],.uhd header .privacy-btn[aria-pressed=true],.uhd header .ib.privacy-btn[aria-pressed=true]{color:var(--accent-text);background:var(--soft)}
.uhd .privacy-hint,.uhd .masked-party{display:flex;align-items:center;gap:5px;font-size:13px;color:var(--accent-text)}
.uhd .privacy-hint{display:none;padding:6px 14px;background:var(--soft)}
.uhd.masked:has(>.results:not([hidden])) .privacy-hint{display:block}
.uhd.masked .q{-webkit-text-security:disc}
.uhd.masked .q::placeholder{-webkit-text-security:none}
@container (max-width:440px){.uhd .desk-nav .desk-btn{flex:1 0 42%}.uhd .ihead{gap:3px}}
.uhd .quick-actions{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.uhd .load-more{width:100%;justify-content:center;margin:6px 0}
.uhd .onboard{margin:14px 4px;padding:20px 22px;background:var(--card);border:1px solid var(--line);border-radius:14px}
.uhd .onboard b{display:block;margin-bottom:8px;color:var(--text);font:500 20px/1.3 var(--serif);letter-spacing:-.015em}
.uhd .onboard ol{margin:0 0 14px;padding-left:20px;color:var(--text2)}
.uhd .onboard li{margin:4px 0}
.uhd .onboard .gizlilik{margin:12px 0 0;font-size:12.5px;color:var(--muted)}
.uhd .btn{display:inline-flex;align-items:center;gap:7px;min-height:38px;border:1px solid var(--line2);background:var(--card);color:var(--text);border-radius:10px;padding:6px 14px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background-color .16s,border-color .16s}
.uhd .btn:hover{border-color:var(--focus)}
.uhd .btn.primary{background:var(--navy);border-color:var(--navy);color:var(--navy-tx)}
.uhd .btn.primary:hover{background:var(--navy2);border-color:var(--navy2)}
.uhd .btn.danger{border-color:color-mix(in srgb,var(--red) 45%,var(--card));color:var(--red)}
.uhd .btn.sm{padding:4px 11px;min-height:34px;font-size:13px;border-radius:9px}
.uhd .btn.legaluga-open{background:var(--soft);border-color:var(--bord);color:var(--accent-text)}
.uhd .btn.legaluga-open.primary{background:var(--navy);border-color:var(--navy);color:var(--navy-tx)}
.uhd .btn.legaluga-open.primary:hover{background:var(--navy2);border-color:var(--navy2)}
.uhd .btn.legaluga-open .brand-mark{width:18px;height:18px;margin:0 -2px 0 -3px;color:inherit}
.uhd .backup-password{width:min(440px,90vw);border:1px solid var(--line);border-radius:18px;padding:24px;background:var(--card);color:var(--text);font:inherit;box-shadow:var(--golge)}
.uhd .backup-password::backdrop{background:#0823358c}
.uhd .backup-password h3{margin:0 0 8px;font:500 22px/1.25 var(--serif);letter-spacing:-.015em}
.uhd .backup-password p{color:var(--muted);margin:8px 0 12px}
.uhd .backup-password label{display:block;margin:10px 0}
.uhd .backup-password input{display:block;width:100%;min-height:44px;margin-top:5px;padding:9px 12px;border:1px solid var(--alan);border-radius:10px;background:var(--card);color:var(--text);font:inherit;font-size:15px}
.uhd .backup-password .backup-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}
.uhd .backup-password .backup-error{color:var(--red)}
.uhd .ib{width:34px;height:34px;border:0;background:none;border-radius:10px;color:var(--text2);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none}
.uhd .ib:hover{background:var(--soft);color:var(--accent-text)}
.uhd .ib.on{color:var(--accent-text)}
.uhd .ib.done{color:var(--green)}
.uhd .item{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 12px 11px 16px;margin-bottom:10px;cursor:default;box-shadow:var(--shadow);transition:border-color .16s}
.uhd .item.closed{--st:var(--grey)}
.uhd .item.karar{--st:var(--amber)}
.uhd .item.paused{--st:var(--blue)}
.uhd .item:hover{border-color:var(--line2)}
.uhd .item.sel{border-color:var(--focus);background:color-mix(in srgb,var(--soft) 45%,var(--card));box-shadow:0 0 0 1px var(--focus)}
.uhd.popup .results{padding:14px 16px}
.uhd.popup .section{font-weight:600;color:var(--text2)}
.uhd .item.quick{padding:13px 14px 13px 16px;margin-bottom:10px}
.uhd .quick .file-number{font-size:19px}
.uhd .quick .birim{margin:3px 0 2px}
.uhd .quick .pmore{background:var(--soft);border-radius:7px;padding:0 7px}
.uhd .quick .pmore:hover{box-shadow:inset 0 0 0 1px var(--focus)}
@container (min-width:420px){
  .uhd .item.quick{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:12px}
  .uhd .item.quick>*{grid-column:1;min-width:0}
  .uhd .item.quick>.ifoot{grid-column:2;grid-row:1/3;align-self:center;margin:0}
  .uhd .item.quick .ifoot .btn{min-height:34px;padding-inline:11px}
  .uhd .item.quick .prow{justify-content:flex-start;gap:8px}
  .uhd .item.quick .pline{flex:0 1 auto}
}
.uhd .ihead{display:flex;align-items:center;gap:6px}
.uhd .ititle{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:3px 0;line-height:1.35}
.uhd .file-number{font:560 18px/1.3 var(--serif);letter-spacing:-.01em;font-variant-numeric:lining-nums tabular-nums;color:var(--text);margin-right:2px;max-width:100%;overflow-wrap:anywhere}
.uhd .birim{font-size:13.5px;font-weight:600;color:var(--text);line-height:1.4;margin:2px 0 3px;overflow-wrap:anywhere}
.uhd .pill{display:inline-block;padding:1px 8px;border-radius:6px;font-size:12px;font-weight:600;line-height:1.5;margin-left:7px;vertical-align:1px;white-space:nowrap}
.uhd .pill.new{background:var(--ev-bg);color:var(--ev-tx)}
.uhd .pill.st{background:var(--green-bg);color:var(--green)}
.uhd .pill.st.closed{background:var(--grey-bg);color:var(--muted)}
.uhd .pill.st.karar{background:var(--amber-bg);color:var(--amber)}
.uhd .pill.st.paused{background:var(--blue-bg);color:var(--blue)}
.uhd .pill.tur{background:var(--tur-bg);color:var(--tur-tx)}
.uhd .pill.cak{background:var(--amber-bg);color:var(--amber)}
.uhd .pill.teyit{background:var(--warn-bg);color:var(--warn-tx)}
.uhd .cakline{margin-top:3px;font-size:13px;color:var(--warn-tx)}
.uhd .mazeret-btn{margin-top:4px}
.uhd .mazeret{width:min(1080px,96vw);height:min(780px,92vh);padding:0;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--text);font:inherit;overflow:hidden;box-shadow:var(--golge)}
.uhd .mazeret[open]{display:flex;flex-direction:column}
.uhd .mazeret::backdrop{background:#0823358c}
.uhd .mazeret-ust{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 22px;border-bottom:1px solid var(--line);background:var(--card)}
.uhd .mazeret-ust h3{margin:0;font:500 22px/1.25 var(--serif);letter-spacing:-.015em;color:var(--text)}
.uhd .mazeret-ust p{margin:4px 0 0;color:var(--muted);font-size:13px;overflow-wrap:anywhere}
.uhd .mazeret-ust p b{color:var(--text2)}
.uhd .mazeret-govde{flex:1;min-height:0;display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr)}
.uhd .mazeret-govde h4{margin:0 0 12px;font-size:13.5px;font-weight:680;color:var(--text)}
.uhd .mazeret-alanlar{overflow:auto;padding:20px 22px;border-right:1px solid var(--line);overscroll-behavior:contain}
.uhd .mazeret-alan{display:block;margin:0 0 14px}
.uhd .mazeret-alan>span{display:block;margin-bottom:5px;font-size:13px;font-weight:600;color:var(--text)}
.uhd .mazeret-alan small{display:block;margin-top:4px;font-size:12px;color:var(--muted)}
.uhd .mazeret-alan :is(input,textarea){display:block;width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--alan);border-radius:10px;background:var(--card);color:var(--text);font:inherit;resize:vertical}
.uhd .mazeret-alan :is(input,textarea).eksik{border-color:var(--note-bd);background:var(--note-bg)}
.uhd .mazeret-eksik{margin:4px 0 0;padding:9px 12px;border-radius:10px;background:var(--warn-bg);color:var(--warn-tx);font-size:13px}
.uhd .mazeret-onizleme{overflow:auto;padding:20px 22px 26px;background:var(--bg);overscroll-behavior:contain}
.uhd .mazeret-kagit{max-width:640px;margin:0 auto;padding:36px 34px 40px 44px;border:1px solid #d6dfdc;border-radius:3px;background:#fff;color:#111;font:12pt/1.4 "Times New Roman",Times,serif;box-shadow:0 1px 2px #163c4608,0 14px 32px -18px #163c462e}
.uhd .mazeret-kagit p{margin:1pt 0;color:#111;overflow-wrap:anywhere}
.uhd .mazeret-kagit mark{background:#fde68a;color:#111;border-radius:2px;padding:0 1px}
.uhd .mazeret-alt{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 22px;border-top:1px solid var(--line);background:var(--card)}
.uhd .mazeret-not{flex:1;min-width:0;margin:0;font-size:12.5px;line-height:1.45;color:var(--muted)}
.uhd .mazeret-isler{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.uhd .mazeret-durum{margin:0;font-size:13px;color:var(--green)}
.uhd .mazeret-durum.hata{color:var(--red)}
@media (max-width:760px){.uhd .mazeret{height:94vh}.uhd .mazeret-govde{display:block;overflow:auto}.uhd .mazeret-alanlar{overflow:visible;border-right:0;border-bottom:1px solid var(--line)}.uhd .mazeret-onizleme{overflow:visible}.uhd .mazeret-kagit{padding:22px 18px}.uhd .mazeret-alt{flex-direction:column;align-items:stretch}}
.uhd .item.menu-open{position:relative;z-index:10}
.uhd .card-menu-wrap{position:relative;flex:none}
.uhd .card-menu-btn[aria-expanded=true]{background:var(--soft);color:var(--accent-text)}
.uhd .card-menu{position:absolute;top:calc(100% + 4px);right:0;z-index:20;min-width:212px;padding:5px;border:1px solid var(--line2);border-radius:12px;background:var(--card);color:var(--text);box-shadow:var(--golge)}
.uhd .card-menu.up{top:auto;bottom:calc(100% + 4px)}
.uhd .card-menu-item{display:flex;align-items:center;gap:9px;width:100%;min-height:36px;padding:6px 10px;border:0;border-radius:8px;background:none;color:var(--text);font-size:13px;text-align:left;cursor:pointer;white-space:nowrap}
.uhd .card-menu-item:hover,.uhd .card-menu-item:focus-visible{background:var(--soft);color:var(--accent-text)}
.uhd .card-menu-item svg{width:15px;height:15px;color:var(--muted)}
.uhd .card-menu-item:hover svg,.uhd .card-menu-item:focus-visible svg{color:currentColor}
.uhd .card-menu-sep{height:1px;margin:5px 8px;background:var(--line)}
.uhd .ifoot{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px}
.uhd .ifoot .open{margin-left:auto}
.uhd .ifoot .open[aria-busy=true]{cursor:progress}
.uhd .item .ib{width:30px;height:30px;border-radius:8px}
.uhd .item .ifoot .btn.sm{min-height:32px;padding:3px 11px}
.uhd .client{font-size:13px;color:var(--deep)}
.uhd[data-theme=dark] .client{color:var(--accent-text)}
.uhd .client b{font-weight:600}
.uhd .parties{margin-top:2px;font-size:13px;color:var(--text2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.uhd .parties.all{display:block}
.uhd .parties .rol,.uhd .vek{color:var(--muted)}
.uhd .parties em{color:var(--muted)}
.uhd .pmore{border:0;background:none;padding:0 4px;min-height:24px;min-width:24px;font-size:12.5px;font-weight:600;color:var(--accent-text);cursor:pointer;flex:none}
.uhd .prow{display:flex;align-items:center;gap:4px;margin-top:1px;font-size:13px;color:var(--text2);min-width:0}
.uhd .pline{flex:1;min-width:0;display:flex;align-items:baseline;overflow:hidden;white-space:pre}
.uhd .pline .rol{flex:none;color:var(--muted)}
.uhd .pline .pname{flex:0 1 auto;min-width:3em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.uhd .pline .pname.mv{font-weight:600;color:var(--deep)}
.uhd[data-theme=dark] .pline .pname.mv{color:var(--accent-text)}
.uhd .note-line{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;width:100%;margin-top:8px;padding:8px 10px 0;border:0;border-bottom:8px solid var(--note-bg);
  background:var(--note-bg);border-radius:8px;font-size:13px;line-height:1.5;color:var(--text);text-align:left;white-space:pre-line;overflow-wrap:anywhere;cursor:text}
.uhd .pname{border:0;background:none;padding:0;color:inherit;cursor:pointer;text-align:left;border-bottom:1px dotted transparent}
.uhd .pname:hover{color:var(--accent-text);border-bottom-color:currentColor}
.uhd .note-card-editor{margin-top:8px;padding:10px;border:1px solid var(--note-bd);border-radius:10px;background:var(--note-bg)}
.uhd .note-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-bottom:6px}
.uhd .note-format{min-height:30px;padding:3px 9px;border:1px solid var(--line2);border-radius:8px;background:var(--card);color:var(--text);font:inherit;font-size:13px;cursor:pointer}
.uhd .note-format[aria-pressed="true"]{border-color:var(--focus);background:var(--soft);color:var(--accent-text)}
.uhd .note-format:disabled{opacity:.55;cursor:default}
.uhd .note-red{color:var(--note-red)}
.uhd .note-ta{display:block;box-sizing:border-box;width:100%;padding:10px;border:1px solid var(--line2);background:var(--card);border-radius:8px;
  font:inherit;font-size:14px;line-height:1.6;color:var(--text);resize:vertical;outline:none;white-space:pre-wrap;overflow-wrap:anywhere;min-height:96px;max-height:240px;overflow:auto;cursor:text}
.uhd .note-ta:focus{box-shadow:0 0 0 2px var(--note-bd)}
.uhd .note-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px}
.uhd .note-hint,.uhd .note-status{font-size:12px;color:var(--muted)}
.uhd .note-status{margin-top:6px;min-height:1.4em}
.uhd .note-status.err{color:var(--warn-tx)}
.uhd .note-remind{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:12.5px;color:var(--muted)}
.uhd .note-remind-label{display:inline-flex;align-items:center;gap:6px}
.uhd .note-remind-date{min-height:30px;padding:2px 8px;border:1px solid var(--alan);border-radius:8px;background:var(--card);color:var(--text);font:inherit;font-size:13px}
.uhd .note-remind-clear{min-height:30px;padding:3px 9px;border:1px solid var(--line2);border-radius:8px;background:var(--card);color:var(--text);font:inherit;font-size:13px;cursor:pointer}
.uhd .note-remind-clear[hidden],.uhd .note-remind-hint[hidden]{display:none}
.uhd .note-remind-hint{flex-basis:100%;color:var(--warn-tx)}
.uhd :is(.note-remind-date,.note-remind-clear):disabled{opacity:.55;cursor:default}
.uhd .note-remind-line{margin-top:3px;padding-left:10px;font-size:12.5px;color:var(--muted)}
.uhd .note-remind-line:is(.today,.past){color:var(--warn-tx);font-weight:600}
.uhd .note-remind-line.soon{color:var(--accent-text)}
.uhd mark{background:var(--mark);color:var(--text);border-radius:2px}
.uhd .son{margin-top:3px;font-size:13px;color:var(--muted)}
.uhd .son b{font-weight:600;color:var(--text2)}
.uhd .durline{margin-top:3px;font-size:13px;color:var(--text2)}
.uhd .durline b{font-weight:600}
.uhd .durline.today b{color:var(--red)}
.uhd .durline.soon b{color:var(--amber)}
.uhd .rolein{margin-top:3px;font-size:13px;color:var(--deep)}
.uhd .rolein.other{color:var(--warn-tx)}
.uhd .evrak{margin-top:7px;padding:7px 10px;background:var(--ev-bg);border-radius:8px;font-size:13px;cursor:default}
.uhd .evrak .head{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600;color:var(--ev-tx)}
.uhd .evrak ul{margin:3px 0 0;padding:0;list-style:none}
.uhd .evrak li{margin:3px 0;color:var(--text2)}
.uhd .evrak li small{color:var(--muted)}
.uhd .evrak.compact{display:flex;align-items:center;gap:4px}
.uhd .evrak .ev-sum{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text2)}
.uhd .evrak .ev-sum b{color:var(--ev-tx)}
.uhd .evrak .ev-sum small{color:var(--muted);font-size:12.5px}
.uhd .evrak .btn.sm{min-height:26px;padding:2px 7px}
.uhd .evrak-more{border:0;background:none;padding:2px 4px;min-height:26px;flex:none;color:var(--ev-tx);font-size:13px;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.uhd .lnk{border:1px solid var(--line2);background:var(--card);color:var(--text2);border-radius:6px;padding:3px 8px;min-height:26px;font-size:12px;cursor:pointer;margin-left:4px;vertical-align:1px}
.uhd .lnk:hover{border-color:var(--focus);color:var(--accent-text)}
.uhd .person{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px;font-size:13px;color:var(--text2)}
.uhd .person .top{display:flex;align-items:center;gap:8px}
.uhd .person .top b{font:540 19px/1.3 var(--serif);letter-spacing:-.01em;color:var(--deep);flex:1;min-width:0;overflow-wrap:anywhere}
.uhd[data-theme=dark] .person .top b{color:var(--accent-text)}
.uhd .person .kind{font-size:12px;font-weight:600;color:var(--muted)}
.uhd .person .sum{margin-top:4px}
.uhd .person .warn{margin-top:8px;padding:7px 10px;border-radius:8px;background:var(--warn-bg);color:var(--warn-tx)}
.uhd .person .hint{margin-top:6px;color:var(--muted);font-size:12px}
.uhd .durhead{padding:0 2px 4px;font-size:13px;color:var(--text2)}
.uhd :is(.durhead,.duralt) .teyit{color:var(--muted);font-size:12px}
.uhd .chip .n{margin-left:6px;font-weight:700;font-variant-numeric:tabular-nums}
.uhd .chip.cak{border-color:var(--amber);color:var(--amber)}
.uhd .chip.cak.on{background:var(--navy);border-color:var(--navy);color:var(--navy-tx)}
.uhd .durozet{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:34px;margin-top:8px}
.uhd .durozet .say{min-width:0;overflow-wrap:anywhere}
.uhd .durozet b{font-weight:700;color:var(--text)}
.uhd .durozet .kaynak{color:var(--muted)}
.uhd .durozet .kaynak.eski{color:var(--warn-tx)}
.uhd .durozet .btn{flex:none}
.uhd .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
.uhd .dayhead{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:14px 2px 8px;font:540 17px/1.3 var(--serif);letter-spacing:-.01em;color:var(--deep)}
.uhd[data-theme=dark] .dayhead{color:var(--accent-text)}
.uhd .dayhead.today{color:var(--red)}
.uhd .dayhead small{font:400 12.5px/1.4 var(--yazi);letter-spacing:0;color:var(--muted)}
.uhd .item.dur,.uhd .durrow{display:flex;gap:12px;align-items:flex-start}
.uhd .durrow{background:none;border:1px dashed var(--line2);border-radius:14px;padding:12px 12px 11px 16px;margin-bottom:10px}
.uhd .dursaat{flex:none;width:52px;font:560 18px/1.3 var(--serif);letter-spacing:-.01em;color:var(--deep);font-variant-numeric:lining-nums tabular-nums}
.uhd .dursaat.yok{padding-top:3px;font:600 12px/1.3 var(--yazi);letter-spacing:0;color:var(--muted)}
.uhd .durgovde{flex:1}
.uhd .durgovde .ititle .birim{margin:0}
.uhd .durkunye{font-size:13px;line-height:1.5;color:var(--text2)}
.uhd .durkunye .file-number{font-size:15px;margin-right:0}
.uhd .durcak{margin:6px 0 4px;padding:8px 10px;border-radius:8px;background:var(--warn-bg)}
.uhd .durcak .cakline{margin:0}
.uhd .durcak .btn{margin-top:5px}
.uhd .durnot{margin-top:3px;font-size:12px;color:var(--muted)}
.uhd .duralt{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.uhd .duralt .section{padding-bottom:6px}
.uhd .settings{flex:1;min-height:0;overflow:auto;padding:0 16px 24px;font-size:13.5px}
.uhd .settings h3{margin:26px 0 10px;font:540 18px/1.3 var(--serif);letter-spacing:-.01em;color:var(--text)}
.uhd .settings h3:first-of-type{margin-top:6px}
.uhd .settings .box{padding:6px 16px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card)}
.uhd .settings .box>*{margin-top:10px}
.uhd .settings .top{display:flex;align-items:center;gap:8px;margin:0 -16px 4px;position:sticky;top:0;background:var(--bg);z-index:1;padding:12px 16px}
.uhd .settings .top b{flex:1;font:500 22px/1.25 var(--serif);letter-spacing:-.015em}
.uhd .settings label.check{display:flex;gap:11px;align-items:flex-start;margin:0;padding:10px 0 2px;cursor:pointer}
.uhd .settings label.check input{flex:none;width:17px;height:17px;margin:2px 0 0}
.uhd .settings .field{display:flex;align-items:center;gap:10px;margin:10px 0 2px}
.uhd .settings .field span{flex:1}
.uhd .settings select,.uhd .settings input[type=text],.uhd .settings input[type=number]{min-height:38px;border:1px solid var(--alan);border-radius:10px;padding:6px 11px;font:inherit;background:var(--card);color:var(--text);outline:none;min-width:0}
.uhd .settings :is(label.check,.field)+:is(label.check,.field){border-top:1px solid var(--line);padding-top:12px}
.uhd .settings .setup-grid>label.check+label.check{border-top:0;padding-top:10px}
.uhd :is(.settings,.setup) input::placeholder{color:var(--muted);opacity:1}
.uhd .settings input[type=text]{flex:1}
.uhd .settings input[type=number]{box-sizing:border-box;width:7em}
.uhd .settings .hint{color:var(--muted);font-size:12.5px;line-height:1.55;margin-top:4px}
.uhd .settings .tema-onizleme{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px;margin:10px 0 6px}
.uhd .settings .ti-kart{display:flex;flex-direction:column;gap:7px;padding:6px 6px 8px;border:1px solid var(--line2);border-radius:10px;background:var(--card);color:var(--text);cursor:pointer;text-align:left;font-size:12.5px;line-height:1.3}
.uhd .settings .ti-kart:hover{border-color:var(--bord)}
.uhd .settings .ti-kart[aria-pressed=true]{border-color:var(--focus);box-shadow:0 0 0 1px var(--focus);font-weight:600}
.uhd .ti-ekran{position:relative;display:block;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:var(--ti-fon);box-shadow:inset 0 0 0 1px #0000001a}
.uhd .ti-ekran i{position:absolute;display:block}
.uhd .ti-serit{left:0;right:0;top:0;height:13%;background:var(--ti-serit)}
.uhd .ti-menu{left:0;top:13%;bottom:0;width:19%;background:var(--ti-menu)}
.uhd .ti-hero{left:19%;right:0;top:13%;height:30%;background:var(--ti-hero)}
.uhd .ti-k{top:52%;height:36%;width:22%;border-radius:3px;background:var(--ti-kart);box-shadow:var(--ti-kart-golge,0 1px 2px #0002)}
.uhd .ti-k1{left:24%}.uhd .ti-k2{left:50%}.uhd .ti-k3{left:76%}
/* Lite: sayfa Varsayılan ile aynı görünür (yalnız geçişler kapanır); kart da aynı, köşede şimşek işareti. */
.uhd .ti-ekran[data-tema=lite]{--ti-fon:#f1f1f1;--ti-serit:linear-gradient(100deg,#137871,#062b97);--ti-menu:#fff;--ti-hero:linear-gradient(114deg,#004187,#02144a);--ti-kart:#fff}
.uhd .ti-ekran[data-tema=lite]::after{content:"";position:absolute;right:5%;bottom:6%;width:15%;height:34%;background:#f5b400;clip-path:polygon(60% 0,0 58%,44% 58%,32% 100%,100% 38%,56% 38%);filter:drop-shadow(0 1px 1px #0005)}
.uhd .ti-ekran[data-tema=yok]{--ti-fon:#f1f1f1;--ti-serit:linear-gradient(100deg,#137871,#062b97);--ti-menu:#fff;--ti-hero:linear-gradient(114deg,#004187,#02144a);--ti-kart:#fff}
.uhd .ti-ekran[data-tema=cam-berrak]{--ti-fon:linear-gradient(135deg,#c9e4ff,#dae0ff 52%,#efe2ff);--ti-serit:#ffffffa8;--ti-menu:#ffffffb0;--ti-hero:#ffffff4d;--ti-kart:#ffffffb8;--ti-kart-golge:inset 0 0 0 1px #fff,0 2px 4px #26368433}
.uhd .ti-ekran[data-tema=cam-derin]{--ti-fon:linear-gradient(160deg,#0c1252 0%,#141864 38%,#231a6e 66%,#0a3e64 100%);--ti-serit:linear-gradient(180deg,#121860,#0e124a);--ti-menu:linear-gradient(180deg,#1e2680,#121656);--ti-hero:linear-gradient(172deg,#4659dc 0%,#3836b6 52%,#28208a 100%);--ti-kart:linear-gradient(180deg,#fff,#eaecff);--ti-kart-golge:0 2px 5px #02041a99}
.uhd .ti-ekran[data-tema=cam-renkli]{--ti-fon:radial-gradient(60% 60% at 10% 10%,#5488ff99,transparent 70%),radial-gradient(60% 60% at 95% 30%,#a868ff8c,transparent 70%),radial-gradient(60% 60% at 70% 100%,#22c8ba73,transparent 70%),#eceffd;--ti-serit:linear-gradient(90deg,#17208a,#45208e);--ti-menu:#f7f6ff;--ti-hero:radial-gradient(50% 120% at 0% 0%,#428cffe6,transparent 70%),radial-gradient(50% 120% at 80% 0%,#b25cffcc,transparent 70%),radial-gradient(40% 110% at 100% 100%,#1ad6c8b3,transparent 72%),linear-gradient(100deg,#1b2494,#2e1d96);--ti-kart:#ffffffa8;--ti-kart-golge:inset 0 0 0 1px #ffffffd0,0 2px 4px #24307840}
.uhd .ti-ekran[data-tema=yilbasi]{--ti-fon:linear-gradient(180deg,#e4edf6,#dfe9f3);--ti-serit:linear-gradient(90deg,#07152e,#091936 60%,#10264c);--ti-menu:#fff;--ti-hero:repeating-linear-gradient(135deg,#b3262d 0 2px,#fff 2px 4px) right 8% top 20%/5% 60% no-repeat,linear-gradient(180deg,#091936,#14305a 56%,#1d4a70);--ti-kart:#fff;--ti-kart-golge:inset 0 2px 0 #1c5c43,0 1px 2px #0002}
.uhd .setup{flex:1;min-height:0;overflow:auto;padding:24px 20px 28px;color:var(--text);font-size:14px}
.uhd .setup>*{max-width:760px;margin-inline:auto}
.uhd .setup-head{margin-bottom:20px}
.uhd :is(.setup-head,.settings .top) h1:focus-visible{outline:none;border-inline-start:3px solid var(--focus);padding-inline-start:9px}
.uhd .setup-head .setup-step{display:flex;align-items:center;justify-content:space-between;color:var(--accent-text);margin:0;gap:10px}
.uhd .setup-progress{display:flex;gap:4px;width:36%;max-width:180px}
.uhd .setup-progress span{flex:1;height:3px;background:var(--line2);border-radius:2px}
.uhd .setup-progress .done{background:var(--focus)}
.uhd .setup-head h1{font:450 30px/1.15 var(--serif);letter-spacing:-.025em;margin:14px 0 8px}
.uhd .setup-head p{color:var(--text2);line-height:1.6;margin:8px 0}
.uhd .setup-step{font-size:13px;font-weight:600;color:var(--accent-text)}
.uhd .setup-card{min-width:0;border:0;border-top:1px solid var(--line2);padding:18px 0 6px;margin:20px 0 0}
.uhd .setup-card legend{float:left;width:100%;margin-bottom:8px;padding:0;font:540 19px/1.3 var(--serif);letter-spacing:-.01em}
.uhd .setup-card legend+*{clear:both}
.uhd .setup-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}
.uhd .setup-choice{display:flex;gap:11px;align-items:flex-start;line-height:1.5;padding:9px 0;cursor:pointer}
.uhd .setup-choice input{flex:none;margin:2px 0;width:17px;height:17px}
.uhd .setup label:not(.setup-choice){display:block;margin-block:12px;line-height:1.5}
.uhd .setup select,.uhd .setup input[type=text],.uhd .setup input[type=search]{display:block;box-sizing:border-box;width:100%;min-height:44px;border:1px solid var(--alan);border-radius:10px;background:var(--card);color:var(--text);font:inherit;padding:9px 12px;margin-top:6px}
.uhd .setup-hint{font-size:13px;color:var(--muted);line-height:1.6;margin-top:4px}
.uhd .setup-connection{background:var(--soft);border-radius:10px;padding:12px 14px;margin:8px 0 14px;font-weight:600;font-size:14px;line-height:1.5;color:var(--accent-text);overflow-wrap:anywhere}
.uhd .setup-guide{padding:0;line-height:1.6;list-style:none;counter-reset:guide}
.uhd .setup-guide li{display:flex;align-items:baseline;gap:14px;counter-increment:guide}
.uhd .setup-guide li::before{content:counter(guide);flex:none;width:16px;color:var(--accent-text);font:500 21px/1 var(--serif)}
.uhd .setup-grid .setup-choice{border:1px solid var(--line2);border-radius:10px;padding:10px 12px;background:var(--card)}
.uhd .setup-grid .setup-choice:has(:checked){border-color:var(--focus);background:var(--soft)}
.uhd .setup-guide li+li{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
.uhd .setup-cities{max-height:220px;overflow:auto;overscroll-behavior:contain;padding:4px 14px;border:1px solid var(--line2);border-radius:10px;background:var(--card)}
.uhd .setup-summary{background:none;padding:0;line-height:1.6;margin-block:6px 10px}
.uhd .setup-summary h2{font-size:14px;margin:0 0 6px}
.uhd .setup-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px}
.uhd .setup-actions .btn{justify-content:center;flex:auto;min-height:46px;font-size:15px;padding:8px 18px}
.uhd .setup-error{color:var(--red);line-height:1.5;margin-block:10px}
.uhd:has(.setup:not([hidden]))>.status{display:none}
.uhd.options .setup{padding:56px 24px 72px}
.uhd.options .setup-head h1{font-size:44px;line-height:1.08;letter-spacing:-.035em}
@container (max-width:400px){.uhd .setup-head h1{font-size:25px}.uhd .setup-grid{grid-template-columns:1fr}.uhd .setup-actions .btn{width:100%}}
.uhd .note-line.ro{cursor:default}
.uhd .note-line.full{display:block;-webkit-line-clamp:unset;white-space:pre-wrap}
.uhd .view.ozet{flex:none;min-height:34px;margin-block:8px;padding:4px 11px;border:1px solid var(--bord);border-radius:9px;color:var(--accent-text);background:var(--soft)}
.uhd .view.ozet:hover{border-color:var(--focus);background:var(--soft);color:var(--accent-text)}
.uhd.options .notice{width:calc(100% - 48px);max-width:1040px;margin-inline:auto}
.uhd.options>header{padding-inline:max(24px,calc((100% - 1040px) / 2));min-height:68px}
.uhd.options .settings{padding:0 24px 72px;font-size:14.5px}
.uhd.options .settings>*{width:100%;max-width:1040px;margin-inline:auto}
.uhd .settings-nav{display:none}
.uhd.options .settings .hint{font-size:13.5px}
.uhd.options .settings .top{position:static;margin-block:0;padding:40px 0 8px}
.uhd.options .settings h3{margin-block:34px 12px;font-size:22px;letter-spacing:-.015em;scroll-margin-top:20px}
.uhd.options .settings .box{padding:10px 22px 20px}
.uhd.options .settings .author-note{margin-top:24px}
@container (min-width:900px){
  .uhd.options .settings{display:grid;grid-template-columns:minmax(24px,1fr) 208px minmax(0,776px) minmax(24px,1fr);column-gap:56px;align-content:start;padding-inline:0}
  .uhd.options .settings>*{grid-column:3;max-width:none;margin-inline:0}
  .uhd.options .settings>.top{grid-column:2/4}
  .uhd.options .settings>h3:first-of-type{margin-top:6px}
  .uhd.options .settings-nav{display:block;grid-column:2;grid-row:2/span 80;align-self:start;position:sticky;top:28px;max-height:calc(100dvh - 56px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;font-size:14px;line-height:1.35}
  .uhd .settings-nav a{display:block;padding:7px 0 7px 16px;border-left:1px solid var(--line);color:var(--text2);text-decoration:none}
  .uhd .settings-nav a:hover{border-left-color:var(--focus);color:var(--accent-text)}
}
.uhd .settings .top h1{flex:1;margin:0;font:450 40px/1.1 var(--serif);letter-spacing:-.03em}
.uhd .tags{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
.uhd .tag{display:inline-flex;align-items:center;gap:4px;max-width:100%;overflow-wrap:anywhere;padding:3px 5px 3px 10px;border-radius:8px;background:var(--soft);color:var(--deep);font-size:13px;font-weight:600}
.uhd[data-theme=dark] .tag{color:var(--accent-text)}
.uhd .tag.auto{background:var(--grey-bg);color:var(--muted);padding-right:10px;font-weight:500}
.uhd .tag button{flex:none;border:0;background:none;cursor:pointer;color:inherit;padding:0 2px;line-height:1;font-size:14px}
.uhd .settings .gizli-baslik{margin-top:14px;font-weight:600}
.uhd .gz{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line)}
.uhd .gz span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.uhd .status{padding:8px 16px 0;color:var(--muted);font-size:13px;border-top:1px solid var(--line);background:var(--card)}
.uhd .status.err{color:var(--red)}
.uhd .bar{height:3px;background:var(--line);border-radius:2px;margin-top:5px;overflow:hidden}
.uhd .bar i{display:block;height:100%;width:0;background:var(--navy);transition:width .3s}
.uhd footer{display:flex;flex-shrink:0;gap:8px;padding:10px 14px 10px 16px;background:var(--card);align-items:center;border-top:1px solid var(--line)}
.uhd footer .stx{flex:1;min-width:0;font-size:13px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.uhd footer .stx.err{flex-basis:100%;max-height:9em;overflow-y:auto;color:var(--red);line-height:1.45;white-space:normal;overflow-wrap:anywhere}
.uhd footer:has(.stx.err){flex-wrap:wrap;justify-content:flex-end}
.uhd footer .evrak-hazirla{text-decoration:none;color:var(--accent-text)}
.uhd footer:has(.evrak-hazirla){flex-wrap:wrap;justify-content:flex-end}
.uhd footer:has(.evrak-hazirla) .stx:not(.err){flex-basis:150px}
.uhd .downloads-toggle{white-space:nowrap;padding:6px 10px;flex:none}
.uhd .download-area{flex:1;min-height:0;overflow:auto;padding:14px 16px;overscroll-behavior:contain}.uhd .download-area>.hint{margin:16px 0 0;padding-top:14px;border-top:1px solid var(--line);line-height:1.6}
.uhd .download-back{margin-bottom:12px}
.uhd.downloads-open>.search,.uhd.downloads-open>.views,.uhd.downloads-open>.filters,.uhd.downloads-open>.notice,.uhd.downloads-open>.setup,.uhd.downloads-open>.results,.uhd.downloads-open>.settings,.uhd.downloads-open>.status,.uhd.downloads-open>footer{display:none!important}
.uhd .download-mini{flex:0 1 auto;display:flex;align-items:center;gap:10px;width:100%;min-height:0;max-height:25%;overflow:auto;overscroll-behavior:contain;padding:10px 16px;border:0;border-top:1px solid var(--line);background:var(--soft);color:var(--text);text-align:left;cursor:pointer;font:inherit;font-size:13px}
.uhd .download-mini span{flex:1;min-width:0;align-self:flex-start;overflow-wrap:anywhere}
.uhd .download-mini progress{width:72px;flex:none;height:4px;appearance:none;border:0;border-radius:2px;background:var(--line2);overflow:hidden}
.uhd .download-mini progress::-webkit-progress-bar{background:var(--line2)}
.uhd .download-mini progress::-webkit-progress-value{background:var(--focus)}
.uhd .author-note{padding-top:10px;border-top:1px solid var(--line)}
.uhd button:disabled{opacity:.62;cursor:default}
.uhd :is(.client,.parties,.durgovde){overflow-wrap:anywhere;min-width:0}
.uhd a{color:var(--accent-text)}
.uhd :is(input,select,textarea):focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.uhd button,.uhd input,.uhd select,.uhd textarea{-webkit-tap-highlight-color:transparent}
/* Cam ve Yılbaşı temaları (data-tema): açık ve koyu kip ayrı simge bloğu yazar; kartlar ve menüler opaktır, zemin ve şerit temalıdır. */
.uhd[data-theme=light][data-tema=cam-berrak]{--navy-tx:#fff;--navy:#3b4cc0;--navy2:#2f3da3;--deep:#2b3590;--soft:#e6eaff;--bord:#a9b4ee;--focus:#4655d4;--accent-text:#3442b0;--muted:#586178;--amber:#9a3c06;
  --bg:#f2f4ff;--card:#fff;--line:#dce2f7;--line2:#c3cbeb;--tema-fon:linear-gradient(135deg,#e3eeff 0%,#e8e9ff 52%,#f3ebff 100%);
  --tema-serit:linear-gradient(90deg,#fff,#f3f1ff);--tema-serit-metin:#1d2939;--tema-serit-soluk:#4a5470;--tema-serit-hover:#e6eaff;--tema-serit-kenar:#dce2f7}
.uhd[data-theme=dark][data-tema=cam-berrak]{--navy-tx:#fff;--navy:#4a5ad8;--navy2:#3f4ec4;--deep:#3a48b8;--soft:#252f66;--bord:#6574d8;--focus:#a5b0ff;--accent-text:#aab6ff;--muted:#98a2b3;--amber:#f5b04c;
  --bg:#111832;--card:#1a2246;--line:#2a3463;--line2:#3a4682;--tema-fon:linear-gradient(160deg,#0f1838 0%,#151a44 55%,#1d1848 100%);
  --tema-serit:linear-gradient(90deg,#1a2350,#221d58);--tema-serit-metin:#eef1ff;--tema-serit-soluk:#b8c0ea;--tema-serit-hover:#2c3670;--tema-serit-kenar:#2a3463}
.uhd[data-theme=light][data-tema=cam-derin]{--navy-tx:#fff;--navy:#3e3ab8;--navy2:#322ea0;--deep:#2a2788;--soft:#e8e7fb;--bord:#aeaae8;--focus:#4c47d0;--accent-text:#3a35ad;--muted:#575f76;--amber:#9a3c06;
  --bg:#f1f2fb;--card:#fff;--line:#dcdff2;--line2:#c4c8e6;--tema-fon:linear-gradient(180deg,#e6e8fa 0%,#eef0fb 40%,#f4f4fb 100%);
  --tema-serit:linear-gradient(100deg,#141a66,#28208a 60%,#0d4170);--tema-serit-metin:#fff;--tema-serit-soluk:#c9ccf5;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#141a66}
.uhd[data-theme=dark][data-tema=cam-derin]{--navy-tx:#fff;--navy:#5450d8;--navy2:#4b46c8;--deep:#3d38b0;--soft:#22266a;--bord:#6e6ae0;--focus:#b0adff;--accent-text:#b8b5ff;--muted:#98a2b3;--amber:#f5b04c;
  --bg:#0c1036;--card:#161b52;--line:#262c6a;--line2:#363d86;--tema-fon:linear-gradient(160deg,#0c1252 0%,#141864 38%,#1c1660 66%,#082f4e 100%);
  --tema-serit:linear-gradient(100deg,#1d2380,#2c2496 60%,#0f4578);--tema-serit-metin:#fff;--tema-serit-soluk:#c9ccf5;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#262c6a}
.uhd[data-theme=light][data-tema=cam-renkli]{--navy-tx:#fff;--navy:#4b3fd0;--navy2:#3f33b8;--deep:#3a2fa8;--soft:#ece8ff;--bord:#b3a8f0;--focus:#5b4ae0;--accent-text:#4433b8;--muted:#565d75;--amber:#9a3c06;
  --bg:#f2f2ff;--card:#fff;--line:#dcdcf6;--line2:#c5c4ec;--tema-fon:radial-gradient(60% 60% at 0% 0%,#dbe6ff,transparent 70%),radial-gradient(60% 60% at 100% 30%,#eadcff,transparent 70%),radial-gradient(60% 60% at 70% 100%,#d6f3ef,transparent 70%),linear-gradient(#f3f3fd,#f3f3fd);
  --tema-serit:linear-gradient(90deg,#1d2a9a,#4a22a0 55%,#0e6670);--tema-serit-metin:#fff;--tema-serit-soluk:#d8d4f5;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#4a22a0}
.uhd[data-theme=dark][data-tema=cam-renkli]{--navy-tx:#fff;--navy:#5f4ae0;--navy2:#5a46d0;--deep:#4636b8;--soft:#2a2368;--bord:#7d6af0;--focus:#c0b4ff;--accent-text:#c3b8ff;--muted:#98a2b3;--amber:#f5b04c;
  --bg:#12122e;--card:#1c1c44;--line:#2d2d63;--line2:#3e3e80;--tema-fon:radial-gradient(60% 60% at 0% 0%,#1b2a66,transparent 70%),radial-gradient(60% 60% at 100% 30%,#2e1a5e,transparent 70%),radial-gradient(60% 60% at 70% 100%,#0c3238,transparent 70%),linear-gradient(#12122e,#12122e);
  --tema-serit:linear-gradient(90deg,#1d2a9a,#4a22a0 55%,#0e6670);--tema-serit-metin:#fff;--tema-serit-soluk:#d8d4f5;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#4a22a0}
.uhd[data-theme=light][data-tema=yilbasi]{--navy-tx:#fff;--navy:#b3262d;--navy2:#921d23;--deep:#8a1a20;--soft:#fbe9ea;--bord:#e3a4a8;--focus:#b3262d;--accent-text:#9b1c24;--muted:#566175;--amber:#9a3c06;
  --bg:#f2f6fa;--card:#fff;--line:#dbe4ee;--line2:#c3d0de;--tema-fon:linear-gradient(180deg,#e4edf6,#f1f5fa);
  --tema-serit:linear-gradient(90deg,#07152e,#0b1d3e 60%,#10264c);--tema-serit-metin:#fff;--tema-serit-soluk:#c7d3e6;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#b3262d}
.uhd[data-theme=dark][data-tema=yilbasi]{--navy-tx:#fff;--navy:#c0323a;--navy2:#a82a31;--deep:#9b232a;--soft:#3a1a22;--bord:#c2565c;--focus:#ff9aa0;--accent-text:#ff9fa5;--muted:#98a2b3;--amber:#f5b04c;
  --bg:#0b1628;--card:#13223a;--line:#22344f;--line2:#31476a;--tema-fon:linear-gradient(180deg,#0b1628,#0e1c33);
  --tema-serit:linear-gradient(90deg,#050f22,#081830 60%,#0c2040);--tema-serit-metin:#fff;--tema-serit-soluk:#c7d3e6;--tema-serit-hover:#ffffff26;--tema-serit-kenar:#c0323a}
.uhd[data-tema]:not([data-tema=lite]){background:var(--tema-fon),var(--bg)}
.uhd[data-tema]:not([data-tema=lite])>header{background:var(--tema-serit);color:var(--tema-serit-metin);box-shadow:inset 0 -2px 0 var(--tema-serit-kenar)}
.uhd[data-tema]:not([data-tema=lite])>header :is(.ib,.x,strong small){color:var(--tema-serit-soluk)}
.uhd[data-tema]:not([data-tema=lite])>header .brand-mark{color:var(--tema-serit-metin)}
.uhd[data-tema]:not([data-tema=lite])>header :is(.ib:hover,.x:hover){background:var(--tema-serit-hover);color:var(--tema-serit-metin)}
.uhd[data-tema]:not([data-tema=lite])>header .ib.on{background:var(--tema-serit-hover);color:var(--tema-serit-metin)}
.uhd[data-tema]:not([data-tema=lite])>header .privacy-btn[aria-pressed=true]{background:var(--soft);color:var(--accent-text)}
.uhd[data-tema]:not([data-tema=lite])>header .panel-pin[aria-pressed=false]:not(:hover){color:var(--tema-serit-soluk)}
.uhd[data-tema]:not([data-tema=lite])>header :focus-visible{outline-color:var(--tema-serit-metin)}
@media(forced-colors:active){.uhd[data-tema]:not([data-tema=lite]),.uhd[data-tema]:not([data-tema=lite])>header{background:Canvas!important;color:CanvasText!important}.uhd[data-tema]:not([data-tema=lite])>header :is(.ib.on,.privacy-btn[aria-pressed=true]){background:Highlight!important;color:HighlightText!important}}
@media(prefers-reduced-motion:reduce){.uhd *{transition:none!important;scroll-behavior:auto!important}}
.uhd[data-tema=lite] *{transition:none!important;scroll-behavior:auto!important}
@media(forced-colors:active){.uhd :is(.desk-btn[aria-pressed=true],.star-btn[aria-pressed=true],.privacy-btn[aria-pressed=true],.case-tag[aria-pressed=true],.chip.on,.view.on,.settings-toggle.on,.ib.on,.note-format[aria-pressed="true"],.ti-kart[aria-pressed=true]){background:Highlight!important;border-color:Highlight!important;color:HighlightText!important}.uhd .item.sel{outline:2px solid Highlight!important}}
@container (max-width:600px){.uhd header strong small,.uhd .view.ftoggle .lbl{display:none}.uhd .views{gap:4px;padding-inline:12px}.uhd .view:not(.ftoggle){gap:4px;padding-inline:6px}.uhd .view:not(.ftoggle) small{padding:0;background:none}}
@container (max-width:540px){.uhd .downloads-toggle .lbl{display:none}.uhd .downloads-toggle{padding:6px 9px}}
@container (max-width:500px){.uhd .view-tabs{padding-inline-end:16px;mask-image:linear-gradient(90deg,#000 calc(100% - 18px),transparent)}}
@container (max-width:431px){.uhd .btn.sm.settings-toggle{font-size:0;gap:0;min-width:34px;padding:5px 8px}}
@container (max-width:400px){
  .uhd .results{padding:10px}.uhd .ib{width:30px}
  .uhd .settings .field{flex-direction:column;align-items:stretch;gap:4px;margin:10px 0}.uhd .settings .field select{width:100%;max-width:100%}
  .uhd .notice{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}.uhd .notice>span{grid-column:1}.uhd .notice button:not(.dismiss){grid-column:1;justify-self:start}.uhd .notice .dismiss{grid-column:2;grid-row:1}
}
@container (max-width:400px){.uhd .q{padding-right:64px;font-size:14.5px}.uhd header{padding-inline:12px 8px;gap:4px}}
@container (max-width:350px){.uhd header strong{flex:none;width:1px;height:1px;margin-right:auto;clip-path:inset(50%)}}
@container (max-width:360px){.uhd .x{width:30px}.uhd .view{gap:4px;padding-inline:6px}}
`;

  // Basit çizgi simgeleri (24×24, stroke).
  const ICONS = {
    star: '<path d="m12 3 2.9 5.9 6.5 1-4.7 4.6 1.1 6.5L12 18l-5.8 3 1.1-6.5-4.7-4.6 6.5-1Z"/>',
    tag: '<path d="M3 3h9l10 10-9 9L3 12Z"/><circle cx="8" cy="8" r="1"/>',
    people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 5 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6"/>',
    bell: '<path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3ZM10 21h4"/>',
    search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    hide: '<path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 4.2A10 10 0 0 1 12 4c7 0 10 8 10 8a17 17 0 0 1-3.2 4.3"/><path d="M6.6 6.6C3.8 8.4 2 12 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/>',
    eye: '<path d="M2 12s3-8 10-8 10 8 10 8-3 8-10 8S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    // UYAP’ta (dışarıda) aç: çerçeveden çıkan ok. Göz simgesi yalnız gizleme düğmesinde (üstü çizili) kullanılır.
    external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M18 15l-6-6-6 6"/>',
    sync: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    gear: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    theme: '<path d="M21 12.8A9 9 0 0 1 11.2 3 9 9 0 1 0 21 12.8Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>',
    filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    more: '<circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/>'
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  // Legaluga işareti, legaluga.com üst çubuğundaki çizimin aynısı. Rengi bulunduğu yerden alır.
  function brandLogo() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'brand-mark');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M7 4.5v13h10.5"/><path d="M7 11l7-4"/>
      </g>
      <g fill="currentColor">
        <circle cx="7" cy="4.5" r="2"/><circle cx="14" cy="7" r="2"/><circle cx="17.5" cy="17.5" r="2"/>
      </g>`;
    return svg;
  }

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  }

  // Dosya ekranı ile banka/tebligat cevabı aynı okuyucuyu kullanır. Kaynak da alanlar da yalnız metin düğümleridir.
  function xmlOnizleme(doc, gecerli) {
    const kap = el('div', { class: 'docview', tabindex: '0', 'aria-label': 'XML evrakı' });
    const durum = el('span', { class: 'docbilgi', role: 'status' }, 'XML hazırlanıyor…');
    const gecis = el('button', { type: 'button', hidden: true });
    const metin = el('pre', { class: 'bank-reply-text' });
    const bar = el('div', { class: 'docbar' }, durum, gecis);
    kap.replaceChildren(bar, metin);
    async function oku() {
      const okuyucu = globalThis.DurusmaPaketiMetin, sinir = 2 * 1024 * 1024;
      const kesik = doc.blob.size > sinir;
      const veri = new Uint8Array(await doc.blob.slice(0, sinir).arrayBuffer());
      if (!gecerli()) return;
      const mime = doc.blob.type || doc.type;
      const kaynak = okuyucu.coz(veri, mime);
      if (!kaynak.trim()) throw new Error('XML boş');
      let alanlar = '';
      // Yarım bir belgeye alan modeli uygulanmaz. Çok yoğun veya eksik yapıda kaynak metni her zaman erişilebilir.
      let etiket = 0;
      if (!kesik) {
        for (let i = kaynak.indexOf('<'); i >= 0 && etiket <= 20000; i = kaynak.indexOf('<', i + 1)) etiket++;
      }
      if (!kesik && etiket <= 20000) {
        try {
          const { model, uyarilar } = okuyucu.model(veri, { mime, tur: 'xml' });
          if (uyarilar.length === 1) alanlar = model.bolumler[0].map(p =>
            '  '.repeat(p.sol / 12) + p.parcalar.map(y => y.yazi).join('')).join('\n');
        } catch { /* boş ya da bozuk yapı: kaynak metni */ }
      }
      let ham = !alanlar;
      const goster = () => {
        durum.replaceChildren(kesik ? 'XML · Yalnızca ilk bölüm gösteriliyor. Tamamı için evrakı indirin.' : ham ? 'XML kaynağı' : 'XML alanları');
        metin.replaceChildren(ham ? kaynak : alanlar);
        gecis.replaceChildren(ham ? 'Alanları göster' : 'XML kaynağını göster');
        kap.scrollTop = 0;
      };
      if (alanlar) {
        gecis.hidden = false;
        gecis.addEventListener('click', () => { ham = !ham; goster(); });
      }
      goster();
    }
    oku().catch(() => { if (gecerli()) durum.replaceChildren('XML metni okunamadı. Özgün evrakı indirebilirsiniz.'); });
    return kap;
  }

  function highlight(text, toks) {
    text = text == null ? '' : String(text);
    const frag = document.createDocumentFragment();
    if (!toks.length || !text) { frag.append(text); return frag; }
    const n = norm(text);
    const marks = new Uint8Array(text.length);
    for (const t of toks) {
      for (let i = n.indexOf(t); i !== -1; i = n.indexOf(t, i + t.length)) marks.fill(1, i, i + t.length);
    }
    for (let i = 0; i < text.length;) {
      let j = i;
      while (j < text.length && marks[j] === marks[i]) j++;
      const part = text.slice(i, j);
      frag.append(marks[i] ? el('mark', null, part) : part);
      i = j;
    }
    return frag;
  }

  function fmtAgo(ts) {
    const m = Math.floor((Date.now() - ts) / 60000);
    if (m < 1) return 'az önce';
    if (m < 60) return `${m} dk önce`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} saat önce`;
    const d = Math.floor(h / 24);
    return d === 1 ? 'dün' : `${d} gün önce`;
  }

  // Ayarlar → Bildirimler: UYAP kapalıyken günlük hatırlatma. Ayar hesaba bağlı kendi anahtarındadır (uhdPrefs'te değil); bildirimi
  // service worker gösterir (gunluk-hatirlatma.js). Kutu her işlemden sonra depodaki değere döner; başka yerden değişen ayarı
  // mountUI'nin depo dinleyicisi yansıtır.
  function gunlukHatirlatmaKutusu(setNotice) {
    const AYAR = 'uhdHatirlatmaAyar', kutu = el('input', { type: 'checkbox', 'data-hatirlatma': 'acik' });
    const tazele = async () => {
      /** @type {Record<string, any>} */
      const v = await chrome.storage.local.get(AYAR);
      kutu.checked = v[AYAR]?.acik === true;
      kutu.disabled = false;
    };
    const izinAl = async () => {
      const yanit = await chrome.runtime.sendMessage({ type: 'uhd-hatirlatma-izin' });
      if (typeof yanit?.ok !== 'boolean') throw new Error('Bildirim izni iletisi yanıtlanmadı.');
      return yanit.ok;
    };
    async function degistir(acik) {
      // Chrome izin penceresini yalnız tıklama sürerken açar: ileti, hiçbir bekleme olmadan ilk iş olarak gider.
      if (acik && !(await izinAl())) return setNotice('Chrome bildirim izni verilmedi. Günlük hatırlatma kapalı kaldı.', 'warn');
      await chrome.storage.local.set({ [AYAR]: { acik } });
      return setNotice(acik ? 'Günlük hatırlatma açıldı. Birazdan bir deneme bildirimi görmelisiniz. Görmezseniz bilgisayarınızın bildirim ayarlarında Chrome’a izin verin.'
        : 'Günlük hatırlatma kapatıldı.');
    }
    kutu.disabled = true;
    kutu.addEventListener('change', async () => {
      const acik = kutu.checked;
      kutu.disabled = true;
      await degistir(acik).catch(() => setNotice('Günlük hatırlatma ayarı değiştirilemedi. Tekrar deneyin.', 'err'));
      await tazele().catch(() => { kutu.checked = !acik; kutu.disabled = false; });
    });
    tazele().catch(() => setNotice('Günlük hatırlatma ayarı okunamadı. Ayarları yeniden açın.', 'err'));
    return el('label', { class: 'check' }, kutu, el('div', null, el('div', null, 'UYAP kapalıyken günlük hatırlatma'),
      el('div', { class: 'hint' }, 'Chrome açıkken her UYAP hesabı için günde en çok bir bildirim gösterir: günü gelen not sayısı, yarınki duruşma sayısı ve duruşma listesinin kaç gün önce güncellendiği. '
        + 'Ad, dosya numarası ve not metni yazılmaz; UYAP’a istek gönderilmez. Bu bilgisayarda son girilen UYAP hesabının kayıtları kullanılır ve oturum kapalıyken de görünür; ortak bilgisayarda açmayın. '
        + 'Yalnız ertesi gün sayılır; cuma günleri pazartesinin duruşmaları da sayılır. Yukarıda kapattığınız hatırlatmalar sayılmaz. Bildirim gelmemesi duruşma olmadığı anlamına gelmez.')));
  }

  function mountUI(container, opts) {
    // Kipler: 'page' UYAP sayfasındaki panel (tam çalışma yüzeyi); 'popup' UYAP dışında araç çubuğundan açılan hızlı bakış
    // (ara, aç; duruşma ve yeni evrak özeti paneli açar); 'options' ayrı sekmedeki Ayarlar sayfası.
    const quick = opts.mode === 'popup';
    const optionsPage = opts.mode === 'options';
    const guncelleYeri = quick || optionsPage ? 'UYAP’taki paneldeki Güncelle’ye' : 'Güncelle’ye';
    const input = el('input', { type: 'search', class: 'q', placeholder: 'Ad, soyad, dosya no, mahkeme veya not yazınız', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Dosya ara' });
    const btnQClear = el('button', { class: 'sbtn clear', title: 'Aramayı temizle', 'aria-label': 'Aramayı temizle', hidden: true }, icon('x'));
    const btnHelp = el('button', { class: 'sbtn help', title: 'Nerede aranır?', 'aria-label': 'Nerede aranır?' }, icon('help'));
    const views = el('nav', { class: 'views', 'aria-label': 'Görünümler' });
    const live = el('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    const btnPrivacy = el('button', { class: 'ib privacy-btn', hidden: true, 'aria-label': 'Liste gizliliği' });
    const privacyHint = el('div', { class: 'privacy-hint' }, 'Listede adlar, notlar ve arama gizli. UYAP ve diğer ekranlar görünür.');
    const btnTheme = el('button', { class: 'ib', title: 'Temayı değiştir', 'aria-label': 'Temayı değiştir' }, icon('theme'));
    const filters = el('div', { class: 'filters' });
    const notice = el('div', { class: 'notice', hidden: true, role: 'status', 'aria-live': 'polite' });
    const list = el('div', { class: 'results', role: 'region', 'aria-label': 'Dosya sonuçları' });
    const settings = el('div', { class: 'settings', hidden: true });
    const setup = el('div', { class: 'setup', hidden: true, 'aria-label': 'İlk kurulum' });
    const barFill = el('i');
    const bar = el('div', { class: 'bar', hidden: true, role: 'progressbar', 'aria-label': 'Dosya güncelleme', 'aria-valuemin': '0', 'aria-valuemax': '100' }, barFill);
    const status = el('div', { class: 'status', hidden: true }, bar);
    const statusText = el('div', { class: 'stx' });
    // Sabit adres. UYAP sekmesini, dosya bilgisini veya aramayı aktarma.
    const evrakHazirla = optionsPage ? null : el('a', { class: 'btn sm evrak-hazirla',
      href: 'https://legaluga.com/avukat-araclari/uyap-evrak-hazirlama', target: '_blank', rel: 'noopener noreferrer',
      title: 'PDF ve görsellerden ek listesi oluşturun. Legaluga yeni sekmede açılır.' }, 'Evrak hazırla', icon('external'));
    const btnUpdate = el('button', { class: 'btn sm primary' }, icon('sync'), el('span', null, 'Güncelle'));
    const btnStop = el('button', { class: 'btn sm danger', hidden: true }, icon('stop'), el('span', null, 'Durdur'));
    const btnSettings = el('button', { class: 'btn sm settings-toggle', title: 'Ayarlar', 'aria-label': 'Ayarlar', 'aria-expanded': 'false' }, icon('gear'), 'Ayarlar');
    const hasDownloads = opts.mode === 'page' && opts.downloads && globalThis.UHDBulkPanel;
    const downloadCount = el('span', { class: 'dl-n', 'aria-hidden': 'true' }, '↓');
    const btnDownloads = hasDownloads ? el('button', { class: 'btn sm downloads-toggle', title: 'İndirmeleri göster', 'aria-label': 'İndirmeleri göster', 'aria-expanded': 'false' },
      downloadCount, el('span', { class: 'lbl' }, 'İndirmeler')) : null;
    const downloadArea = hasDownloads ? el('div', { class: 'download-area', hidden: true }) : null;
    const downloadText = el('span');
    const downloadProgress = el('progress', { max: 100, value: 0, 'aria-label': 'Diske kaydedilen evraklar' });
    const downloadMini = hasDownloads ? el('button', { class: 'download-mini', type: 'button', hidden: true, title: 'İndirmeleri göster' }, downloadText, downloadProgress) : null;
    const root = el('div', { class: 'uhd ' + (opts.mode || ''), lang: 'tr' },
      el('header', null, brandLogo(), el('strong', { title: BRAND.name }, BRAND.short, ' ', el('small', null, BRAND.name.slice(BRAND.short.length).trim())), btnPrivacy, btnTheme, btnDownloads, btnSettings,
        opts.onClose ? el('button', { class: 'x', title: 'Kapat', 'aria-label': 'Paneli kapat', onclick: opts.onClose }, '×') : null),
      el('div', { class: 'search', hidden: optionsPage }, icon('search'), input, btnQClear, btnHelp),
      views, filters, notice, setup, privacyHint, list, settings, downloadArea, live, downloadMini, status,
      el('footer', { hidden: optionsPage }, statusText, evrakHazirla, btnStop, btnUpdate));
    if (optionsPage) { btnSettings.hidden = true; list.hidden = true; views.hidden = true; filters.hidden = true; }
    if (quick) {
      btnSettings.removeAttribute('aria-expanded');   // Ayarlar ayrı sekmede açılır
      btnSettings.title = 'Ayarlar (yeni sekmede)';
      views.setAttribute('aria-label', 'Özet');
    }
    // Uzantı sayfasında stil belgeye CSSOM ile bağlanır (CSP satır içi <style>'a izin vermez); UYAP panelinin gölge
    // kökünde <style> öğesiyle gelir.
    const css = CSS + (hasDownloads ? globalThis.UHDBulkPanel.CSS : '');
    container.append(...(globalThis.UHD.belgeStili(container, css) ? [] : [el('style', null, css)]), root);
    function showDownloads(on = true) {
      if (!hasDownloads) return;
      if (on && typeof closeCardMenu === 'function') closeCardMenu();
      downloadArea.hidden = !on;
      root.classList.toggle('downloads-open', on);
      btnDownloads.classList.toggle('on', on);
      btnDownloads.setAttribute('aria-expanded', String(on));
      guncelleBasligi();
      if (on) downloadArea.querySelector('h3')?.focus();
      else btnDownloads.focus();
    }
    if (hasDownloads) {
      downloadArea.append(el('button', { type: 'button', class: 'btn sm download-back', onclick: () => showDownloads(false) }, '‹ Dosyalara dön'));
      globalThis.UHDBulkPanel.mount(downloadArea, { manager: opts.downloads, openFile: opts.openDownload, showPart: opts.showDownloadPart });
      downloadArea.append(el('p', { class: 'hint' }, 'Parçalı indirmede dosya penceresini ve paneli kapatabilirsiniz. UYAP sayfası yenilenirse indirme yeniden bağlanır; kaydedilmiş ZIP parçaları tekrar indirilmez. Sekme kapanır ya da UYAP çökerse indirme “Yarım kaldı” olur; açık herhangi bir UYAP sekmesinde buradan “Kaldığı yerden devam et”e basabilirsiniz. Tek ZIP indirmesi de dosya penceresi kapalıyken sürer ve tamamlanınca iner; UYAP sekmesi kapanır ya da sayfa yenilenirse durur, o ana dek alınan evraklar kaydedilmez ve indirmeyi baştan başlatmanız gerekir.'));
      btnDownloads.addEventListener('click', () => showDownloads(downloadArea.hidden));
      downloadMini.addEventListener('click', () => showDownloads());
      // Parçalı indirmede işlenen hedef “İNDİRİLEMEDİ” notlarını da sayar; diske kaydedilen yalnız inen belgelerdir.
      const sayi = n => n.toLocaleString('tr-TR');
      const miniSayim = (state, fetched, saved, total) => state.kind === 'zip' ? `${sayi(fetched)}/${sayi(total)} alındı`
        : `${sayi(fetched)}/${sayi(total)} işlendi · ${sayi(saved - Math.min(Number.isSafeInteger(state.skipped) ? state.skipped : 0, saved))} diske kaydedildi`;
      opts.downloads.subscribe(states => {
        const active = states.filter(state => !state.yarim && (['running', 'queued'].includes(state.status) || state.status === 'paused' && state.phase !== 'idle' && !state.persistentPending));
        const state = active.find(entry => entry.status === 'running') || active[0];
        downloadMini.hidden = !state;
        downloadCount.textContent = active.length ? `↓ ${active.length}` : '↓';
        btnDownloads.title = active.length ? `İndirmeler: ${active.length} sürüyor veya sırada` : 'İndirmeleri göster';
        if (!state) return;
        const saved = Math.min(state.saved || 0, state.total || 0), total = state.total || 0;
        const fetched = state.kind === 'zip' ? saved : Math.min(total, saved + (state.inPart || 0));   // alınan evrakla ilerler
        const phase = state.status === 'paused' ? 'Duraklatılıyor…' : { waiting: 'Sırada', fetching: 'Evraklar alınıyor', packing: 'ZIP hazırlanıyor', saving: 'ZIP diske kaydediliyor' }[state.phase] || 'İndiriliyor';
        downloadText.textContent = `${state.rec?.dosyaNo || 'Dosya'} · ${phase} · ${miniSayim(state, fetched, saved, total)}`;
        downloadProgress.value = total ? Math.floor(100 * fetched / total) : 0;
        downloadProgress.setAttribute('aria-label', 'Alınan evraklar');
      });
    }
    // Eklenti yenilendiğinde eski content script UYAP sekmesinde kalabilir.
    // Bu panelin depolama işlemlerini başlatmadan önce eski bağlamı durdur.
    const mountedRuntimeId = (() => { try { return chrome.runtime && chrome.runtime.id; } catch { return null; } })();
    if (opts.mode === 'page' && mountedRuntimeId) {
      const guardInvalidated = event => {
        let currentId;
        try { currentId = chrome.runtime && chrome.runtime.id; } catch { currentId = null; }
        if (currentId === mountedRuntimeId) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (opts.onInvalidated) opts.onInvalidated();
      };
      root.addEventListener('click', guardInvalidated, true);
      root.addEventListener('keydown', guardInvalidated, true);
    }

    let shortcut = '';
    const kisayolSatiri = el('span');
    const kisayolYaz = () => { kisayolSatiri.textContent = shortcut ? `Klavye kısayolu: ${shortcut}` : 'Klavye kısayolu atanmamış.'; };
    const kisayolOku = () => Promise.resolve().then(() => chrome.runtime.sendMessage({ type: 'uhd-shortcut' }))
      .then(r => { shortcut = (r && r.shortcut) || ''; kisayolYaz(); }).catch(() => {});
    kisayolOku();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kisayolOku(); });

    let records = [];
    let meta = {};
    let progress = null;
    let stopping = false;      // Durdur'a basıldı; iş, süren istekler bitince durur
    let notes = {};
    let recent = [];
    let prefs = {};
    let detected = '';
    let current = [];
    let sel = 0;
    let editing = null;        // notu düzenlenen kayıt
    let editingKart = null;    // düzenleyicinin açık olduğu duruşma kartı (Duruşmalarım'da bir dosyanın birden çok kartı olur)
    let openMenu = null;       // açık dosya seçenekleri menüsü ({ btn, menu, wrap, row })
    const noteDrafts = new Map();
    let manualNotice = false;
    let undoNotice = false;    // görünen bildirim “Geri al” taşıyor: bilgi amaçlı bildirim onun yerine geçmez
    let noticeImza = '', noticeEylem = null;   // görünen bildirimin imzası ve eylem düğmesinin çağıracağı en son eylem
    let goruldu = {};
    let gizli = {};            // aramada gösterilmeyecek dosyalar (uhdGizli): { key: { dosyaNo, birimAdi, at } }
    const allParties = new Set();// tüm tarafları gösterilen kartlar
    let pendingJob = null;     // yarıda kalmış güncelleme işi (uhdJob)
    let person = null;         // açık müvekkil kartı: { name }
    let personLimit = LIMIT;   // müvekkil kartında gösterilen dosya sayısı (ana listenin sayfasından ayrı)
    let filtersExpanded = false;
    const busy = new Map();    // açılmakta olan dosyalar: key → düğme yazısı ("Açılıyor · 2/4")
    let hearingRange = 'week';
    // Fare düğmesi basılıyken odağını yitiren not düzenleyicisi listeyi hemen yeniden çizmez: çizim tıklanan düğmeyi
    // koparır, tarayıcı click göndermez ve ilk tıklama yutulur. İş, düğme bırakılıp click işlendikten sonra yapılır.
    let basili = false, birakinca = null;
    function basiBitince(fn) {
      if (!basili) return fn();
      birakinca = fn;
    }
    function basiBitti() {
      basili = false;
      const fn = birakinca;
      birakinca = null;
      if (fn) setTimeout(fn, 0);
    }
    root.addEventListener('mousedown', () => { basili = true; }, true);
    // Bırakma olayı sayfaya ulaşmayabilir (sağ tık menüsü, pencerenin odağını yitirmesi); o durumda da basılı sayılmaz.
    // Yakalama aşamasında alanların blur'u da pencereden geçer; yalnız pencerenin kendi blur'u sayılır.
    for (const tur of ['mouseup', 'dragend', 'contextmenu', 'blur'])
      window.addEventListener(tur, e => { if (tur !== 'blur' || e.target === window) basiBitti(); }, true);
    let shownLimit = LIMIT;
    let loaded = false;
    let loadFailed = false;
    let dizinHatasi = false;   // kapalı açılan panelin ertelenen dizin okuması düştü (dizinOkunamadi)
    let prefsRevision = 0;
    let setupOpen = false;
    let onboarding = null;
    let setupScanNoticeId = null;
    // İzlenen kurulum taraması bildirimi taramanın başladığını gösterdi mi: bitince kendiliğinden kapanır.
    let setupScanBasladi = false;
    const dismissedNotices = new Set();
    let kendiDurusma = null, masaustuDurusma = null;   // uhdDurusmalar ve uhdMasaustuDurusma: { at, gun, list }
    let durusmaMeta = null;    // ikisinin birleşimi (common.js durusmaBirlestir)
    let durusmaByKey = new Map(); // kayıt key → yaklaşan duruşmalar (sıralı)
    let cakismalar = new Map();   // duruşma kimliği → çakıştığı duruşmalar (common.js durusmaCakismalari)
    let yeniMap = new Map();   // kayıt key → en yeni görülmemiş evrakın onay zamanı
    let evrakTracked = false;  // en az bir dosyanın evrakları tarandı mı (evrakAt; görülen evrak izi dizinde değil)
    const filter = { durum: 'all', tur: [], turPinned: true, onlyClient: false, onlyNew: false, onlyNote: false, onlyDurusma: false, cbsIl: '', cbsBirim: '', cbsIzin: '' };

    // Tema: ayar "auto" ise sistemin açık/koyu tercihine uyar.
    const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const TEMA = {
      auto: { ad: 'Sistemle aynı', simge: 'auto', sonraki: 'light', gecis: 'Sistemin temasına dön' },
      light: { ad: 'Açık', simge: 'sun', sonraki: 'dark', gecis: 'Açık temaya geç' },
      dark: { ad: 'Koyu', simge: 'theme', sonraki: 'auto', gecis: 'Koyu temaya geç' }
    };
    const temaAyari = () => (TEMA[prefs.tema] ? prefs.tema : 'auto');
    function applyTheme() {
      const t = temaAyari();
      root.dataset.theme = t === 'auto' ? (darkMq && darkMq.matches ? 'dark' : 'light') : t;
      ekTemaUygula(root, prefs.anaSayfaTema);
      const label = `Tema: ${TEMA[t].ad}. ${TEMA[TEMA[t].sonraki].gecis}`;
      btnTheme.title = label;
      btnTheme.setAttribute('aria-label', label);
      btnTheme.replaceChildren(icon(TEMA[t].simge));
    }
    if (darkMq && darkMq.addEventListener) darkMq.addEventListener('change', applyTheme);
    applyTheme();

    const pref = (k, d) => (prefs[k] === undefined ? d : prefs[k]);
    const cakismaTaramaAcik = () => pref('cakismaTarama', false) === true;
    // Çakışma kontrolü kullanıcıya tek anahtardır: açmak bildirimi de açar. Eski "bildirme" seçimi (cakismaBildirim:
    // false) okunmaya devam eder; kullanıcı kontrolü kendisi yeniden açana kadar bildirim gelmez.
    const cakismaSessiz = () => cakismaTaramaAcik() && pref('cakismaBildirim', true) === false;
    const cakismaYamasi = acik => (acik ? { cakismaTarama: true, cakismaBildirim: true } : { cakismaTarama: false });
    // k bir nesneyse birden çok tercih tek yazmada kaydedilir.
    async function setPref(k, v) {
      const yama = k && typeof k === 'object' ? k : { [k]: v };
      if (globalThis.UHDStorage) { prefs = await UHDStorage.patchPrefs(yama); return; }
      const { uhdPrefs } = await chrome.storage.local.get('uhdPrefs');
      const next = { .../** @type {Record<string, any>} */ (uhdPrefs || {}), ...yama };
      await chrome.storage.local.set({ uhdPrefs: next });
      prefs = next;
    }
    // Ayar denetimleri tercihi bununla yazar: kayıt reddedilirse denetim geri alınır, kullanıcı hatayı görür.
    // Eklenti güncellenince eski paneldeki kayıt "context invalidated" ile düşer; bu hata yutulmaz ki sayfadaki
    // unhandledrejection işleyicisi paneli durdurup “Yenile”yi göstersin. Kullanıcıya yanlış “kaydedilemedi” gösterilmez.
    const baglamGitti = error => /context invalidated|Extension context/i.test(String(error?.message || error));
    async function tercihYaz(yama, geriAl, ileti = 'Tercih kaydedilemedi. Tekrar deneyin.') {
      try { await setPref(yama); return true; }
      catch (error) { if (baglamGitti(error)) throw error; if (geriAl) geriAl(); setNotice(ileti, 'err'); return false; }
    }

    function syncSetup() {
      if (!loaded || loadFailed || !globalThis.UHD.mountOnboarding) return false;
      const required = globalThis.UHD.kurulumGerekli(prefs, meta);
      if (required && !setupOpen) {
        setupOpen = true;
        setup.hidden = false;
        settings.hidden = true;
        list.hidden = true;
        views.hidden = true;
        filters.hidden = true;
        root.querySelector('.search').hidden = true;
        root.querySelector('footer').hidden = true;
        btnSettings.hidden = true;
        btnTheme.hidden = true;
        // Sihirbaz yazılmamış seçimi yeni kurulum varsayılanıyla (kapalı) kaydeder. Daha önce taramış kullanıcıda yazılmamış seçim
        // taramadaki geçerli değeriyle verilir; yoksa kurulumu yeniden açmak savcılık taramasını ve evrak takibini kapatırdı.
        const eskiKurulum = records.length > 0 || Number(meta.updatedAt) > 0;
        onboarding = globalThis.UHD.mountOnboarding(setup, {
          prefs: { ...prefs, savcilik: prefs.savcilik || (eskiKurulum ? 'otomatik' : undefined), evrakTakip: evrakTakipAcik(prefs, records) },
          hasFiles: records.length > 0,
          onConnection: request => opts.onSetupConnection
            ? opts.onSetupConnection(request) : chrome.runtime.sendMessage({ type: 'uhd-setup-connection', ...request }),
          onOpenUyap: () => opts.onSetupOpenUyap
            ? opts.onSetupOpenUyap() : chrome.runtime.sendMessage({ type: 'uhd-setup-open' }),
          onComplete: async (saved, startScan) => {
            const completingPrefsRevision = prefsRevision;
            let completedPrefs = saved;
            let scan, scanStateRead = false;
            if (startScan) {
              scan = opts.onSetupScan ? await opts.onSetupScan(saved)
                : await chrome.runtime.sendMessage({ type: 'uhd-setup-scan' });
              if (!scan?.ok) throw new Error('Kurulum taraması kabul edilmedi');
              const previousJob = pendingJob, previousProgress = progress;
              try {
                const statePrefsRevision = prefsRevision;
                const latest = /** @type {Record<string, any>} */ (await chrome.storage.local.get(['uhdJob', 'uhdProgress', 'uhdPrefs']));
                scanStateRead = true;
                if (pendingJob === previousJob) pendingJob = latest.uhdJob || null;
                if (progress === previousProgress) progress = latest.uhdProgress || null;
                if (prefsRevision === statePrefsRevision && latest.uhdPrefs?.kurulumTamamlandi === true) completedPrefs = latest.uhdPrefs;
              } catch { /* İstek kabul edildi; durum okumasının hatası ikinci bir tarama başlatmaz. */ }
            }
            if (prefsRevision === completingPrefsRevision) prefs = completedPrefs;
            onboarding?.destroy?.();
            onboarding = null;
            syncSetup();
            applyTheme();
            if (optionsPage) openSettings(); else render();
            renderStatus();
            const waiting = pendingJob?.setupPending && !pendingJob.stop && (!scan?.id || scan.id === pendingJob.id);
            if (scan?.pending && (waiting || (!scanStateRead && !pendingJob && !running() && !progress?.endedAt))) {
              setNotice(progress?.error ? progress.text : 'Ayarlarınız kaydedildi. UYAP bağlantısı bekleniyor; giriş yaptığınızda seçtiğiniz dosyalar otomatik taranacak.', progress?.error ? 'err' : '',
                { label: 'UYAP’ı aç', fn: () => opts.onSetupOpenUyap ? opts.onSetupOpenUyap() : chrome.runtime.sendMessage({ type: 'uhd-setup-open' }) });
              setupScanNoticeId = pendingJob?.id || scan.id;
              setupScanBasladi = false;
            } else if (startScan && !progress?.endedAt) {
              // Başlayan tarama bitene dek izlenir: “başlatıldı” bildirimi bitince kapanır, sonuç alt şeritte yazar.
              setNotice('Seçtiğiniz dosyaların taraması başlatıldı.');
              setupScanNoticeId = pendingJob?.id || scan?.id || null;
              setupScanBasladi = running();
            } else setNotice(startScan ? progress.text || 'Seçtiğiniz dosyaların taraması başlatıldı.' : 'Kurulum tamamlandı. Dosyalarınızı taramak istediğinizde Güncelle’ye basabilirsiniz.');
          }
        });
        onboarding.focus();
      } else if (!required && setupOpen && !onboarding?.isSaving?.()) {
        setupOpen = false;
        setup.hidden = true;
        onboarding?.destroy?.();
        setup.replaceChildren();
        onboarding = null;
        root.querySelector('.search').hidden = optionsPage;
        root.querySelector('footer').hidden = optionsPage;
        btnSettings.hidden = optionsPage;
        btnTheme.hidden = false;
        list.hidden = optionsPage;
        if (optionsPage) openSettings();
      }
      return setupOpen;
    }

    function syncSetupScanNotice() {
      if (!setupScanNoticeId) return;
      if (pendingJob?.id === setupScanNoticeId && pendingJob.setupPending && !pendingJob.stop) {
        if (progress?.error && progress.text) {
          const id = setupScanNoticeId;
          setNotice(progress.text, 'err', { label: 'UYAP’ı aç', fn: () => opts.onSetupOpenUyap ? opts.onSetupOpenUyap() : chrome.runtime.sendMessage({ type: 'uhd-setup-open' }) }, true);
          setupScanNoticeId = id;
        }
        return;
      }
      const id = setupScanNoticeId;
      if (running()) {
        setNotice('Seçtiğiniz dosyaların taraması başlatıldı.', '', null, true);
        setupScanNoticeId = id;
        setupScanBasladi = true;
        return;
      }
      // Başlamış tarama hatasız bittiyse bildirim kalkar; sonucu alt şerit söyler. Hata ya da iptal metni gösterilir.
      if (setupScanBasladi && !progress?.error) setNotice('');
      else setNotice(progress?.text || 'İlk tarama durumu güncellendi.', '', null, true);
    }

    const myNames = () => String(prefs.myName || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
    const myName = () => myNames().join(', ') || detected;
    const running = () => taramaCanli(progress, Date.now());

    function setIndex(ix) {
      records = (ix && ix.records) || [];
      meta = ix || {};
      dizinHatasi = false;
      detected = detectMyName(records);
      computeYeni();
    }

    function computeYeni() {
      yeniMap = new Map();
      evrakTracked = false;
      for (const r of records) {
        if (r.evrakAt || r.evrakSeen) evrakTracked = true;
        const u = unseenEvrak(r, goruldu);
        if (!u.length) continue;
        yeniMap.set(r.key, Math.max(...u.map(y => trDateTs(y.onay))) || 1);
      }
    }
    function yeniEvrakAdedi(dosyalar) { return dosyalar.reduce((n, r) => n + unseenEvrak(r, goruldu).length, 0); }

    // Taramanın dizin yazıları dizini değil yalnız sürümünü duyurur (uhdIndexRev); öteki dizin yazıları değeriyle yayınlanır,
    // değeri okumak büyük dizini kopyalatır. Görünmeyen panel (gizli sekme ya da kapalı panel) hiçbirinde okumaz, dizini bayat
    // sayar; görünür panel duyuruda dizini tek okumayla alır. Panel gösterilince (refreshStatus) ya da sekme görünür olunca
    // bayat dizin tek okumayla alınıp bir kez çizilir; bayat dizinle iş yapılmaz.
    let dizinBayat = false;
    let dizinSurum = 0;        // her dizin olayında artar: araya giren olay süren okumanın eski sonucunu geçersiz kılar
    let dizinDegerSurum = 0;   // yalnız değer taşıyan dizin olayında artar: ilk yükleme sürüm duyurusuyla geçersizleşmez (ilkDizin)
    let dizinOkuma = null;
    const gorunmuyor = () => document.hidden || !!(opts.isVisible && !opts.isVisible());
    // change yoksa olay sürüm duyurusudur. İlk yükleme sürerken gelen duyuru dizini bayatlatmaz: depo, duyurudan eski
    // yanıtı kendisi yeniden okur.
    function dizinDegisti(change) {
      dizinSurum++;
      if (!change) {
        dizinBayat = dizinBayat || loaded;
        if (!gorunmuyor()) dizinTazele();
        return false;
      }
      dizinDegerSurum++;
      dizinBayat = gorunmuyor();
      if (!dizinBayat) setIndex(change.newValue);
      return !dizinBayat;
    }
    function dizinTazele() {
      if (!dizinBayat || !loaded) return Promise.resolve();
      if (dizinOkuma) return dizinOkuma;
      const surum = dizinSurum;
      dizinOkuma = chrome.storage.local.get('uhdIndex').then(v => {
        dizinOkuma = null;
        // Araya olay girdi: görünür panel bayat dizini yeniden okur; görünmeyen panel okumaz, sonraki gösterime bırakır.
        // O durumda bekleyen işler (markSeen, showView) eldeki dizinle sürer; görünüm sonraki gösterimde tazelenir.
        if (surum !== dizinSurum) return dizinBayat && !gorunmuyor() ? dizinTazele() : undefined;
        dizinBayat = false;
        setIndex(v.uhdIndex);
        renderFilters();
        if (!editing && settings.hidden) render({ yalnizDizin: true, sekmeler: false });
        if (!settings.hidden) refreshSettings();
        renderStatus();
        autoNotice();
      }, error => {
        // Okunamayan dizin bayat kalır, sonraki gösterimde yeniden okunur. Bağlam gittiyse hata yutulmaz: sayfadaki
        // unhandledrejection işleyicisi paneli durdurup “Yenile”yi gösterir.
        dizinOkuma = null;
        if (baglamGitti(error)) throw error;
        dizinOkunamadi();
      });
      return dizinOkuma;
    }
    const dizinTazeyken = fn => (dizinBayat ? dizinTazele().then(fn) : fn());
    // Panel ya da sekme görünür olunca bayat dizin tazelenir; tazeyse doluluğu (değiştiyse) sorulur.
    function gorununce() { if (gorunmuyor()) return; gunDenetle(); if (dizinBayat) dizinTazele(); else dizinDolulugunuSor(); }
    document.addEventListener('visibilitychange', gorununce);

    // Açık kalan sekmede gün dönünce “Bugün” ve “Yarın” dünkü duruşmaları göstermesin: görünen panel eldeki verilerle yeniden
    // çizilir, hiçbir şey okunmaz ya da istenmez. Düzenlenen not ve açık ayarlar bozulmaz; liste onlar kapanınca çizilir.
    let cizimGunu = todayIso(), listeBekliyor = false;
    function gunDenetle() {
      if (!loaded || gorunmuyor()) return;
      const gun = todayIso();
      if (gun !== cizimGunu) {
        cizimGunu = gun; listeBekliyor = true;
        computeDurusma(); renderFilters(); autoNotice();
      }
      if (listeBekliyor && !editing && settings.hidden) { listeBekliyor = false; render(); }
    }

    // ------------------------------------------------ bildirim

    // yineleneBilir: kendiliğinden çağrı (autoNotice, kurulum taraması bildirimi). Kullanıcı eylemi (setNotice) false verir.
    function showNotice(text, kind, action, noticeKey, yineleneBilir = true) {
      // Kendiliğinden gelen bildirimin aynısı yeniden istenirse (depolama değişimiyle yinelenen autoNotice, kurulum taraması
      // hatası) yuvaya dokunulmaz: ekran okuyucu aynı uyarıyı yeniden okumaz. Eylem düğmesi en son verilen işlevi çağırır.
      // Kullanıcının yinelediği eylemin aynı hatası yuvayı yeniden yazar: ikinci denemenin de düştüğü okunur.
      const imza = JSON.stringify([text, kind === 'err', action?.label, !!action?.undo, noticeKey]);
      if (yineleneBilir && text && !notice.hidden && imza === noticeImza && !(noticeKey && dismissedNotices.has(noticeKey))) { noticeEylem = action; return; }
      noticeImza = imza; noticeEylem = action;
      notice.replaceChildren();
      undoNotice = false;
      if (!text || (noticeKey && dismissedNotices.has(noticeKey))) { notice.hidden = true; return; }
      undoNotice = !!(action && action.undo);
      notice.className = 'notice' + (kind === 'err' ? ' err' : '');
      // Hata ekran okuyucuda araya girer; bilgi bildirimi sırasını bekler. Rol, metin yuvaya girmeden önce ayarlanır.
      notice.setAttribute('role', kind === 'err' ? 'alert' : 'status');
      notice.setAttribute('aria-live', kind === 'err' ? 'assertive' : 'polite');
      notice.append(el('span', null, text));
      if (action) notice.append(el('button', { onclick: e => noticeEylem.fn(e) }, action.label));
      const dismiss = el('button', { class: 'dismiss', title: 'Bildirimi kapat', 'aria-label': 'Bildirimi kapat' }, '×');
      dismiss.addEventListener('click', () => {
        if (noticeKey) dismissedNotices.add(noticeKey);
        manualNotice = false;
        undoNotice = false;
        setupScanNoticeId = null;
        notice.hidden = true;
        input.focus();
      });
      notice.append(dismiss);
      notice.hidden = false;
    }

    function setNotice(text, kind, action, kendiliginden = false) {
      setupScanNoticeId = null;
      manualNotice = !!text;
      if (text) showNotice(text, kind, action, undefined, kendiliginden);
      else autoNotice();
    }

    // Bilgi amaçlı ya da kendiliğinden çıkan bildirim: “Geri al” sunan bildirimin yerine geçmez. Kullanıcı o bildirimi
    // kapatınca, geri alınca ya da başka bir işlem yapınca (setNotice) yuva yeniden açılır.
    function infoNotice(text, kind, action) {
      if (undoNotice) return false;
      setNotice(text, kind, action);
      return true;
    }

    // Dizin tek depolama iletisinin sınırına (32 MiB) yaklaşınca uyarılır: aşılırsa tarama yazısı reddedilir, panelin ilk
    // okuması da açılamayabilir. Doluluğu SW şifreli kayıttan bilir (indexMeta; tarama dizini evrak iziyle aynı iletide yazdığı
    // için ikisinin toplamı); panel yalnız görünürken ve dizin değişince sorar.
    const DIZIN_UYARI_ORANI = 0.8;
    let dizinDolulugu = 0, dolulukDizini = null;
    function dizinDolulugunuSor() {
      if (!loaded || meta === dolulukDizini || gorunmuyor() || !globalThis.UHDStorage?.indexMeta) return;
      const sorulan = dolulukDizini = meta;
      UHDStorage.indexMeta().then(ozet => {
        if (dolulukDizini !== sorulan) return;
        dizinDolulugu = ozet ? ozet.size / ozet.limit : 0;
        autoNotice();
      }, () => { if (dolulukDizini === sorulan) dolulukDizini = null; });
    }

    // "Bugün 2 duruşmanız var; ilki 10:30, 2026/22 …". UYAP her duruşmanın saatini bildirmez: "ilki" saati belli ilk duruşmadır,
    // saati belirtilmeyenler ayrıca söylenir.
    function yakinDurusmaMetni(gun, liste) {
      const ilk = liste.find(d => durusmaSaati(d)), saatsiz = liste.filter(d => !durusmaSaati(d)).length, ad = d => `${d.dosyaNo} ${d.birimAdi}`;
      const bas = `${gun} ${liste.length} duruşmanız var`;
      if (ilk) return `${bas}; ilki ${ilk.saat}, ${ad(ilk)}.` + (saatsiz ? ` ${saatsiz} duruşmanın saati belirtilmemiş.` : '');
      return `${bas}: ${ad(liste[0])}` + (liste.length > 1 ? ` ve ${liste.length - 1} duruşma daha. Saatleri` : '. Saati') + ' UYAP’ta teyit edin.';
    }

    function autoNotice() {
      if (manualNotice) return;
      // Hızlı bakışta duruşma ve yeni evrak üstteki özet satırında, son güncelleme alt şeritte görünür.
      if (quick || optionsPage) return showNotice('');
      if (filter.onlyDurusma || filter.onlyNew || filter.onlyNote || person || !settings.hidden) return showNotice('');
      dizinDolulugunuSor();
      // Kapatılan uyarı doluluk sonraki %5 basamağına çıkana dek yeniden çıkmaz ve sıradaki bildirimleri gizlemez.
      const yuzde = Math.floor(dizinDolulugu * 100), tavanKey = 'dizinTavan:' + Math.floor(yuzde / 5);
      if (dizinDolulugu >= DIZIN_UYARI_ORANI && !dismissedNotices.has(tavanKey)) {
        return showNotice(`Dosya listeniz yerel depolama sınırına yaklaştı (%${yuzde} dolu). Sınır aşılırsa güncelleme kaydedilemez ve liste açılamayabilir; kayıtlı bilgiler silinmez. Bir yedek almanız önerilir.`,
          'err', { label: 'Yedek al', fn: exportBackup }, tavanKey);
      }
      // Duruşma çakışması: kapatılınca aynı çakışmalar için yeniden çıkmaz; yeni çakışma eklenirse yeniden çıkar.
      const cakisan = upcomingDurusmalar(durusmaMeta && durusmaMeta.list).filter(d => cakismalar.has(d.id));
      const cakKey = 'cakisma:' + cakisan.map(d => d.id).join(',');
      if (cakismaTaramaAcik() && pref('cakismaBildirim', true) && records.length && cakisan.length && !dismissedNotices.has(cakKey)) {
        const ilk = cakisan[0], c = cakismalar.get(ilk.id)[0];
        const n = daysLeft(ilk.tarih);
        const gun = n === 0 ? 'bugün' : n === 1 ? 'yarın' : fmtIso(ilk.tarih, true);
        const text = `Duruşma çakışması: ${gun} ${ilk.saat} ${cleanBirim(ilk.birimAdi)} ile ${c.d.saat} ${cleanBirim(c.d.birimAdi)} (${cakismaAraligi(c)}).`
          + (cakisan.length > 2 ? ` Toplam ${fmtNum(cakisan.length)} duruşma çakışıyor.` : '');
        return showNotice(text, '', { label: 'Göster', fn: () => showDurusmalar('cakisma') }, cakKey);
      }
      // Yakın duruşma: kapatılınca o gün yeniden çıkmaz ve sıradaki bildirimleri gizlemez.
      const yakinDur = upcomingDurusmalar(durusmaMeta && durusmaMeta.list).filter(d => daysLeft(d.tarih) <= 1 && !durusmaYapilmaz(d));
      const durKey = 'hearings:' + todayIso();
      if (pref('durusmaBildirim', true) && records.length && yakinDur.length && !filter.onlyDurusma && !dismissedNotices.has(durKey)) {
        const bugun = yakinDur.filter(d => daysLeft(d.tarih) === 0);
        const text = bugun.length ? yakinDurusmaMetni('Bugün', bugun) : yakinDurusmaMetni('Yarın', yakinDur);
        return showNotice(text, '', { label: 'Göster', fn: () => showDurusmalar() }, durKey);
      }
      // Not hatırlatması: günü gelen ya da geçen notlar yalnız sayıyla bildirilir; kapatılınca o gün yeniden çıkmaz.
      const notGunu = todayIso(), notKey = 'noteRemind:' + notGunu;
      const gelenNot = pref('notHatirlatma', true) && !dismissedNotices.has(notKey)
        ? globalThis.UHD.noteRemindDue(notes, notGunu, records.filter(r => !gizli[r.key]).map(r => r.key)) : 0;
      if (gelenNot) return showNotice(`${fmtNum(gelenNot)} dosya notunun hatırlatma günü geldi.`, '', { label: 'Göster', fn: () => showView('notes', { hatirlatma: true }) }, notKey);
      const update = { label: 'Güncelle', fn: () => { setNotice(''); opts.onUpdate(false); } };
      if (!records.length || running()) return showNotice('');
      // Taraf yenileme ve güncelleme hatırlatması da kapatılınca sıradaki bildirimi gizlemez.
      const oldParties = records.filter(r => r.taraflar && r.tarafV !== TARAF_V).length, partiesKey = 'parties:' + oldParties;
      if (oldParties && !dismissedNotices.has(partiesKey)) return showNotice(`Müvekkil ve vekil bilgisi için bir kez Güncelle’ye basın (${fmtNum(oldParties)} dosyanın tarafları yenilenecek).`, '', update, partiesKey);
      // tamamAt: son biten güncelleme. updatedAt yarıda bırakılan güncellemede de ilerler; tamamAt'siz eski dizinde o kullanılır.
      const son = meta.tamamAt || meta.updatedAt, days = son ? Math.floor((Date.now() - son) / 86400000) : 0, updateKey = 'update:' + son;
      if (days >= REMIND_DAYS && !dismissedNotices.has(updateKey)) return showNotice(`Son güncelleme ${days} gün önce yapıldı. Yeni dosyalar için güncellemeniz önerilir.`, '', update, updateKey);
      // Gizlenen dosyalar Yeni evrak listesinde görünmez; bildirim de saymaz ki “Göster” boş liste açmasın.
      const yeniler = records.filter(r => !gizli[r.key] && yeniMap.has(r.key));
      if (yeniler.length && !filter.onlyNew) {
        const adet = yeniEvrakAdedi(yeniler);
        return showNotice(`${fmtNum(yeniler.length)} dosyada ${fmtNum(adet)} yeni evrak var.`, '', {
          label: 'Göster', fn: () => showView('new', { hatirlatma: true })
        }, 'new:' + adet);
      }
      showNotice('');
    }

    // Çalışma alanı arama ve sabit filtrelerin durumunu değiştirmez.
    const caseTags = { acil: 'Acil', odeme: 'Ödeme bekleniyor', istinaf: 'İstinaf', bilirkisi: 'Bilirkişi bekleniyor', takip: 'Takip' };
    const marked = (key, id) => {
      const values = prefs.dosyaIsaretleri?.[key];
      return Array.isArray(values) && values.includes(id);
    };
    const masked = () => prefs.listeGizli === true;
    let desk = '', tagEditor = '', clientLimit = LIMIT;
    function syncPrivacy() {
      const on = masked();
      root.classList.toggle('masked', on);
      btnPrivacy.setAttribute('aria-pressed', String(on));
      btnPrivacy.title = on ? 'Listede adları ve notları göster' : 'Listede aramayı, kişi adlarını ve notları maskele';
      btnPrivacy.replaceChildren(icon(on ? 'hide' : 'eye'));
      if (on) {
        person = null;
        editing = null;
        if (desk === 'clients') desk = '';
      }
    }
    btnPrivacy.addEventListener('click', async () => {
      btnPrivacy.disabled = true;
      try {
        if (await tercihYaz({ listeGizli: !masked() })) {
          syncPrivacy();
          render();
        }
      } finally { btnPrivacy.disabled = false; }
    });

    function markButton(r, id, label) {
      const star = id === 'star', on = marked(r.key, id);
      const title = star ? (on ? 'Favorilerden çıkar' : 'Favorilere ekle') : label;
      const b = el('button', { type: 'button', class: star ? 'ib star-btn' : 'case-tag ' + id, title,
        'aria-pressed': String(on), 'aria-label': title, 'data-focus': id, 'data-tag': id }, star ? icon('star') : label);
      b.addEventListener('click', async e => {
        e.stopPropagation();
        if (b.hasAttribute('aria-busy')) return;
        b.setAttribute('aria-busy', 'true');
        try { await UHDStorage.markFile(r.key, id, !on); }
        catch (err) {
          if (baglamGitti(err)) throw err;
          setNotice('Dosya işareti kaydedilemedi. Tekrar deneyin.', 'err');
        } finally { b.removeAttribute('aria-busy'); }
      });
      return b;
    }
    function fileTools(r) {
      const open = tagEditor === r.key;
      const toggle = el('button', { type: 'button', class: 'ib tag-btn', title: 'Etiketleri düzenle',
        'aria-label': 'Etiketleri düzenle', 'aria-expanded': String(open), 'data-focus': 'tags' }, icon('tag'));
      toggle.addEventListener('click', e => {
        e.stopPropagation();
        tagEditor = open ? '' : r.key;
        render();
      });
      return [markButton(r, 'star', ''), toggle];
    }
    function fileTags(r) {
      const open = tagEditor === r.key;
      const entries = Object.entries(caseTags).filter(([id]) => open || marked(r.key, id));
      if (!entries.length) return null;
      return el('div', { class: 'case-tags', role: 'group', 'aria-label': 'Dosya etiketleri' },
        entries.map(([id, label]) => open ? markButton(r, id, label) : el('span', { class: 'case-tag ' + id }, label)));
    }
    function changeDesk(id) {
      desk = id;
      person = null;
      editing = null;
      tagEditor = '';
      sel = 0; shownLimit = clientLimit = LIMIT;
      render();
      list.scrollTop = 0;
      (list.querySelector('[data-desk="' + id + '"]') || input).focus();
    }
    function deskButton(id, label, symbol, n) {
      const on = desk === id || (id === 'tags' && Object.hasOwn(caseTags, desk));
      return el('button', { type: 'button', class: 'desk-btn', 'data-desk': id, 'data-focus': 'desk-' + id,
        'aria-pressed': String(on), onclick: () => changeDesk(desk === id ? '' : id) },
      symbol ? icon(symbol) : null, label, n ? el('b', null, fmtNum(n)) : null);
    }
    function deskData() {
      const today = todayIso();
      const visible = Object.keys(gizli).length ? records.filter(r => !gizli[r.key]) : records;
      const fav = prefs.dosyaIsaretleri ? visible.filter(r => marked(r.key, 'star')) : [];
      const due = !Object.keys(notes).length ? [] : visible.filter(r => {
        const date = notes[r.key] && globalThis.UHD.noteRemind(notes[r.key]);
        return date && date <= today;
      });
      return { visible, fav, due };
    }
    function deskHome(keys, { visible, fav, due }) {
      const nav = el('div', { class: 'desk-nav', role: 'group', 'aria-label': 'Çalışma alanı' },
        deskButton('star', 'Favoriler', 'star', fav.length), deskButton('tags', 'Etiketler', 'tag'),
        masked() ? null : deskButton('clients', 'Müvekkiller', 'people'),
        deskButton('due', 'Hatırlatma', 'bell', due.length));
      list.append(nav);
      if (!desk) return;
      list.append(el('div', { class: 'section sarmal' }, el('b', null, 'Tüm görünür dosyalar'),
        el('button', { class: 'btn sm', onclick: () => changeDesk('') }, icon('back'), 'Geri')));
      if (desk === 'clients') { clientDirectory(visible, keys); return; }
      let rows = fav, empty = 'Favorilere eklemek için dosya kartındaki yıldıza basın.';
      if (desk === 'due') {
        rows = due.sort((a, b) => globalThis.UHD.noteRemind(notes[a.key]).localeCompare(globalThis.UHD.noteRemind(notes[b.key])));
        empty = 'Bugün veya daha önceye ait hatırlatma yok.';
      } else if (desk !== 'star') {
        const groups = Object.entries(caseTags).map(([id, label]) => ({ id, label, files: visible.filter(r => marked(r.key, id)) }));
        list.append(el('div', { class: 'desk-tags' }, groups.map(g => deskButton(g.id, g.label, null, g.files.length))));
        rows = groups.find(g => g.id === desk)?.files || visible.filter(r => Object.keys(caseTags).some(id => marked(r.key, id)));
        empty = 'Dosya kartındaki etiket simgesine basarak bir veya birden çok etiket seçin.';
      }
      if (!rows.length) list.append(el('div', { class: 'empty' }, empty));
      current = rows.slice(0, shownLimit);
      if (sel >= current.length) sel = 0;
      current.forEach((r, i) => list.append(item(r, i, [], keys)));
      say(fmtNum(rows.length) + ' dosya.');
      if (rows.length > current.length) list.append(el('button', { class: 'btn load-more', 'data-focus': 'desk-more',
        onclick: () => { shownLimit += LIMIT; render(); } }, 'Daha fazla göster'));
    }
    function clientDirectory(visible, keys) {
      const people = new Map();
      for (const r of visible) {
        for (const p of r.taraflar || []) {
          const key = nameKey(p.adi);
          if (!key || !isClient(p, keys)) continue;
          if (!people.has(key)) people.set(key, { name: p.adi, files: new Set() });
          people.get(key).files.add(r.key);
        }
      }
      const sorted = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
      list.append(el('div', { class: 'section' }, sorted.length
        ? 'Aynı adla kayıtlı farklı kişiler birlikte görünebilir.'
        : 'Müvekkil bulunamadı. Ayarlar’daki vekil adınızı ve taraf bilgilerini kontrol edin.'));
      for (const { name, files } of sorted.slice(0, clientLimit)) {
        list.append(el('button', { class: 'client-entry', onclick: () => openPerson(name) },
          el('strong', null, trTitle(name)), el('span', null, fmtNum(files.size) + ' dosya')));
      }
      if (sorted.length > clientLimit) list.append(el('button', { class: 'btn load-more', 'data-focus': 'client-more',
        onclick: () => { clientLimit += LIMIT; render(); } }, 'Daha fazla göster'));
    }

    // ------------------------------------------------ filtreler
    const CHIPS = [
      { group: 'durum', v: 'acik', label: 'Açık' },
      { group: 'durum', v: 'kapali', label: 'Kapalı' },
      { group: 'tur', v: '0', label: 'Ceza' },
      { group: 'tur', v: '1', label: 'Hukuk' },
      { group: 'tur', v: '2', label: 'İcra' },
      { group: 'tur', v: '3', label: 'Savcılık', title: 'Cumhuriyet başsavcılıklarındaki soruşturma dosyaları' },
      { group: 'tur', v: 'other', label: 'Diğer', title: 'İdari Yargı, Satış Memurluğu, Arabuluculuk, Tazminat Komisyonu' },
      { group: 'onlyClient', v: true, label: 'Yalnız müvekkillerim', title: 'Yalnızca müvekkil adlarında ara', cls: 'client' }
    ];
    // Seçili yargı türleri her zaman uygulanır. Sabitle açıksa seçim saklanır (sonraki açılışta ve öteki pencerede geçerli);
    // kapalıysa yalnız bu açılışta kalır, depoya boş seçim yazılır.
    const hasTurFilter = () => filter.tur.length > 0;
    const cbsOnly = () => filter.tur.length === 1 && filter.tur[0] === '3';
    let turWriteQueue = Promise.resolve(), pendingTurWrites = 0, turFilterRevision = 0;
    let kayitliTur;   // depodaki seçim: hesap değişince oturumluk değişiklik kalkar, bu geri gelir
    function saveTurFilter() {
      const value = filter.turPinned ? { tur: [...filter.tur], pinned: true } : { tur: [], pinned: false };
      kayitliTur = value;
      pendingTurWrites++;
      turWriteQueue = turWriteQueue.then(() => chrome.storage.local.set({ uhdTurFilter: value }))
        .catch(() => setNotice('Yargı türü seçimi kaydedilemedi. Tekrar deneyin.', 'err'))
        .finally(() => { pendingTurWrites--; });
      return turWriteQueue;
    }
    function readTurFilter(value) {
      kayitliTur = value;
      const allowed = CHIPS.filter(c => c.group === 'tur').map(c => c.v);
      // Sabitle kapalıyken saklanan seçim (önceki sürümler yazıyordu) açılışta uygulanmaz.
      filter.tur = value?.pinned === false ? [] : [...new Set((Array.isArray(value?.tur) ? value.tur : []).filter(t => allowed.includes(t)))];
      filter.turPinned = value?.pinned !== false;
      if (cbsOnly()) filter.onlyClient = false;
    }
    // Açılıştan sonra gelen sabitlenmemiş değer (yayın, geri/ileri tazelemesi) yalnız sabitlemeyi kapatır; bellekteki
    // oturumluk seçim silinmez.
    function turFilterAl(value, sonradan) {
      if (sonradan && value?.pinned === false) { kayitliTur = value; filter.turPinned = false; } else readTurFilter(value);
    }
    const viewName = () => filter.onlyDurusma ? 'hearings' : filter.onlyNew ? 'new' : filter.onlyNote ? 'notes' : 'files';
    const activeFilterCount = () => (filter.durum !== 'all' ? 1 : 0) + filter.tur.length + (filter.onlyClient ? 1 : 0)
      + (cbsOnly() ? (filter.cbsIl ? 1 : 0) + (filter.cbsBirim ? 1 : 0) + (filter.cbsIzin && filter.cbsIzin !== 'all' ? 1 : 0) : 0);
    const dosyaFiltreyeUyar = (r, mk) => passFilter(r, filter) && (!filter.onlyClient || (r.taraflar || []).some(p => isClient(p, mk)));
    // Seçili filtrelerin listeden düşürdüğü, gizlenmemiş dosyalardan sorulanlar; bildirim ve şerit bunları da sayar.
    function filtreninGizledigi(sorulan) {
      if (!activeFilterCount()) return [];
      const mk = filter.onlyClient ? myKeys(myName()) : [];
      return records.filter(r => sorulan(r.key) && !gizli[r.key] && !dosyaFiltreyeUyar(r, mk)).map(r => r.key);
    }
    function clearFilters(kaydet = true) {
      filter.durum = 'all'; filter.tur = []; filter.onlyClient = false;
      filter.cbsIl = ''; filter.cbsBirim = ''; filter.cbsIzin = '';
      if (kaydet) {
        filter.turPinned = true;
        saveTurFilter();
      }
      shownLimit = LIMIT;
    }
    function switchView(name) {
      desk = ''; tagEditor = '';
      person = null;
      editing = null;
      filter.onlyDurusma = name === 'hearings';
      filter.onlyNew = name === 'new';
      filter.onlyNote = name === 'notes';
      sel = 0; shownLimit = LIMIT;
      if (!settings.hidden) closeSettings();
      renderFilters(); render(); autoNotice();
      list.scrollTop = 0;
    }
    // Hızlı bakışın özet satırı: bugünkü (yoksa bu haftaki) duruşmalar ve yeni evraklı dosyalar. Basınca UYAP'taki panel
    // o görünümde açılır.
    let ozetTur = [];   // hızlı bakış: paneldeki sabit yargı türü seçimi (liste için değil, yalnız sayım için)
    function renderOzet() {
      views.replaceChildren();
      if (!records.length && !durusmaMeta) return;
      const dur = upcomingDurusmalar(durusmaMeta && durusmaMeta.list).filter(d => !durusmaYapilmaz(d));
      const bugun = dur.filter(d => daysLeft(d.tarih) === 0).length;
      const hafta = dur.filter(d => daysLeft(d.tarih) < 7).length;
      const yeniDosya = records.filter(r => !gizli[r.key] && yeniMap.has(r.key) && passFilter(r, { ...filter, tur: ozetTur })).length;
      const chip = (text, view, title) => {
        const b = el('button', { class: 'view ozet', 'data-view': view, title }, text);
        b.addEventListener('click', () => opts.onView(view));
        return b;
      };
      if (hafta) views.append(bugun ? chip(`Bugün ${fmtNum(bugun)} duruşma`, 'hearings-today', 'Bugünkü duruşmaları UYAP’taki panelde aç')
        : chip(`7 günde ${fmtNum(hafta)} duruşma`, 'hearings', 'Önümüzdeki 7 günün duruşmalarını UYAP’taki panelde aç'));
      const cakisan = dur.filter(d => cakismalar.has(d.id)).length;
      if (cakisan) views.append(chip(`${fmtNum(cakisan)} duruşma çakışıyor`, 'hearings-cakisma', 'Çakışan duruşmaları UYAP’taki panelde aç'));
      if (yeniDosya) views.append(chip(`${fmtNum(yeniDosya)} dosyada yeni evrak`, 'new', 'Yeni evrakları UYAP’taki panelde aç'));
    }
    function renderViews() {
      if (quick) return renderOzet();
      views.replaceChildren();
      const tabs = el('div', { class: 'view-tabs' });
      views.append(tabs);
      const active = viewName();
      // Sayaçlar listenin gösterdiğini sayar: gizlenen dosyalar hariç ve seçili filtrelerle; duruşmalar seçili aralıkta.
      const mk = filter.onlyClient ? myKeys(myName()) : [];
      const gorunur = records.filter(r => !gizli[r.key] && dosyaFiltreyeUyar(r, mk));
      const yaklasan = upcomingDurusmalar(durusmaMeta && durusmaMeta.list);
      const secilen = durusmaAralikta(yaklasan, hearingRange);
      for (const [name, title, total] of [
        ['files', 'Dosyalarım', gorunur.length],
        ['hearings', 'Duruşmalarım', secilen.length],
        ['new', 'Yeni evrak', gorunur.filter(r => yeniMap.has(r.key)).length],
        ['notes', 'Notlu', gorunur.filter(r => notes[r.key]).length]
      ]) {
        const b = el('button', { class: 'view' + (name === active ? ' on' : ''), 'aria-pressed': String(name === active), 'data-view': name },
          title, total ? el('small', { 'aria-label': name === 'hearings' ? durusmaSayisi(secilen) : fmtNum(total) + ' kayıt' }, fmtNum(total)) : null);
        b.addEventListener('click', () => {
          switchView(name);
          views.querySelector(`[data-view="${name}"]`).focus();
        });
        tabs.append(b);
      }
      // Filtreler sekme satırının sağında: seçili filtre sayısı rozette. Filtre yokken ayrı satır kaplamaz.
      if (active !== 'hearings' && records.length && !desk) {
        const n = activeFilterCount();
        const ft = el('button', { class: 'view ftoggle', 'data-view': 'filtreler', 'aria-expanded': String(filtersExpanded),
          title: n ? `Filtreler (${n} seçili)` : 'Filtreler', 'aria-label': n ? `Filtreler, ${n} seçili` : 'Filtreler' },
          icon('filter'), el('span', { class: 'lbl' }, 'Filtreler'), n ? el('small', null, fmtNum(n)) : null);
        ft.addEventListener('click', () => {
          filtersExpanded = !filtersExpanded;
          renderFilters();
          views.querySelector('[data-view="filtreler"]').focus();
        });
        views.append(ft);
      }
      tabs.querySelector(`[data-view="${active}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });   // dar panelde şerit kayar; seçili sekme görünür kalsın
      input.placeholder = active === 'hearings' ? 'Duruşmalarda kişi, dosya veya mahkeme ara'
        : cbsOnly() ? 'Soruşturma no, başsavcılık veya not ara' : 'Ad, dosya no, mahkeme veya not ara';
      input.setAttribute('aria-label', active === 'hearings' ? 'Duruşmalarda ara' : 'Dosyalarda ara');
    }
    function renderCbsFilters() {
      const cbs = records.filter(r => r.yargiTuru === CBS.kod && !gizli[r.key]);
      const iller = new Map(), birimler = new Map();
      for (const r of cbs) {
        if (r.ilKodu) iller.set(String(r.ilKodu), ilAdi(r.ilAdi || ILLER[Number(r.ilKodu) - 1] || `İl ${r.ilKodu}`));
      }
      if (filter.cbsIl && !iller.has(filter.cbsIl)) filter.cbsIl = '';
      for (const r of cbs) if (r.birimTuru2 && (!filter.cbsIl || String(r.ilKodu) === filter.cbsIl)) birimler.set(r.birimTuru2, cleanBirim(r.birimTuruAdi || r.birimAdi));
      if (filter.cbsBirim && !birimler.has(filter.cbsBirim)) filter.cbsBirim = '';
      const secim = (key, label, allLabel, entries) => {
        const filterSelect = el('select', { class: 'sort', 'aria-label': label, 'data-filter': key },
          el('option', { value: '' }, allLabel),
          [...entries].sort((a, b) => a[1].localeCompare(b[1], 'tr')).map(([value, text]) => el('option', { value }, text)));
        filterSelect.value = filter[key] || '';
        filterSelect.addEventListener('change', () => {
          filter[key] = filterSelect.value;
          if (key === 'cbsIl') filter.cbsBirim = '';
          sel = 0; shownLimit = LIMIT;
          renderFilters(); render(); list.scrollTop = 0;
          filters.querySelector(`[data-filter="${key}"]`)?.focus();
        });
        return el('label', null, label, filterSelect);
      };
      const izin = new Map([['izinli', 'İnceleme izni var'], ['bekliyor', 'İnceleme izni yok']]);
      const box = el('div', { class: 'cbs-filters', role: 'group', 'aria-label': 'Savcılık dosyalarını daralt' },
        secim('cbsIl', 'İl', 'Tüm iller', iller),
        secim('cbsBirim', 'Başsavcılık', 'Tüm başsavcılıklar', birimler),
        secim('cbsIzin', 'Evrak inceleme izni', 'Tüm izin durumları', izin),
        el('div', { class: 'hint' }, 'Soruşturma numarasını yukarıya yazın (ör. 2026/123). Listede bulamadığınız il için Ayarlar → Savcılık dosyaları bölümünden il ekleyip Güncelle’ye basın.'));
      filters.append(box);
    }
    function renderFilters() {
      renderViews();
      filters.replaceChildren();
      if (filter.onlyDurusma) return;
      const selected = c => c.group === 'tur' ? filter.tur.includes(c.v) : filter[c.group] === c.v;
      const active = CHIPS.filter(selected);
      // Filtre yokken ve kapalıyken satır çizilmez (düğmesi sekme satırında); seçili filtre varsa özeti görünür.
      if (!filtersExpanded && !active.length) return;
      const top = el('div', { class: 'filter-top' },
        el('span', { class: 'filter-summary', title: active.map(c => c.label).join(' · ') }, active.length ? 'Filtre: ' + active.map(c => c.label).join(' · ') : 'Filtre seçilmedi'));
      if (filter.tur.length) {
        const pin = el('input', { type: 'checkbox', 'data-filter': 'tur:pin', 'aria-label': 'Seçilen yargı türlerini sabitle' });
        pin.checked = filter.turPinned;
        pin.addEventListener('change', () => {
          filter.turPinned = pin.checked;
          saveTurFilter(); sel = 0; shownLimit = LIMIT;
          renderFilters(); render(); list.scrollTop = 0;
          filters.querySelector('[data-filter="tur:pin"]').focus();
        });
        top.append(el('label', { class: 'filter-pin', title: 'Seçilen yargı türlerini sonraki açılışlarda da uygula' }, pin, 'Sabitle'));
      }
      if (active.length || filter.tur.length) {
        const reset = el('button', { class: 'btn sm', title: 'Seçili filtrelerin hepsini kaldırır' }, 'Filtreleri kaldır');
        reset.addEventListener('click', () => { clearFilters(); sel = 0; renderFilters(); render(); (filters.querySelector('button') || input).focus(); });
        top.append(reset);
      }
      filters.append(top);
      if (cbsOnly()) renderCbsFilters();
      if (!filtersExpanded) return;
      const body = el('div', { class: 'filter-body' });
      for (const [group, label] of [['durum', 'Durum'], ['tur', 'Yargı'], ['onlyClient', 'Taraf']]) {
        const row = el('div', { class: 'frow', role: 'group', 'aria-label': label }, el('span', { class: 'lbl' }, label));
        if (group === 'tur') {
          const all = el('button', { class: 'chip' + (!filter.tur.length ? ' on' : ''), 'aria-pressed': String(!filter.tur.length), 'data-filter': 'tur:all', title: 'Tüm yargı türlerinde ara' }, 'Tümü');
          all.addEventListener('click', () => {
            filter.tur = []; saveTurFilter(); sel = 0; shownLimit = LIMIT;
            renderFilters(); render(); list.scrollTop = 0;
            filters.querySelector('[data-filter="tur:all"]').focus();
          });
          row.append(all);
        }
        for (const c of CHIPS.filter(chip => chip.group === group)) {
          const on = selected(c);
          const b = el('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-filter': c.group + ':' + c.v, title: c.title || null }, c.label);
          if (c.group === 'onlyClient' && cbsOnly()) { b.disabled = true; b.title = 'UYAP savcılık dosyalarında taraf bilgisi vermiyor.'; }
          b.addEventListener('click', () => {
            if (c.group === 'onlyClient' && !on && !myKeys(myName()).length) {
              return setNotice('Müvekkilleri ayırmak için Ayarlar’dan vekil adınızı ekleyin.', '', { label: 'Ayarlar', fn: openSettings });
            }
            if (c.group === 'tur') {
              filter.tur = on ? filter.tur.filter(t => t !== c.v) : [...filter.tur, c.v];
              if (cbsOnly()) filter.onlyClient = false;
              saveTurFilter();
            }
            else filter[c.group] = on ? (c.group === 'onlyClient' ? false : 'all') : c.v;
            sel = 0; shownLimit = LIMIT;
            renderFilters(); render(); list.scrollTop = 0;
            filters.querySelector(`[data-filter="${c.group}:${c.v}"]`).focus();
          });
          row.append(b);
        }
        body.append(row);
      }
      filters.append(body);
    }

    // ------------------------------------------------ sonuç satırı

    // Taraf adı: tıklanınca o kişinin tüm dosyaları (müvekkil kartı) açılır. Adlar baş harfleri büyük gösterilir.
    function nameBtn(name, toks) {
      const b = el('button', { class: 'pname', title: `${trTitle(name)}: tüm dosyaları göster` }, highlight(trTitle(name), toks));
      b.addEventListener('click', e => { e.stopPropagation(); openPerson(name); });
      return b;
    }

    function partyLines(r, toks, keys) {
      const out = [];
      if (r.yargiTuru === CBS.kod) return [el('div', { class: 'parties' }, el('em', null, 'UYAP savcılık dosyalarında taraf bilgisi vermez'))];
      if (!r.taraflar) return [el('div', { class: 'parties' }, el('em', null, 'Taraf bilgisi henüz alınmadı'))];
      if (!r.taraflar.length) return [el('div', { class: 'parties' }, el('em', null, 'Taraf kaydı yok'))];
      const clients = r.taraflar.filter(p => isClient(p, keys));
      const others = r.taraflar.filter(p => !isClient(p, keys));
      if (clients.length) {
        const line = el('div', { class: 'client' }, 'Müvekkil: ');
        clients.forEach((p, i) => {
          if (i) line.append(', ');
          line.append(el('b', null, nameBtn(p.adi, toks)), p.rol ? ` (${p.rol})` : '');
        });
        out.push(line);
      }
      if (others.length) {
        const showAll = allParties.has(r.key);
        const box = el('div', { class: 'parties' + (showAll ? ' all' : '') });
        const groups = new Map();
        for (const p of others) {
          const k = p.rol || 'Taraf';
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push(p);
        }
        let first = true;
        for (const [rol, ps] of groups) {
          if (!first) box.append(' · ');
          first = false;
          box.append(el('span', { class: 'rol' }, rol + ': '));
          ps.forEach((p, i) => {
            if (i) box.append(', ');
            box.append(nameBtn(p.adi, toks));
            const vek = (p.vekil || [])
              .filter(v => !keys.some(m => nameKey(v).includes(m)))
              .map(v => trTitle(v.replace(/^av\.?\s+/i, '')));
            if (vek.length) box.append(el('span', { class: 'vek' }, ' (Av. ', highlight(vek.join(', '), toks), ')'));
          });
        }
        out.push(box);
      }
      if (allParties.has(r.key)) {
        const less = el('button', { class: 'pmore', 'data-focus': 'pmore', 'aria-expanded': 'true' }, 'Daha az göster');
        less.addEventListener('click', e => { e.stopPropagation(); allParties.delete(r.key); render(); });
        out.push(less);
      }
      return out;
    }

    // Kartta taraflar tek satırdır: müvekkiller ve aramanın eşleştiği karşı taraf (eşleşme yoksa ilk karşı taraf).
    // "+N" tüm tarafları ve vekilleri açar.
    function partyBlock(r, toks, keys) {
      if (masked()) return el('div', { class: 'masked-party' }, icon('hide'), 'Taraf bilgileri gizli');
      if (!r.taraflar || !r.taraflar.length || allParties.has(r.key)) return partyLines(r, toks, keys);
      const clients = r.taraflar.filter(p => isClient(p, keys));
      const others = r.taraflar.filter(p => !isClient(p, keys));
      const hit = p => toks.some(t => norm(p.adi).includes(t) || (p.vekil || []).some(v => norm(v).includes(t)));
      const shown = toks.length ? others.filter(hit) : [];
      if (!shown.length && others.length) shown.push(others[0]);
      const line = el('span', { class: 'pline' });
      if (clients.length) {
        line.append(el('span', { class: 'rol' }, 'Müvekkil: '));
        clients.forEach((p, i) => {
          if (i) line.append(', ');
          const b = nameBtn(p.adi, toks);
          b.classList.add('mv');
          if (p.rol) b.title = `${trTitle(p.adi)} (${p.rol}): tüm dosyaları göster`;
          line.append(b);
        });
      }
      shown.forEach((p, i) => {
        if (clients.length || i) line.append(' · ');
        line.append(el('span', { class: 'rol' }, `${p.rol || 'Taraf'}: `), nameBtn(p.adi, toks));
      });
      const rest = r.taraflar.length - clients.length - shown.length;
      const hasVekil = others.some(p => (p.vekil || []).some(v => !keys.some(m => nameKey(v).includes(m))));
      let more = null;
      if (rest > 0 || hasVekil) {
        more = el('button', { class: 'pmore', 'data-focus': 'pmore', 'aria-expanded': 'false', title: 'Tüm tarafları ve vekilleri göster' }, rest > 0 ? `+${fmtNum(rest)}` : 'Vekiller');
        more.addEventListener('click', e => { e.stopPropagation(); allParties.add(r.key); render(); });
      }
      return el('div', { class: 'prow' }, line, more);
    }

    // Notun hatırlatma tarihi: gün, kalan süre ve yakınlığa göre sınıf. Tarihi kullanıcı girer; süre hesabı yapılmaz.
    function remindLine(raw) {
      const gun = globalThis.UHD.noteRemind(raw);
      if (!gun) return null;
      const n = daysLeft(gun);
      return el('div', { class: 'note-remind-line' + (n < 0 ? ' past' : n === 0 ? ' today' : n <= 3 ? ' soon' : '') },
        'Hatırlatma: ', el('b', null, fmtIso(gun)), ' · ' + (n < 0 ? `${-n} gün geçti` : gunText(n)));
    }

    // Not düzenleyicisini kullanıcının seçtiği kartta açar. Düzenleyici aynı dosyanın öteki duruşma kartında açıksa taslağa yeni
    // yeri (hedef) yazılır; eski kartın ertelenen kapanışı onu kapatmaz.
    function notuAc(r, kart) {
      const acik = editing === r.key ? noteDrafts.get(r.key) : null;
      if (acik) acik.hedef = kart;
      editing = r.key;
      editingKart = kart;
    }

    // Kartta kayıtlı notun (ya da kaydedilmemiş taslağın) tıklanınca düzenleyici açan satırı.
    function notSatiri(r, toks, kart, draft) {
      const line = el('button', { class: 'note-line' + (filter.onlyNote ? ' full' : ''), 'data-focus': 'noteline', title: draft ? 'Kaydedilmemiş not · düzenlemek için tıklayın' : 'Kişisel not · düzenlemek için tıklayın' }, ...globalThis.UHD.noteDisplay(draft ? draft.text : notes[r.key], text => highlight(text, toks)));
      line.addEventListener('click', e => { e.stopPropagation(); notuAc(r, kart); render(); });
      const hatirlat = remindLine(draft ? draft.text : notes[r.key]);
      return draft || hatirlat ? el('div', null, line, hatirlat, draft ? el('div', { class: 'note-status err' }, 'Kaydedilmedi') : null) : line;
    }

    // Kart ve dosya ekranı aynı notu kullanır; taslaklar yalnız açık panelin belleğinde tutulur.
    // kart: duruşma kimliği. Düzenleyici yalnız tıklanan duruşma kartında kurulur, aynı dosyanın öteki kartları kayıtlı notu
    // gösterir. Öteki listelerde dosyanın tek kartı vardır, kart verilmez.
    function noteBlock(r, toks = [], kart = undefined) {
      const burada = editing === r.key && (kart === undefined || editingKart === kart);
      const draft = editing === r.key && !burada ? null : noteDrafts.get(r.key);
      const has = !!notes[r.key];
      if (!has && !draft && !burada) return null;
      if (!burada) return notSatiri(r, toks, kart, draft);
      const state = draft || { text: notes[r.key] || '', base: notes[r.key] || '', saving: null, error: false };
      noteDrafts.set(r.key, state);
      if (state.hedef !== kart) state.hedef = undefined;   // kart kendiliğinden değişti (ör. aralık); olağan kapanış geçerlidir
      state.rich?.destroy?.();
      const field = globalThis.UHD.noteEditor({ value: state.text, label: r.dosyaNo + ' kişisel notu', placeholder: 'Dosya notunuzu yazın…', compact: true });
      state.rich = field;
      const ta = field.input;
      ta.classList.add('note-ta');
      ta.setAttribute('data-focus', 'noteline');
      const save = el('button', { type: 'button', class: 'btn sm primary', 'data-focus': 'notesave' }, 'Kaydet');
      const cancel = el('button', { type: 'button', class: 'btn sm', 'data-focus': 'notecancel' }, 'Vazgeç');
      const noteStatus = el('div', { class: 'note-status', role: 'status', 'aria-live': 'polite' });
      const editor = el('div', { class: 'note-card-editor' }, field.root,
        el('div', { class: 'note-actions' }, save, cancel, el('span', { class: 'note-hint' }, 'Ctrl/⌘ + Enter ile kaydet')), noteStatus);
      state.editor = editor;
      const sync = () => {
        ta.disabled = !!state.saving;
        save.disabled = !!state.saving || (!state.error && state.text.trim() === state.base);
        cancel.disabled = !!state.saving;
        noteStatus.classList.toggle('err', state.error);
        noteStatus.textContent = state.saving ? 'Kaydediliyor…' : state.error ? 'Kaydedilemedi. Yeniden deneyin.' : state.text.trim() !== state.base ? 'Kaydedilmedi' : '';
      };
      const fit = () => {
        ta.style.height = 'auto';
        if (!ta.isConnected || !ta.scrollHeight) { ta.style.height = ''; return; }
        ta.style.height = Math.min(ta.scrollHeight + 2, 240) + 'px';
      };
      let finished = false;
      const discard = () => {
        if (state.editor !== editor || finished || state.saving) return;
        finished = true;
        state.rich?.destroy?.();
        noteDrafts.delete(r.key);
        if (editing === r.key) editing = null;
        render();
      };
      const done = () => {
        if (state.editor !== editor || finished || state.saving) return state.saving;
        state.text = ta.value;
        if (state.text.trim() === state.base && !state.error) { discard(); return; }
        state.error = false;
        // saveNote çizimi iyimser olarak yeniler; yeni düzenleyici aynı taslağı ve kayıt durumunu kullanır.
        state.saving = true;
        sync();
        const pending = saveNote(r.key, state.text).then(() => {
          if (noteDrafts.get(r.key) !== state) return;
          state.rich?.destroy?.();
          noteDrafts.delete(r.key);
          if (editing === r.key) editing = null;
          finished = true;
          render();
        }).catch(() => {
          if (noteDrafts.get(r.key) !== state) return;
          state.saving = null;
          state.error = true;
          if (!editing) { editing = r.key; editingKart = kart; }
          render();
        });
        state.saving = pending;
        return pending;
      };
      // Güncel düzenleyiciden fareyle çıkışta ertelenen iş bu kuruluma değil taslağın güncel düzenleyicisine
      // bağlıdır: tıklanan düğme listeyi yeniden çizerse kart yeni düzenleyiciyle kurulur, eski kapanış boş döner.
      state.bitir = done;
      // Tıklanan yer aynı dosyanın öteki duruşma kartındaki notsa ve düzenleyici orada kurulduysa taslak açık kalır, kapanmaz.
      const tasindi = () => state.editor !== editor && state.hedef !== undefined && state.hedef !== kart;
      const bitir = () => (noteDrafts.get(r.key) === state && !tasindi() ? state.bitir() : undefined);
      const leave = ev => {
        if (field.owns(ev.relatedTarget) || editor.contains(ev.relatedTarget)) return;
        return state.editor === editor ? basiBitince(bitir) : done();
      };
      editor.addEventListener('click', e => e.stopPropagation());
      editor.addEventListener('mousedown', e => e.stopPropagation());
      editor.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); discard(); if (!state.saving) input.focus(); }
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); done(); }
      });
      ta.addEventListener('focus', () => { editing = r.key; editingKart = kart; fit(); });
      ta.addEventListener('input', () => {
        if (state.editor !== editor || state.saving) return;
        state.text = ta.value; state.error = false; fit(); sync();
      });
      for (const control of [save, cancel, ...field.toolbar.querySelectorAll('button')]) {
        control.addEventListener('mousedown', e => { e.preventDefault(); });
        control.addEventListener('blur', leave);
      }
      // Tarih alanı tıklanınca odağı almalıdır; yalnız alandan dışarı çıkış notu kaydeder.
      for (const control of [field.remind.input, field.remind.clear]) control.addEventListener('blur', leave);
      save.addEventListener('click', done);
      cancel.addEventListener('click', discard);
      ta.addEventListener('blur', leave);
      sync();
      setTimeout(() => { fit(); if (editing === r.key && !state.saving) field.focus(); }, 0);
      return editor;
    }

    // Evrak "2024/555(Talimat Dosyası)" gibi bağlı bir dosyadansa hangi dosya olduğu gösterilir.
    function evrakDosya(r, g) {
      if (!g || g.startsWith(r.dosyaNo + '(')) return '';
      const m = /^(.+?)\((.+)\)$/.exec(g);
      return m ? `${m[2]} ${m[1]}` : g;
    }

    const expandedEvrak = new Set();

    // Dosya ekranının "Yeni" grubu: karttaki görülmemiş evraklar.
    // kadar: listedeki en geç bulunan evrakın zamanı; "görüldü say" yalnız ona kadar olanları işaretler (ekran açıkken
    // güncellemeyle gelen evrak yeni kalır).
    const yeniBaglam = r => {
      const u = unseenEvrak(r, goruldu);
      return u.length ? { ad: 'yeni', liste: u.map(yeniOge), kadar: Math.max(...u.map(y => y.at || 0)) } : null;
    };
    // Aynı anahtarlı evraklardan hangisi olduğu (grupSira) da taşınır.
    const yeniOge = y => ({ k: y.k, dosya: y.dosya || '', ...(Number.isInteger(y.grupSira) && y.grupSira > 1 ? { grupSira: y.grupSira } : {}) });

    function evrakBlock(r, toks) {
      const u = unseenEvrak(r, goruldu);
      if (!u.length) return null;
      const seenBtn = el('button', { class: 'btn sm', 'data-focus': 'seen', title: 'Bu dosyadaki yeni evrakları görüldü say', 'aria-label': 'Yeni evrakları görüldü say' }, icon('check'));
      seenBtn.addEventListener('click', e => { e.stopPropagation(); markSeen([r.key], true); });
      // Görüntüleyicide Önceki/Sonraki bu kartın yeni evrakları arasında gezer (gösterilmeyenler dahil).
      const baglam = { ad: 'yeni', liste: u.map(yeniOge) };
      const makeLine = y => {
        // UYAP listeyi onay tarihine göre sıralar; sisteme gönderim tarihi farklıysa o da yazılır.
        const tarih = y.gonderim && y.gonderim !== y.onay ? `Onay ${fmtTrDate(y.onay)} (sisteme gönderim ${fmtTrDate(y.gonderim)})` : `Onay ${fmtTrDate(y.onay)}`;
        const alt = [y.gonderen, evrakDosya(r, y.dosya), y.aciklama].filter(Boolean).join(' · ');
        return el('li', { title: [y.tur, tarih, y.gonderen, evrakDosya(r, y.dosya), y.aciklama].filter(Boolean).join('\n') },
          el('b', null, y.tur || 'Evrak'), ' · ', tarih,
          ' ', evrakOpenBtn(r, y.k, y.dosya, baglam),
          alt ? el('div', null, el('small', null, highlight(alt, toks))) : null);
      };
      if (!expandedEvrak.has(r.key)) {
        // Kapalıyken yalnız en yeni evrak ve sayısı: "4 yeni evrak · son: Bilirkişi Raporu 28.09.2026 [Aç] [Tümü (4)]".
        const y = u.reduce((a, b) => (trDateTs(b.onay) > trDateTs(a.onay) ? b : a));
        const tumu = u.length > 1 ? el('button', { class: 'evrak-more', 'data-focus': 'evrakmore', 'aria-expanded': 'false', title: 'Bütün yeni evrakları listele' }, `Tümü (${fmtNum(u.length)})`) : null;
        if (tumu) tumu.addEventListener('click', e => { e.stopPropagation(); expandedEvrak.add(r.key); render(); });
        return el('div', { class: 'evrak compact', onclick: e => e.stopPropagation(), title: [y.tur, `Onay ${fmtTrDate(y.onay)}`, y.gonderen, evrakDosya(r, y.dosya), y.aciklama].filter(Boolean).join('\n') },
          el('span', { class: 'ev-sum' }, el('b', null, `${fmtNum(u.length)} yeni evrak`), ' · ', u.length > 1 ? 'son: ' : '', highlight(y.tur || 'Evrak', toks), ' ', el('small', null, fmtTrDate(y.onay).replace(/\s.*$/, ''))),
          evrakOpenBtn(r, y.k, y.dosya, baglam), tumu, seenBtn);
      }
      // Açıkken bütün yeni evraklar listelenir; "Daha az" tek satıra döner.
      const less = el('button', { class: 'evrak-more', 'data-focus': 'evrakmore', 'aria-expanded': 'true' }, 'Daha az');
      less.addEventListener('click', e => { e.stopPropagation(); expandedEvrak.delete(r.key); render(); });
      return el('div', { class: 'evrak', onclick: e => e.stopPropagation() },
        el('div', { class: 'head' }, el('span', null, `${fmtNum(u.length)} yeni evrak`), el('span', null, less, ' ', seenBtn)),
        el('ul', null, u.map(makeLine)));
    }

    // kadar verilirse görüldü zamanı o ana çekilir: o andan sonra bulunan evrak yeni kalır.
    // Geri alma işlevini döndürür: undoable ise panel bildirimi “Geri al” ile sunar, değilse çağıran (dosya ekranı) sunar.
    // UHDStorage varken depoya yalnız bu işlemin anahtarları yamalanır; başka sekmenin işaretleri ezilmez (yoksa, açık demoda,
    // harita bütün olarak yazılır). Yazılamazsa bellek ve liste, arada başka değişiklik gelmediyse önceki hâline döner;
    // kullanıcı bilgilendirilir ve geri alma sunulmaz (null).
    async function markSeen(keys, undoable, kadar) {
      const prev = goruldu;
      const count = undoable ? records.filter(r => keys.includes(r.key)).reduce((n, r) => n + unseenEvrak(r, prev).length, 0) : 0;
      const next = { ...goruldu };
      const now = Date.now();
      const written = {};
      for (const k of keys) written[k] = next[k] = kadar ? Math.max(next[k] || 0, kadar) : now;
      goruldu = next;
      computeYeni();
      renderFilters();
      render();
      autoNotice();
      try {
        if (globalThis.UHDStorage) await UHDStorage.patchMap({ key: 'uhdEvrakGoruldu', set: written });
        else await chrome.storage.local.set({ uhdEvrakGoruldu: next });
      } catch (error) {
        if (baglamGitti(error)) throw error;
        if (goruldu === next) {
          goruldu = prev;
          computeYeni();
          renderFilters();
          render();
        }
        setNotice('Görüldü bilgisi kaydedilemedi. Tekrar deneyin.', 'err');
        return null;
      }
      // Geri al yalnız bu işlemin yazdığı anahtarları çevirir ve güncel haritadan başlar: arada başka kartta, popup'ta ya da
      // başka sekmede verilen görüldü işaretleri silinmez; sonradan yeniden işaretlenen anahtar da ezilmez. UHDStorage varken
      // aynı koşul (onlyIf) depo kuyruğunda da uygulanır.
      const undo = async () => {
        const stored = globalThis.UHDStorage ? goruldu : (await chrome.storage.local.get('uhdEvrakGoruldu')).uhdEvrakGoruldu;
        const cur = { .../** @type {Record<string, any>} */ (stored || goruldu) }, set = {}, remove = [];
        for (const k of keys) {
          if (k in prev) set[k] = prev[k]; else remove.push(k);
          if (cur[k] !== written[k]) continue;
          if (k in prev) cur[k] = prev[k];
          else delete cur[k];
        }
        const onceki = goruldu;
        goruldu = cur;
        computeYeni();
        renderFilters();
        render();
        if (count) setNotice(''); else autoNotice();
        try {
          if (globalThis.UHDStorage) await UHDStorage.patchMap({ key: 'uhdEvrakGoruldu', set, remove, onlyIf: written });
          else await chrome.storage.local.set({ uhdEvrakGoruldu: cur });
        } catch (error) {
          // Yazılamayan geri alma ekranda da kalmaz: depoda işaret durduğundan bellek görüldü hâline döner.
          if (!baglamGitti(error) && goruldu === cur) {
            goruldu = onceki;
            computeYeni();
            renderFilters();
            render();
          }
          throw error;   // dosya ekranı kendi iletisini gösterir
        }
      };
      const bildirimdenGeriAl = async () => {
        try { await undo(); }
        catch (error) { if (baglamGitti(error)) throw error; setNotice('Geri alma kaydedilemedi. Tekrar deneyin.', 'err'); }
      };
      if (count) setNotice(`${fmtNum(count)} evrak görüldü sayıldı.`, '', { label: 'Geri al', undo: true, fn: bildirimdenGeriAl });
      return undo;
    }

    // "Son evrak 12/09/2026 · Bilirkişi Raporu" (bağlı dosyadansa hangi dosya olduğu da).
    function sonText(r) {
      const s = lastEvrak(r);
      if (!s || !s.onay) return '';
      return [fmtTrDate(s.onay), s.tur, evrakDosya(r, s.dosya)].filter(Boolean).join(' · ');
    }

    function sonLine(r) {
      const t = sonText(r);
      if (!t) return null;
      const s = lastEvrak(r);
      const onay = fmtTrDate(s.onay);
      const title = s.gonderim && s.gonderim !== s.onay ? `Onay ${onay}, sisteme gönderim ${fmtTrDate(s.gonderim)}` : `Onay ${onay}`;
      return el('div', { class: 'son', title: 'Dosyadaki en yeni evrak (son güncellemeye göre). ' + title }, el('span', { class: 'k' }, 'Son evrak: '), el('b', null, onay), t.slice(onay.length),
        s.k ? [' ', evrakOpenBtn(r, s.k, s.dosya)] : null);
    }

    // ------------------------------------------------ evrak açma ve duruşmalar

    // baglam: evrakın açıldığı liste (Önceki/Sonraki için); verilmezse dosyanın bütün evrakı kullanılır.
    function evrakOpenBtn(r, k, dosya, baglam) {
      if (!k || !opts.onOpenEvrak) return null;
      const b = el('button', { class: 'lnk', 'data-focus': 'evrak:' + k, title: 'Evrakı UYAP’tan getirip göster (evrak saklanmaz)' }, 'Aç');
      b.addEventListener('click', e => { e.stopPropagation(); opts.onOpenEvrak(r, k, dosya, baglam); });
      return b;
    }

    function computeDurusma() {
      durusmaMeta = durusmaBirlestir(kendiDurusma, masaustuDurusma);
      durusmaByKey = new Map();
      const yaklasan = upcomingDurusmalar(durusmaMeta && durusmaMeta.list);
      for (const d of yaklasan) {
        if (!durusmaByKey.has(d.key)) durusmaByKey.set(d.key, []);
        durusmaByKey.get(d.key).push(d);
      }
      const taramaAcik = cakismaTaramaAcik();
      cakismalar = taramaAcik ? durusmaCakismalari(yaklasan) : new Map();
      if (!taramaAcik && hearingRange === 'cakisma') hearingRange = 'week';
    }

    function cakismaKontrol() {
      const acik = cakismaTaramaAcik();
      const btn = el('button', { class: 'btn sm', 'data-action': 'cakisma-tarama', 'aria-pressed': String(acik),
        title: acik ? 'Duruşma çakışma kontrolünü ve bildirimini kapat' : 'Çakışan duruşmaları işaretle ve bildir' },
        acik ? 'Çakışma kontrolünü kapat' : 'Çakışma kontrolünü aç');
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await setPref(cakismaYamasi(!acik));
          computeDurusma(); renderFilters(); render(); autoNotice();
          list.querySelector('[data-action="cakisma-tarama"]')?.focus();
        } catch {
          prefs = { ...prefs, cakismaTarama: acik };
          computeDurusma(); renderFilters(); render();
          setNotice('Çakışma kontrolü tercihi kaydedilemedi. Tekrar deneyin.', 'err');
          list.querySelector('[data-action="cakisma-tarama"]')?.focus();
        }
      });
      return el('div', { class: 'section sarmal' },
        el('div', null, el('b', null, 'Duruşma çakışma kontrolü'), el('div', null, !acik ? 'Kapalı'
          : cakismaSessiz() ? 'Açık · bildirim kapalı. Bildirim için kapatıp yeniden açın.' : 'Açık · çakışmalar bildirilir')), btn);
    }

    const gunText = n => (n === 0 ? 'bugün' : n === 1 ? 'yarın' : `${n} gün sonra`);
    // Çakışma aralığı: "30 dk arayla, başka adliyede"; adliye anlaşılamadıysa yer yazılmaz.
    const cakismaAraligi = c => (c.dk === 0 ? 'aynı saatte' : `${c.dk} dk arayla`) + (c.ayniAdliye === false ? ', başka adliyede' : c.ayniAdliye ? ', aynı adliyede' : '');
    // Çakışan duruşma: "10:30 · Bakırköy 3. İş Mahkemesi 2024/55 (30 dk arayla, başka adliyede)".
    const cakismaYazi = c => `${c.d.saat} · ${cleanBirim(c.d.birimAdi)} ${c.d.dosyaNo} (${cakismaAraligi(c)})`;

    // "28.12.2026 Pazartesi 10:30"; UYAP saati bildirmediyse yalnız gün.
    const gunSaat = (d, gunAdiyla = true) => [fmtIso(d.tarih, gunAdiyla), durusmaSaati(d)].filter(Boolean).join(' ');

    function durLine(r) {
      if (filter.onlyDurusma) return null;   // duruşmalar görünümünde saat satırı ayrıca yazılıyor
      const durusmalar = durusmaByKey.get(r.key);
      if (!durusmalar || !durusmalar.length) return null;
      const d = siradakiDurusma(durusmalar), yok = durusmaYapilmaz(d);
      const n = daysLeft(d.tarih);
      // Dosyanın yaklaşan duruşmalarından biri başka bir duruşmayla çakışıyorsa kartta etiket çıkar.
      const cak = durusmalar.flatMap(x => (cakismalar.get(x.id) || []).map(c => `${fmtIso(x.tarih, true)} ${x.saat}: ${cakismaYazi(c)}`));
      return el('div', { class: 'durline' + (yok ? '' : n === 0 ? ' today' : n <= 3 ? ' soon' : ''), title: durusmalar.map(x => `${gunSaat(x)} · ${x.islem}${durusmaYapilmaz(x) ? ' · ' + x.sonuc : ''}`).join('\n') },
        `${d.islem}: `, el('b', null, gunSaat(d)), ` · ${yok ? d.sonuc : gunText(n)}`, durusmalar.length > 1 ? ` (+${durusmalar.length - 1})` : '',
        cak.length ? el('span', { class: 'pill cak', title: 'Çakışan duruşma:\n' + cak.join('\n') }, 'Çakışma') : null);
    }

    // Çakışan duruşma için mazeret dilekçesi taslağı (mazeret-dilekcesi.js): yalnız hazırlar; gönderme ve imza kullanıcıdadır.
    // Oturumsuz panel kilitliyken ve hızlı pencerede çıkmaz. Müvekkil adı taslağa verilmez, yalnız sıfatı.
    function mazeretDugmesi(d, r) {
      const modul = globalThis.UHD.mazeretDilekcesi, cak = cakismalar.get(d.id);
      const kilitli = () => !!(opts.kilitli && opts.kilitli());
      if (!modul || quick || !cak || kilitli()) return null;
      const b = el('button', { type: 'button', class: 'btn sm mazeret-btn', title: 'Bu duruşma için mazeret dilekçesi taslağı hazırlar. Legaluga dilekçeyi göndermez; UDF olarak indirirsiniz.' }, 'Mazeret dilekçesi hazırla');
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (kilitli()) return;
        const keys = myKeys(myName());
        const taraf = ((r && r.taraflar) || []).find(p => isClient(p, keys)) || (d.taraflar || []).find(p => p.muvekkil);   // dosya dizinde yoksa duruşma kaydındaki müvekkil
        const sifat = taraf && (taraf.rol || taraf.sifat);   // dizin kaydında rol, duruşma kaydında sifat
        modul.ac({ kok: root, durusma: d, cakisanlar: cak, sifat: sifat ? trTitle(sifat) : '', vekil: trTitle(myNames()[0] || detected || ''),
          baro: String(pref('baro', '') || ''), sicil: String(pref('baroSicil', '') || ''), bugun: todayIso() });
      });
      return b;
    }

    // Dosyanın boş dilekçe şablonu (dilekce-sablonu.js): kayıttaki birim, esas numarası ve taraflarla UDF indirir ya da
    // (editor) UYAP Doküman Editörü'nde dolu açar; UYAP'a istek atmaz. Hızlı pencerede ve oturumsuz panel kilitliyken çıkmaz; kartın seçenekler (⋮) menüsünde yer alır.
    function sablonDugmesi(r, onSec, editor = false) {
      const modul = globalThis.UHD.dilekceSablonu, kilitli = () => !!(opts.kilitli && opts.kilitli());
      if (!modul || quick || kilitli()) return null;
      const b = el('button', { type: 'button', class: 'card-menu-item', role: 'menuitem', tabindex: '-1', 'data-focus': editor ? 'sablon-editor' : 'sablon',
        title: editor ? 'Mahkeme, esas numarası ve tarafları yazılı boş dilekçeyi UYAP Doküman Editörü’nde yeni sekmede açar. İlk kullanımda Chrome site izni sorar.'
          : 'Mahkeme, esas numarası ve tarafları yazılı boş dilekçeyi UDF olarak indirir. Legaluga dilekçeyi göndermez.' },
        icon(editor ? 'external' : 'doc'), el('span', null, editor ? 'Dilekçeyi UYAP editöründe aç' : 'Dilekçe şablonu (UDF)'));
      b.addEventListener('click', async e => {
        e.stopPropagation();
        onSec?.();
        if (kilitli()) return;
        try {
          const s = await modul[editor ? 'editordeAc' : 'indir']({ kayit: r, adlar: myName(), baro: String(pref('baro', '') || ''), sicil: String(pref('baroSicil', '') || ''), bugun: todayIso() });
          if (s?.mesaj) setNotice(s.mesaj, 'warn');
        } catch { setNotice('Dilekçe şablonu hazırlanamadı. Tekrar deneyin.', 'err'); }
      });
      return b;
    }

    // Ayarlar'daki baro ve sicil: mazeret dilekçesi taslağının ve dilekçe şablonunun imza satırına yazılır. Öteki tercihler gibi yalnız tarayıcının
    // yerel deposunda (uhdPrefs) durur; hata raporuna girmez, hiçbir sunucuya gönderilmez.
    let hesapSirasi = 0;   // panel açıkken kaçıncı kişi; başka hesaba geçilince artar
    function baroAlanlari() {
      const kisi = hesapSirasi;
      const alan = (ad, etiket, uzunluk, ornek) => {
        const girdi = el('input', { type: 'text', 'data-pref': ad, maxlength: String(uzunluk), placeholder: ornek, autocomplete: 'off', spellcheck: 'false' });
        girdi.value = String(pref(ad, '') || '');
        girdi.addEventListener('change', async () => {
          // Yazılırken hesap değiştiyse Chromium, alan ekrandan kalkarken change verir: önceki kişinin yarım yazısı yeni kişiye yazılmaz.
          if (kisi !== hesapSirasi) return;
          const v = girdi.value.trim();
          girdi.value = v;
          if (v !== String(pref(ad, '') || '')) await tercihYaz({ [ad]: v }, null, 'Baro bilgisi kaydedilemedi. Tekrar deneyin.');
        });
        return el('label', { class: 'field' }, el('span', null, etiket), girdi);
      };
      return el('div', { class: 'box' }, alan('baro', 'Baro', 60, 'Örnek: İstanbul'), alan('baroSicil', 'Baro sicil numarası', 20, 'Örnek: 12345'),
        el('div', { class: 'hint' }, 'İsteğe bağlı. Mazeret dilekçesi taslağının ve dilekçe şablonunun imza bölümüne yazılır. Yalnız bu bilgisayarda saklanır; Legaluga’ya ya da başka bir yere gönderilmez.'));
    }

    function showDurusmalar(range) {
      hearingRange = DURUSMA_ARALIKLARI.some(([value]) => value === range) ? range : 'week';
      input.value = '';
      switchView('hearings');
      input.focus();
    }

    function exportIcs(durusmalar) {
      const url = URL.createObjectURL(new Blob([durusmaIcs(durusmalar)], { type: 'text/calendar;charset=utf-8' }));
      const a = el('a', { href: url, download: `durusmalar-${todayIso()}.ics` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    // Duruşmalarım: üstte aralık düğmeleri (sayılarıyla), özet ve takvime aktarma; altında gün gün duruşmalar. Her duruşma tek
    // düzende çizilir: solda saat, sağda mahkeme, dosya no ve işlem, taraflar, açma düğmeleri. Dosya dizinde yoksa aynı düzen
    // düğmesiz çıkar. Çakışma kontrolü tercihi listenin altındadır. Görünüm yalnız kayıtlı listeyi çizer; UYAP'a istek atmaz.
    function durusmaAralikta(liste, aralik) {
      return aralik === 'cakisma' ? liste.filter(d => cakismalar.has(d.id)) : durusmaAraligi(liste, aralik);
    }
    // Arama dosya kaydının taraflarına, vekillerine ve notuna da bakar (durusmaAra); kartta görünen müvekkil adı bulunur.
    const durusmaAranan = (liste, toks, byKey) => durusmaAra(liste, toks, { byKey, notes, myName: myName(), vekilAra: pref('vekilAra', true) });
    // İptal edilen ve ertelenen duruşma listede ve toplamda kalır; bildirimdeki sayıyla çelişmesin diye sayı yazan her yer onu ayrıca söyler.
    const durusmaSayisi = (liste, fiil = '') => {
      const n = liste.filter(durusmaYapilmaz).length;
      return `${fmtNum(liste.length)} duruşma${fiil}` + (n ? ` · ${fmtNum(n)} iptal/ertelenen` : '');
    };
    const durusmaSuresi = () => (durusmaMeta && durusmaMeta.gun) || 60;   // son Güncelle'nin taradığı gün sayısı

    // Aralık düğmeleri sayıyı da yazar; arama varken sayılar aramayla eşleşenleri sayar.
    function durusmaAraliklari(aranan) {
      const kutu = el('div', { class: 'frow', role: 'group', 'aria-label': 'Duruşma tarih aralığı' });
      for (const [value, label] of DURUSMA_ARALIKLARI) {
        if ((value === 'month' && durusmaSuresi() <= 30) || (value === 'cakisma' && !cakismalar.size)) continue;
        const secilen = durusmaAralikta(aranan, value), on = hearingRange === value;
        const b = el('button', { class: 'chip' + (value === 'cakisma' ? ' cak' : '') + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-range': value,
          'aria-label': `${label}: ${durusmaSayisi(secilen)}` }, label, el('span', { class: 'n' }, fmtNum(secilen.length)));
        b.addEventListener('click', () => { hearingRange = value; sel = 0; render(); list.scrollTop = 0; list.querySelector(`[data-range="${value}"]`)?.focus(); });
        kutu.append(b);
      }
      return kutu;
    }

    function durusmaBasligi(aranan, rows, toks) {
      const ics = el('button', { class: 'btn sm', 'data-focus': 'ics', title: 'Listelenen duruşmaları takvim dosyası (.ics) olarak indir; Outlook, Google Takvim ve telefon takvimleri açar. Taraf adları yazılmaz.' }, 'Takvime aktar');
      ics.addEventListener('click', () => exportIcs(rows));
      const at = durusmaMeta && durusmaMeta.at;
      const eski = !!at && Date.now() - at > DURUSMA_ESKI_MS;
      const yol = durusmaMeta?.masaustuAt === at ? 'Legaluga Masaüstü ile UYAP’tan' : 'UYAP’tan';
      const kaynak = at ? el('span', { class: 'kaynak' + (eski ? ' eski' : '') }, ` · ${yol} ${fmtAgo(at)} alındı` + (eski ? '; güncel olmayabilir' : '')) : null;
      return el('div', { class: 'durhead' },
        durusmaAraliklari(aranan),
        el('div', { class: 'durozet' },
          el('div', { class: 'say' }, el('b', null, durusmaSayisi(rows)), toks.length && !masked() ? ` (“${input.value.trim()}” içeren)` : '', kaynak),
          rows.length ? ics : null),
        el('div', { class: 'teyit' }, durusmaMeta?.masaustuAt ? 'Saatleri UYAP’ta teyit edin; liste Güncelle’de ve masaüstü eşitlemesinde yenilenir.'
          : 'Saatleri UYAP’ta teyit edin; liste yalnız Güncelle’de yenilenir.'));
    }

    // Gün başlığı: “Bugün · 16.12.2026 Çarşamba”; sağda kalan gün ve o gün birden çok duruşma varsa sayısı.
    function durusmaGunBasligi({ tarih, list: gunun }) {
      const n = daysLeft(tarih);
      const ad = n === 0 ? 'Bugün · ' : n === 1 ? 'Yarın · ' : '';
      const sag = [n > 1 ? gunText(n) : '', gunun.length > 1 ? durusmaSayisi(gunun) : ''].filter(Boolean).join(' · ');
      return el('div', { class: 'dayhead' + (n === 0 ? ' today' : ''), role: 'heading', 'aria-level': '3' },
        el('span', null, ad + fmtIso(tarih, true)), sag ? el('small', null, sag) : null);
    }

    // Saat sütunu. UYAP saati girilmemiş duruşmayı 00:00 verir; o saat diye yazılmaz.
    function durusmaSaatSutunu(d) {
      const saat = durusmaSaati(d);
      return el('div', { class: 'dursaat' + (saat ? '' : ' yok'), title: saat ? null : 'UYAP bu duruşma için saat bildirmedi; saati UYAP’ta teyit edin.' }, saat || 'Saat yok');
    }
    // “2031/12 · Duruşma · Günü Verildi” satırı; ardından dosyanın etiketleri.
    function durusmaKunyesi(d, toks, etiketler) {
      return el('div', { class: 'durkunye' }, el('span', { class: 'file-number' }, highlight(d.dosyaNo, toks)),
        [d.islem, d.sonuc].filter(Boolean).map(x => ' · ' + x).join(''), etiketler.flat());
    }
    // Çakışan duruşmalar ve mazeret dilekçesi düğmesi tek kutuda.
    function durusmaCakismasi(d, r) {
      const cak = cakismalar.get(d.id);
      if (!cak) return null;
      return el('div', { class: 'durcak' }, el('div', { class: 'cakline' }, el('b', null, 'Çakışıyor: '), cak.map(cakismaYazi).join(' · ')), mazeretDugmesi(d, r));
    }
    const cakismaEtiketi = d => (cakismalar.has(d.id) ? el('span', { class: 'pill cak' }, 'Çakışma') : null);
    // Yalnız masaüstünün gördüğü duruşma ve son taramalardan birinde görünmeyen duruşma belirtilir; hiçbiri gizlenmez.
    const kaynakEtiketi = d => [
      d.masaustu ? el('span', { class: 'pill tur', title: 'Bu duruşmayı Legaluga Masaüstü’nün UYAP taraması buldu.' }, 'Masaüstünden') : null,
      d.dogrulanmadi ? el('span', { class: 'pill teyit', title: 'Bu duruşma son taramada görünmedi; ertelenmiş ya da kaldırılmış olabilir. UYAP’ta teyit edin.' }, 'Doğrulayın') : null];

    // Dizindeki dosyanın duruşması: dosya kartının bütün araçları (yıldız, etiket, not, seçenekler, açma düğmeleri) korunur.
    function durusmaKarti(d, r, i, toks, keys) {
      const st = stateOf(r), saat = durusmaSaati(d);
      const { ekranBtn, open } = acmaDugmeleri(r, i);
      let row;
      const menuWrap = kartMenusu(r, i, () => row, d.id);
      const etiketler = [st.cls ? el('span', { class: 'pill st ' + st.cls, title: st.label }, st.label) : null, turEtiket(r),
        yeniMap.has(r.key) ? el('span', { class: 'pill new' }, 'Yeni evrak') : null, teyitRozeti(r), kaynakEtiketi(d)];
      row = el('article', { class: 'item dur' + (st.cls ? ' ' + st.cls : '') + (i === sel ? ' sel' : ''), 'data-key': r.key, 'data-idx': String(i),
        'aria-current': i === sel ? 'true' : null, 'aria-label': `${saat || 'Saat belirtilmemiş'} ${cleanBirim(r.birimAdi)} ${r.dosyaNo}` },
        durusmaSaatSutunu(d),
        el('div', { class: 'durgovde' },
          el('div', { class: 'ihead' },
            el('div', { class: 'ititle' }, el('span', { class: 'birim' }, highlight(cleanBirim(r.birimAdi), toks)), cakismaEtiketi(d)),
            ...fileTools(r), menuWrap),
          durusmaKunyesi(d, toks, etiketler),
          fileTags(r),
          masked() ? remindLine(notes[r.key]) : noteBlock(r, toks, d.id),
          durusmaCakismasi(d, r),
          partyBlock(r, toks, keys),
          el('div', { class: 'ifoot' }, ekranBtn, open)));
      kartSecimi(row, i, open);
      return row;
    }

    // Dosyası dizinde olmayan duruşma: aynı düzen, açma düğmesi yok.
    function durusmaSatiri(d, toks) {
      const rol = t => [t.muvekkil ? 'Müvekkil' : '', t.sifat ? (t.muvekkil ? `(${trTitle(t.sifat)})` : trTitle(t.sifat)) : ''].filter(Boolean).join(' ');
      const taraflar = [...(d.taraflar || [])].sort((x, y) => Number(!!y.muvekkil) - Number(!!x.muvekkil))
        .map(t => `${rol(t) ? rol(t) + ': ' : ''}${trTitle(t.ad)}`).join(' · ');
      return el('div', { class: 'durrow' },
        durusmaSaatSutunu(d),
        el('div', { class: 'durgovde' },
          el('div', { class: 'ititle' }, el('span', { class: 'birim' }, highlight(cleanBirim(d.birimAdi), toks)), cakismaEtiketi(d)),
          durusmaKunyesi(d, toks, [d.dosyaTur ? ` · ${d.dosyaTur}` : null, kaynakEtiketi(d)]),
          durusmaCakismasi(d, null),
          masked() || !taraflar ? null : el('div', { class: 'parties' }, taraflar),
          el('div', { class: 'durnot' }, 'Bu dosya listenizde henüz yok; açmak için Güncelle’ye basın.')));
    }

    // Boş aralık: neyin boş olduğu yazılır, sıradaki duruşma ve tüm liste önerilir.
    function durusmaBos(aranan, toks) {
      const BASLIK = { today: 'Bugün duruşmanız yok', week: 'Önümüzdeki 7 günde duruşmanız yok', month: 'Önümüzdeki 30 günde duruşmanız yok', cakisma: 'Çakışan duruşma yok' };
      const sirada = siradakiDurusma(aranan);
      let baslik = BASLIK[hearingRange] || `Önümüzdeki ${fmtNum(durusmaSuresi())} günde kayıtlı duruşma yok`, metin = 'Yeni bilgiler için dosyalarınızı güncelleyebilirsiniz.';
      if (!durusmaMeta) { baslik = 'Duruşmalar henüz alınmadı'; metin = 'Güncelle’ye bastığınızda duruşmalarınız burada görünür.'; }
      else if (toks.length && !aranan.length) { baslik = 'Aramayla eşleşen duruşma yok'; metin = 'Başka bir ad, dosya numarası ya da mahkeme deneyin.'; }
      else if (aranan.length) metin = `Sıradaki duruşma: ${[durusmaOzeti(sirada), [cleanBirim(sirada.birimAdi), sirada.dosyaNo].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}`;
      const hepsi = el('button', { class: 'btn sm', 'data-focus': 'durusma-hepsi' }, `Tüm duruşmaları göster (${fmtNum(aranan.length)})`);
      hepsi.addEventListener('click', () => { hearingRange = 'all'; sel = 0; render(); list.scrollTop = 0; list.querySelector('[data-range="all"]')?.focus(); });
      return el('div', { class: 'empty' }, el('strong', null, baslik), el('p', null, metin), hearingRange !== 'all' && aranan.length ? hepsi : null);
    }

    function durusmaAltligi() {
      return el('div', { class: 'duralt' }, cakismaKontrol(),
        durusmaMeta ? el('div', { class: 'teyit' }, `Liste, son güncellemeden sonraki ${fmtNum(durusmaSuresi())} günün duruşmalarını kapsar.`) : null);
    }

    function renderDurusmalar() {
      const keys = myKeys(myName());
      const byKey = new Map(records.map(r => [r.key, r]));
      const toks = norm(fileNoQuery(input.value)).split(/\s+/).filter(Boolean);
      const all = upcomingDurusmalar(durusmaMeta && durusmaMeta.list);
      if (hearingRange === 'cakisma' && !all.some(d => cakismalar.has(d.id))) hearingRange = 'week';   // çakışma giderildiyse (Güncelle) olağan aralık
      if (hearingRange === 'month' && durusmaSuresi() <= 30) hearingRange = 'all';
      const aranan = durusmaAranan(all, toks, byKey);
      const rows = durusmaAralikta(aranan, hearingRange);
      // Düzenlenen duruşma listeden düştüyse taslak dosyanın kalan ilk kartında açılır.
      if (editing && !rows.some(d => d.id === editingKart)) editingKart = rows.find(d => d.key === editing)?.id;
      const out = [durusmaBasligi(aranan, rows, toks)];
      current = [];
      for (const gun of durusmaGunleri(rows)) {
        out.push(durusmaGunBasligi(gun));
        for (const d of gun.list) {
          const r = byKey.get(d.key);
          if (r) {
            out.push(durusmaKarti(d, r, current.length, toks, keys));
            current.push(r);
          } else out.push(durusmaSatiri(d, toks));
        }
      }
      if (!rows.length) out.push(durusmaBos(aranan, toks));
      out.push(durusmaAltligi());
      list.append(...out);
      say(durusmaSayisi(rows, ' listelendi') + '.');
      if (sel >= current.length) sel = 0;
    }

    const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
    function fmtIso(iso, withDay) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      if (!m) return '';
      const s = `${m[3]}.${m[2]}.${m[1]}`;
      return withDay ? `${s} ${GUNLER[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]}` : s;
    }

    // Durum rengi: açık yeşil, kapalı gri, karara çıkmış turuncu; açıkça duran icra takibi sakin mavi.
    function stateOf(r) {
      const d = cleanDurum(r.durum);
      const label = d.label || (r.sorguDurum === 1 ? 'Kapalı' : 'Açık');
      const paused = r.yargiTuru === '2' && /\b(?:duran|durmus|durdurul(?:an|mus|du|ma(?:si)?)|geri birak(?:ilan|ilmis|ildi|ilmasi))\b/.test(norm(label));
      const cls = paused ? 'paused' : r.sorguDurum === 1 ? 'closed' : /karar/i.test(label) ? 'karar' : '';
      return { label, tarih: d.tarih, cls };
    }

    // Evrak teyidi (1.19.43): son Güncelle bu dosyanın evrak listesinde uyarı bıraktıysa (kesilen liste, kimliksiz evrak,
    // azalan tür, ileti) kartta küçük bir rozet; metinler title ve erişilebilir adda. Yalnız kayıttaki kısa metinler okunur.
    function teyitRozeti(r) {
      const uyari = Array.isArray(r.evrakTeyit?.uyari) ? r.evrakTeyit.uyari.filter(u => typeof u === 'string' && u.trim()).slice(0, 5) : [];
      if (!uyari.length) return null;
      const metin = uyari.join(' ');
      return el('span', { class: 'pill teyit', title: metin, 'aria-label': `Evrak teyidi: ${metin}` }, 'Evrak teyidi');
    }

    // Asıl dosyanın yanında yürüyen dosyalar kartta ayrıca belirtilir: talimat ya da değişik iş dosyası olduğu dosya ekranı açılmadan görünsün.
    /** @type {Array<[RegExp, string]>} */
    const TUR_ETIKET = [[/talimat|istinabe/, 'Talimat'], [/degisik is|^d(\. ?| )is\b/, 'Değişik İş']];
    function turEtiket(r) {
      if (r.yargiTuru === CBS.kod) {
        return [
          r.davaAcildi === true ? el('span', { class: 'pill tur', title: 'UYAP bu soruşturmada dava açıldığını bildiriyor' }, 'Dava açıldı') : null,
          r.incelemeIzni === false ? el('span', { class: 'pill tur', title: 'Evrak, Cumhuriyet savcısı inceleme talebini onaylayınca görüntülenebilir' }, 'Evrak onayı yok') : null
        ];
      }
      const t = norm(r.dosyaTur || '');
      const hit = t && TUR_ETIKET.find(([re]) => re.test(t));
      return hit ? el('span', { class: 'pill tur', title: `Dosya türü: ${r.dosyaTur}` }, hit[1]) : null;
    }

    // Son işlem (tercih açıksa son elle çekilen safahat kaydından): "Son işlem: 12/09/2026 · Haciz Talebi"
    function islemLine(r) {
      if (!r.sonIslem || !r.sonIslem.tarih) return null;
      return el('div', { class: 'son', title: 'Son kaydedilen safahata göre en yeni işlem; safahat elle güncellenir' }, el('span', { class: 'k' }, 'Son işlem: '), el('b', null, fmtTrDate(r.sonIslem.tarih)), r.sonIslem.tur ? ` · ${r.sonIslem.tur}` : '');
    }

    async function copyText(btn, text, revertIcon = 'copy') {
      try {
        await navigator.clipboard.writeText(text);
        btn.classList.add('done');
        btn.replaceChildren(icon('check'));
        if (typeof say === 'function') say('Künye kopyalandı.');
        setTimeout(() => { btn.classList.remove('done'); btn.replaceChildren(icon(revertIcon)); }, 1500);
      } catch {
        btn.title = 'Kopyalanamadı';
      }
    }

    function closeCardMenu(restoreFocus = false) {
      if (!openMenu) return;
      const { btn, menu, row } = openMenu;
      openMenu = null;
      menu.hidden = true;
      menu.classList.remove('up');
      btn.setAttribute('aria-expanded', 'false');
      btn.classList.remove('on');
      row?.classList.remove('menu-open');
      if (restoreFocus) btn.focus({ preventScroll: true });
    }

    function positionCardMenu(btn, menu) {
      if (typeof list?.getBoundingClientRect !== 'function' || typeof menu.getBoundingClientRect !== 'function') return;
      const listRect = list.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const menuHeight = menu.getBoundingClientRect().height || menu.offsetHeight || 0;
      const below = listRect.bottom - btnRect.bottom;
      const above = btnRect.top - listRect.top;
      if (menuHeight && below < menuHeight + 8 && above > below) menu.classList.add('up');
    }

    function openCardMenu(entry, focusIndex = null) {
      if (openMenu && openMenu.wrap !== entry.wrap) closeCardMenu();
      const row = entry.getRow ? entry.getRow() : entry.row;
      openMenu = { ...entry, row };
      entry.menu.classList.remove('up');
      entry.menu.hidden = false;
      entry.btn.setAttribute('aria-expanded', 'true');
      entry.btn.classList.add('on');
      row?.classList.add('menu-open');
      positionCardMenu(entry.btn, entry.menu);
      if (focusIndex == null) return;
      const items = [...entry.menu.querySelectorAll('[role="menuitem"]')];
      const target = items[focusIndex < 0 ? items.length - 1 : focusIndex];
      target?.focus({ preventScroll: true });
    }

    function menuKeydown(e, entry) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCardMenu(true); return; }
      if (e.key === 'Tab') { closeCardMenu(); return; }
      const items = [...entry.menu.querySelectorAll('[role="menuitem"]')];
      if (!items.length) return;
      const cur = items.indexOf(e.target);
      let next = -1;
      if (e.key === 'ArrowDown') next = (cur + 1) % items.length;
      else if (e.key === 'ArrowUp') next = (cur - 1 + items.length) % items.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = items.length - 1;
      if (next < 0) return;
      e.preventDefault();
      e.stopPropagation();
      items[next].focus({ preventScroll: true });
    }

    function kartMenusu(r, i, getRow, kart = undefined) {
      const kunye = kunyeOf(r);
      const btn = el('button', { type: 'button', class: 'ib card-menu-btn', 'data-focus': 'more',
        'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Dosya seçenekleri', 'aria-label': 'Dosya seçenekleri' }, icon('more'));
      const mi = (name, label, title, fn, focusKey) => {
        const b = el('button', { type: 'button', class: 'card-menu-item', role: 'menuitem', tabindex: '-1', title, 'data-focus': focusKey },
          icon(name), el('span', null, label));
        b.addEventListener('click', e => { e.stopPropagation(); closeCardMenu(); fn(); });
        return b;
      };
      const hasNote = !!notes[r.key];
      const menu = el('div', { class: 'card-menu', role: 'menu', 'aria-label': 'Dosya seçenekleri', hidden: true },
        masked() ? null : mi('note', hasNote ? 'Notu düzenle' : 'Not ekle', hasNote ? 'Notu düzenle (yalnız bu bilgisayarda)' : 'Not ekle (yalnız bu bilgisayarda)',
          () => { notuAc(r, kart); sel = i; render(); }, 'note'),
        sablonDugmesi(r, () => closeCardMenu(true)),
        sablonDugmesi(r, () => closeCardMenu(true), true),
        opts.onDosyaPanel && !masked() ? mi('doc', 'Evrakları toplu indir', 'Toplu İndir sekmesinde evrakları ve ekleri seçip indirmeyi başlatın.',
          () => { btn.focus({ preventScroll: true }); opts.onDosyaPanel(r, 'indir', yeniBaglam(r)); }, 'toplu-indir') : null,
        mi('copy', 'Künyeyi kopyala', `Künyeyi kopyala: ${kunye}`, () => { btn.focus({ preventScroll: true }); copyText(btn, kunye, 'more'); }, 'copy'),
        el('div', { class: 'card-menu-sep', role: 'separator' }),
        mi('hide', 'Dosyayı gizle', 'Bu dosyayı aramalarda gösterme (Ayarlar’dan yeniden gösterilebilir)', () => hideFile(r), 'hide'));
      const wrap = el('div', { class: 'card-menu-wrap' }, btn, menu);
      const entry = { btn, menu, wrap, getRow };
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (openMenu && openMenu.wrap === wrap) closeCardMenu();
        else openCardMenu(entry, e.detail === 0 ? 0 : null);
      });
      btn.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        e.stopPropagation();
        openCardMenu(entry, e.key === 'ArrowDown' ? 0 : -1);
      });
      menu.addEventListener('click', e => e.stopPropagation());
      menu.addEventListener('keydown', e => menuKeydown(e, entry));
      return wrap;
    }

    // Kart: 1) dosya no, durum ve tür etiketleri, seçenekler (⋮) menüsü 2) mahkeme 3) not 4) yakın duruşma ya da son işlem
    // 5) taraflar (tek satır) 6) yeni evrak ya da son evrak (tek satır) 7) Legaluga ile aç ve UYAP’tan aç. Karta tıklamak kartı
    // seçer; dosya yalnız "UYAP’tan aç" ya da Enter ile açılır (açma ağır ve geri alınamaz bir işlemdir). Kart başına tek
    // dolu birincil düğme vardır ve yalnız seçili kartta durur: "Legaluga ile aç". "UYAP’tan aç" seçili kartta da
    // çerçeveli kalır; yalnız Legaluga düğmesi olmayan kartta (hızlı bakış) tek eylem olduğu için dolu çizilir.
    // Hızlı bakış kartı: numara ve etiketler, mahkeme, not (salt okunur), taraflar, UYAP’tan aç. Evrak, Safahat, not
    // düzenleme ve gizleme UYAP'taki paneldedir.
    function quickItem(r, i, toks, keys, extra) {
      const st = stateOf(r);
      const open = el('button', { class: 'btn sm open' + (i === sel ? ' primary' : ''), 'data-focus': 'open', title: 'Dosyayı UYAP’ta Pencere Görünümü ile aç (Enter · orta tık: yeni sekme)' },
        icon('external'), el('span', null, 'UYAP’tan aç'));
      open.addEventListener('click', e => { e.stopPropagation(); if (e.ctrlKey || e.metaKey) { e.preventDefault(); openRecord(r, { newTab: true }); } else openRecord(r); });
      open.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); } });
      open.addEventListener('auxclick', e => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); openRecord(r, { newTab: true }); } });
      const row = el('article', { class: 'item quick' + (st.cls ? ' ' + st.cls : '') + (i === sel ? ' sel' : ''), 'data-key': r.key, 'data-idx': String(i),
        'aria-current': i === sel ? 'true' : null, 'aria-label': `${r.dosyaNo} ${cleanBirim(r.birimAdi)}` },
        el('div', { class: 'ihead' },
          el('div', { class: 'ititle' },
            el('span', { class: 'file-number' }, highlight(r.dosyaNo, toks)),
            el('span', { class: 'pill st ' + st.cls, title: st.tarih ? `${st.label} · ${fmtTrDate(st.tarih)}` : st.label }, st.label),
            turEtiket(r),
            yeniMap.has(r.key) ? el('span', { class: 'pill new' }, 'Yeni evrak') : null,
            teyitRozeti(r)),
          ...fileTools(r)),
        fileTags(r),
        el('div', { class: 'birim' }, highlight(cleanBirim(r.birimAdi), toks)),
        !masked() && notes[r.key] ? el('div', { class: 'note-line ro', title: 'Kişisel not (yalnız bu bilgisayarda); UYAP’taki panelden düzenlenir' }, ...globalThis.UHD.noteDisplay(notes[r.key], text => highlight(text, toks))) : null,
        notes[r.key] ? remindLine(notes[r.key]) : null,
        extra || null,
        partyBlock(r, toks, keys),
        el('div', { class: 'ifoot' }, open));
      row.addEventListener('click', e => {
        if (e.target.closest('button, a, input, textarea, select') || String(window.getSelection && window.getSelection()).trim()) return;
        select(i, false, true);
        open.focus({ preventScroll: true });
        kartIpucu();
      });
      row.addEventListener('focusin', () => { if (sel !== i) select(i, false); });
      return row;
    }

    function item(r, i, toks, keys, extra) {
      if (quick) return quickItem(r, i, toks, keys, extra);
      const st = stateOf(r);
      const { ekranBtn, open } = acmaDugmeleri(r, i);
      const hasYeni = yeniMap.has(r.key);
      const son = !hasYeni && !filter.onlyDurusma ? sonLine(r) : null;
      let row;
      const menuWrap = kartMenusu(r, i, () => row);
      row = el('article', { class: 'item' + (st.cls ? ' ' + st.cls : '') + (i === sel ? ' sel' : ''), 'data-key': r.key, 'data-idx': String(i),
        'aria-current': i === sel ? 'true' : null, 'aria-label': `${r.dosyaNo} ${cleanBirim(r.birimAdi)}` },
        el('div', { class: 'ihead' },
          el('div', { class: 'ititle' },
            el('span', { class: 'file-number' }, highlight(r.dosyaNo, toks)),
            el('span', { class: 'pill st ' + st.cls, title: st.tarih ? `${st.label} · ${fmtTrDate(st.tarih)}` : st.label }, st.label),
            turEtiket(r),
            hasYeni ? el('span', { class: 'pill new' }, 'Yeni evrak') : null,
            teyitRozeti(r)),
          ...fileTools(r), menuWrap),
        fileTags(r),
        el('div', { class: 'birim' }, highlight(cleanBirim(r.birimAdi), toks)),
        masked() ? remindLine(notes[r.key]) : noteBlock(r, toks),
        durLine(r) || islemLine(r),
        extra || null,
        partyBlock(r, toks, keys),
        !masked() && !filter.onlyDurusma ? evrakBlock(r, toks) : null,
        masked() ? null : son,
        el('div', { class: 'ifoot' }, ekranBtn, open));
      kartSecimi(row, i, open);
      return row;
    }

    // Kartın açma düğmeleri: “Legaluga ile aç” (dosya ekranı varsa) ve “UYAP’tan aç”. Dosya kartı ile duruşma kartı ortak kullanır.
    function acmaDugmeleri(r, i) {
      // Legaluga ile aç her zaman Evrak sekmesini açar; görülmemiş yeni evraklar önce gelir.
      const u = unseenEvrak(r, goruldu);
      const ekranBtn = opts.onDosyaPanel ? el('button', { class: 'btn sm legaluga-open' + (i === sel ? ' primary' : ''), 'data-focus': 'ekran',
        title: (u.length ? 'Yeni evrakla açılır. ' : 'Evrak sekmesiyle açılır. ') + (r.yargiTuru === CBS.kod
          ? 'Dosyanın özeti ve evrakı tek ekranda' + (r.incelemeIzni === false ? '; evrak, savcı onayından sonra görünür' : '')
          : 'Dosyanın özeti, evrakı ve Safahat tek ekranda') },
      brandLogo(), el('span', null, 'Legaluga ile aç' + (u.length ? ` · ${fmtNum(u.length)} yeni` : ''))) : null;
      if (ekranBtn) ekranBtn.addEventListener('click', e => {
        e.stopPropagation();
        opts.onDosyaPanel(r, 'evrak', yeniBaglam(r));
      });
      const busyText = busy.get(r.key);
      const open = el('button', { class: 'btn sm open' + (i === sel && !ekranBtn ? ' primary' : ''), 'data-focus': 'open', 'aria-busy': busyText ? 'true' : null,
        title: 'Dosyayı UYAP’ta Pencere Görünümü ile aç (Enter · orta tık: yeni sekme)' }, icon('external'), el('span', null, busyText || 'UYAP’tan aç'));
      open.addEventListener('click', e => { e.stopPropagation(); if (e.ctrlKey || e.metaKey) { e.preventDefault(); openRecord(r, { newTab: true }); } else openRecord(r); });
      open.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); } });
      open.addEventListener('auxclick', e => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); openRecord(r, { newTab: true }); } });
      return { ekranBtn, open };
    }

    // Karta tıklamak kartı seçer ve açma düğmesine odaklar (Enter bu kartı açar); kart içindeki denetimler ve metin seçimi hariç.
    function kartSecimi(row, i, open) {
      row.addEventListener('click', e => {
        if (e.target.closest('button, a, input, textarea, select') || String(window.getSelection && window.getSelection()).trim()) return;
        select(i, false, true);
        open.focus({ preventScroll: true });
        kartIpucu();
      });
      row.addEventListener('focusin', () => { if (sel !== i) select(i, false); });
    }

    // Karta tıklamanın artık dosyayı açmadığı bir kez söylenir.
    function kartIpucu() {
      if (pref('kartIpucu', false)) return;
      // İpucu bir “Geri al” bildirimi yüzünden gösterilemediyse hakkı tüketilmez; sonraki kart seçiminde yeniden denenir.
      if (infoNotice('Kart seçildi. Dosyayı açmak için “UYAP’tan aç” düğmesine ya da Enter’a basın.', '', { label: 'Tamam', fn: () => setNotice('') })) setPref('kartIpucu', true).catch(() => {});
    }

    // Seçim odaktan ayrı çizilir. Fare imleci seçimi değiştirmez; ↑ ↓ ile seçilince ekran okuyucuya kısa özet okunur.
    function select(i, scroll, announce) {
      const rows = list.querySelectorAll('.item');
      if (!rows.length) return;
      sel = Math.max(0, Math.min(i, rows.length - 1));
      rows.forEach((row, k) => {
        const on = k === sel;
        row.classList.toggle('sel', on);
        if (on) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
        const ekran = row.querySelector('.ifoot [data-focus="ekran"]');
        for (const b of row.querySelectorAll('.ifoot .open, .ifoot [data-focus="ekran"]')) b.classList.toggle('primary', on && (!ekran || b === ekran));
      });
      if (scroll) rows[sel].scrollIntoView({ block: 'nearest' });
      const r = current[sel];
      if (announce && r) { lastSaid = ''; live.textContent = `${sel + 1}/${current.length} · ${r.dosyaNo} · ${cleanBirim(r.birimAdi)}`; }
    }

    // Açılmakta olan dosyanın düğmesi "Açılıyor · 2/4" yazar (sabit panelde; UYAP sayfasındaki akış bildirir).
    function setBusy(key, text) {
      if (text) busy.set(key, text); else busy.delete(key);
      for (const card of list.querySelectorAll('.item')) {
        if (card.dataset.key !== key) continue;
        const b = card.querySelector('.ifoot .open');
        if (!b) continue;
        b.lastChild.textContent = text || 'UYAP’tan aç';
        if (text) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
      }
    }

    // Çizimden önce listedeki odağın yeri: kart içindeyse kart ve denetimi; kart dışındaki liste denetimiyse (sıralama,
    // “Daha fazla göster”) data-focus adı. Listede değilse ya da adsız denetimdeyse null.
    function odakYeri(act) {
      if (!act || !list.contains(act)) return null;
      const card = act.closest('.item');
      if (card) return { key: card.dataset.key, idx: card.dataset.idx, f: act.dataset.focus || '' };
      return act.dataset.focus ? { denetim: act.dataset.focus } : null;
    }
    const gorunur = (x, kap) => { for (let p = x; p && p !== kap; p = p.parentElement || p.parentNode) if (p.hidden) return false; return true; };
    function odagiGeriYukle(rn, restore) {
      const byFocus = (kap, f) => f && kap && [...kap.querySelectorAll('[data-focus]')].find(x => x.dataset.focus === f && gorunur(x, kap));
      let target;
      if (restore.denetim) target = byFocus(list, restore.denetim);
      else {
        const cards = [...list.querySelectorAll('.item')];
        const next = cards.find(x => x.dataset.key === restore.key && x.dataset.idx === restore.idx) || cards.find(x => x.dataset.key === restore.key);
        // Silinen notun yerine seçenekler düğmesine dönülür; hiçbiri yoksa kartın açma düğmesine.
        target = next && (byFocus(next, restore.f) || (restore.f === 'noteline' && byFocus(next, 'more')) || next.querySelector('.ifoot .open'));
      }
      if (target) { target.focus({ preventScroll: true }); if (!restore.denetim) target.scrollIntoView({ block: 'nearest' }); }
      else if (!list.contains(rn.activeElement)) input.focus({ preventScroll: true });
    }

    // yalnizDizin: çizimin tek nedeni dizin olayı; gösterilen kartlar değişmediyse liste yeniden kurulmaz (renderList).
    // sekmeler false: sekme satırını hemen önce renderFilters kurdu; olay başına bir kez kurulur.
    function render({ yalnizDizin = false, sekmeler = true } = {}) {
      btnPrivacy.hidden = optionsPage || !loaded || !records.length;
      if (syncSetup()) { btnPrivacy.hidden = true; return; }
      if (optionsPage) return;   // ayarlar sayfasında liste yok
      guncelleBasligi();
      const rn = root.getRootNode();
      const restore = odakYeri(rn && rn.activeElement);
      if (renderList(yalnizDizin, sekmeler) === false) return;   // liste yerinde kaldı; odak da yerinde
      if (restore) odagiGeriYukle(rn, restore);
    }

    let lastSaid = '';
    function say(text) {
      if (text === lastSaid) return;
      lastSaid = text;
      live.textContent = text;
    }

    // Son kurulan kart listesinin imzası: kartta görünen her durum (kayıtlar, toplam, yeni evrak, not ve hatırlatması,
    // duruşma satırı, gün, sorgu, filtre, sıralama, sayfa). Kart listesi dışındaki çizimde (boş liste, kişi, duruşmalar) null.
    let listeImzasi = null;
    function kartImzasi(gosterilen, res, keys, sonAcilan, home) {
      return JSON.stringify([todayIso(), input.value, filter, prefs, shownLimit, res.total, res.tokens, keys, sonAcilan, quick,
        home?.fav.length, home?.due.length, tagEditor, editing, [...noteDrafts.keys()], [...expandedEvrak], [...allParties],
        gosterilen.map(r => [r, yeniMap.get(r.key) || 0, notes[r.key] || '', (durusmaByKey.get(r.key) || []).map(d => [d, cakismalar.get(d.id) || null])])]);
    }

    // yalnizDizin ve gösterilen kartların imzası değişmediyse liste olduğu gibi kalır (düğümler, odak, açık sıralama menüsü,
    // metin seçimi); yalnız sekme satırı güncellenir ve false döner (çizen dallar değer döndürmez).
    function renderList(yalnizDizin = false, sekmeler = true) {
      // Sekme sayaçları aralık, gizleme ve filtre değişince de güncel kalsın. Savcılık görünümünde renderFilters kaybolan
      // il/birim seçimini sekme satırından sonra temizleyebilir; sayaçlar yeniden hesaplanır.
      if (sekmeler || cbsOnly()) renderViews();
      const scroll = list.scrollTop;
      btnQClear.hidden = !input.value;
      views.hidden = optionsPage || !loaded || (!records.length && !durusmaMeta) || !!person || !settings.hidden || (quick && !views.childElementCount);
      filters.hidden = quick || optionsPage || !records.length || !!person || !settings.hidden || filter.onlyDurusma;
      const kartlar = loaded && !(dizinBayat && !records.length) && !person && !filter.onlyDurusma && records.length > 0;
      const keys = kartlar ? myKeys(myName()) : null;
      const q = input.value;
      const res = kartlar ? search(records, q, { myName: myName(), notes, filter, yeni: yeniMap, gizli, vekilAra: pref('vekilAra', true), sort: pref('siralama', 'relevance'), limit: shownLimit }) : null;
      const sonAcilan = kartlar && !res.tokens.length && !res.total && filter.durum === 'all' && !hasTurFilter() && !filter.onlyClient && !filter.onlyNew && !filter.onlyNote;
      let gosterilen = [];
      if (sonAcilan) {
        const byKey = new Map(records.map(r => [r.key, r]));
        gosterilen = recent.map(k => byKey.get(k)).filter(r => r && !gizli[r.key]);
      } else if (kartlar) gosterilen = res.items;
      const home = kartlar && !q && viewName() === 'files' ? deskData() : null;
      const imza = gosterilen.length && !desk ? kartImzasi(gosterilen, res, keys, sonAcilan, home) : null;
      if (yalnizDizin && imza && imza === listeImzasi) { current = gosterilen; return false; }
      listeImzasi = imza;
      for (const draft of noteDrafts.values()) draft.rich?.destroy?.();
      closeCardMenu();
      list.replaceChildren();
      current = [];
      if (!loaded || (dizinBayat && !records.length)) {   // kapalı açılan panelin dizini gösterimde okunur
        list.append(dizinHatasi
          ? el('div', { class: 'empty', role: 'alert' }, el('p', null, 'Dosyalarınız okunamadı.'), el('button', { class: 'btn sm', onclick: dizinYenidenDene }, 'Tekrar dene'))
          : el('div', { class: 'empty', role: 'status' }, 'Dosyalarınız hazırlanıyor…'));
        return;
      }
      // Araya giren yeniden çizim (depo olayı, tarama) bu görünümlerde de listeyi başa sarmaz.
      if (person) { renderPerson(); list.scrollTop = scroll; return; }
      if (filter.onlyDurusma) { renderDurusmalar(); list.scrollTop = scroll; return; }
      if (!records.length) {
        const run = running();
        const go = el('button', { class: 'btn primary', disabled: run }, run ? 'İlk güncelleme sürüyor…' : 'Şimdi güncelle');
        go.addEventListener('click', () => { setNotice(''); opts.onUpdate(false); });
        list.append(el('div', { class: 'onboard' },
          el('b', null, 'Başlamak için'),
          el('ol', null,
            el('li', null, 'UYAP Avukat Portalı’na e-imza ile giriş yapın.'),
            el('li', null, '“Şimdi güncelle”ye basın. Vekili olduğunuz dosyaların listesi, taraf adları, vekilleri ve duruşmalarınız UYAP’tan alınıp bu Chrome profilinde şifreli saklanır. Bu bilgiler başka bir sunucuya gönderilmez. Evrak ve banka cevabı araçları, seçtiğiniz belgeleri tarayıcınızda işler. Banka sorgusu ayrıca siz başlatınca, UYAP’ın uygunluk ve ücret kontrolünden sonra çalışır; ücrete ayrıca onay sorulur. İlk güncelleme birkaç dakika sürebilir.'),
            el('li', null, 'Ad, soyad, dosya no veya mahkeme yazın; “UYAP’tan aç” ile dosya UYAP’ta açılır.')),
          go,
          el('p', { class: 'gizlilik' }, 'Ayrıntılar: ', el('a', { href: 'https://github.com/hasanimer/legaluga-uyap-ui/blob/main/docs/PRIVACY.md', target: '_blank', rel: 'noopener' }, 'gizlilik politikası'), '.')));
        return;
      }
      if (home) {
        deskHome(keys, home);
        if (desk) { filters.hidden = true; list.scrollTop = scroll; return; }
      }
      say(`${fmtNum(res.total)} dosya bulundu.`);
      const sortSelect = el('select', { class: 'sort', 'data-focus': 'sort', 'aria-label': 'Dosya sıralaması' },
        [['relevance', 'En uygun'], ['newest', 'Açılış: yeniden eskiye'], ['fileNo', 'Dosya no: büyükten küçüğe']].map(([value, label]) => el('option', { value }, label)));
      sortSelect.value = pref('siralama', 'relevance');
      sortSelect.addEventListener('change', async () => {
        sel = 0; shownLimit = LIMIT;
        // Kayıt hatasında yeniden çizim kayıtlı sıralamayı geri getirir.
        await tercihYaz({ siralama: sortSelect.value }, null, 'Sıralama tercihi kaydedilemedi. Tekrar deneyin.');
        render(); list.querySelector('.sort')?.focus();
      });
      if (sonAcilan) {
        current = gosterilen;
        if (!current.length) {
          const openFiles = quick ? null : el('button', { class: 'btn sm' }, 'Açık dosyalar');
          if (openFiles) openFiles.addEventListener('click', () => { filter.durum = 'acik'; renderFilters(); render(); input.focus(); });
          const hearings = el('button', { class: 'btn sm' }, 'Duruşmalarım');
          hearings.addEventListener('click', quick ? () => opts.onView('hearings') : showDurusmalar);
          list.append(el('div', { class: 'empty' }, el('strong', null, 'Dosyanızı kolayca bulun'),
            el('p', null, `${fmtNum(records.length)} dosya hazır. Bir isim, dosya numarası veya mahkeme yazın.`),
            el('div', { class: 'quick-actions' }, openFiles, hearings)));
          return;
        }
        say(`${fmtNum(current.length)} son açılan dosya.`);
        list.append(el('div', { class: 'section' }, el('b', null, 'Son açılanlar'), el('span', null, 'Kaldığınız yerden devam edin')));
      } else {
        current = res.items;
        if (!res.total) {
          const narrowed = filter.durum !== 'all' || hasTurFilter() || filter.onlyClient || filter.onlyNew || filter.onlyNote;
          let text = 'Eşleşen dosya yok.';
          let action = narrowed ? { label: 'Filtreleri kaldır', fn: () => { clearFilters(); renderFilters(); render(); } } : null;
          if ((filter.onlyNew || filter.onlyNote) && res.tokens.length) action = { label: 'Tüm dosyalarda ara', fn: () => {
            filter.onlyNew = false; filter.onlyNote = false; clearFilters(); renderFilters(); render(); input.focus();
          } };
          if (filter.onlyNote && !res.tokens.length && activeFilterCount() === 0) {
            text = 'Henüz notu olan dosya yok.';
            action = { label: 'Dosyalarıma dön', fn: () => { switchView('files'); input.focus(); } };
          }
          if (filter.onlyNew && !res.tokens.length) {
            ({ text, action } = yeniEvrakBos());
          }
          const box = el('div', { class: 'empty' }, el('strong', null, text),
            res.tokens.length ? el('p', null, running()
              // Taraf bilgisi henüz alınmamış dosya adla bulunamaz: tarama sürerken boş sonuç kesin sayılmaz.
              ? 'Tarama sürüyor; taraf bilgileri henüz alınmamış dosyalar adla bulunamayabilir. Tarama bitince yeniden deneyin.'
              : 'Adın bir bölümünü veya dosya numarasını deneyin. Türkçe karakter kullanmanız gerekmez.') : null);
          // Arama gizlenen dosyalarla eşleşiyorsa söylenir: gizlenen dosya iz bırakmadan kaybolmasın.
          const gizliEslesen = res.tokens.length && Object.keys(gizli).length
            ? search(records, q, { myName: myName(), notes, filter, yeni: yeniMap, vekilAra: pref('vekilAra', true), limit: Infinity }).items.filter(x => gizli[x.key]) : [];
          if (gizliEslesen.length) {
            const goster = el('button', { class: 'btn', 'data-gizli-goster': '' }, gizliEslesen.length === 1 ? 'Gizlemeyi kaldır' : 'Gizlemeleri kaldır');
            goster.addEventListener('click', async () => { await unhideFiles(gizliEslesen.map(x => x.key)); input.focus(); });   // düğme yeniden çizimde kalkar; odak panelde kalsın
            box.append(el('p', { class: 'gizli-eslesme' }, `Gizlediğiniz ${fmtNum(gizliEslesen.length)} dosya bu aramayla eşleşiyor.`), goster);
          }
          if (action) {
            const b = el('button', { class: 'btn' }, action.label);
            b.addEventListener('click', action.fn);
            box.append(b);
          }
          list.append(box);
          return;
        }
        const total = el('span', null, el('b', null, `${fmtNum(res.total)} sonuç`));
        let eylem = null;
        if (filter.onlyNew) {
          const tumu = () => search(records, q, { myName: myName(), notes, filter, yeni: yeniMap, gizli, vekilAra: pref('vekilAra', true), sort: pref('siralama', 'relevance'), limit: Infinity }).items;
          const all = el('button', { class: 'btn sm', title: 'Listelenen dosyaların yeni evraklarını görüldü olarak işaretle' }, icon('check'), 'Tümünü görüldü say');
          all.addEventListener('click', () => markSeen(tumu().map(r => r.key), true));
          // Sırayla oku: dosyalar bu listedeki sırayla dosya ekranında açılır; her dosyanın sonunda görüldü sayılabilir
          // (kendiliğinden işaretlenmez).
          const oku = opts.onSiraylaOku ? el('button', { class: 'btn sm primary', title: 'Yeni evrakları dosya dosya, bu listedeki sırayla açar' }, icon('doc'), 'Sırayla oku') : null;
          if (oku) oku.addEventListener('click', () => {
            const kuyruk = tumu().map(r => ({ record: r, baglam: yeniBaglam(r) })).filter(x => x.baglam);
            if (kuyruk.length) opts.onSiraylaOku(kuyruk);
          });
          eylem = el('div', { class: 'section eylem' }, oku, all);
        }
        list.append(el('div', { class: 'section' }, total, quick ? null : sortSelect));
        if (eylem) list.append(eylem);   // Yeni evrak: Sırayla oku ve Tümünü görüldü say ayrı satırda
      }
      if (sel >= current.length) sel = 0;
      current.forEach((r, i) => list.append(item(r, i, res.tokens, keys)));
      if (res.tokens.length && !pref('vekilAra', true)) list.append(el('div', { class: 'more' }, 'Karşı taraf vekillerinde arama kapalı (Ayarlar).'));
      if (quick && current.length) list.append(el('div', { class: 'more' }, 'Evrak, Safahat ve notlar UYAP’taki Legaluga panelinde.'));
      if (res.total > current.length) {
        const more = el('button', { class: 'btn sm load-more', 'data-focus': 'loadmore' }, `Daha fazla göster · ${fmtNum(current.length)} / ${fmtNum(res.total)}`);
        more.addEventListener('click', () => {
          const previous = current.length;
          shownLimit += LIMIT; render();
          list.querySelectorAll('.item')[previous]?.querySelector('button')?.focus();
        });
        list.append(more);
      }
      list.scrollTop = scroll;
    }

    // Yeni evrakı olmayan görünüm: evrakı filtre gizliyorsa o söylenir; takip ya da kapsam taramaya izin vermiyorsa çalışmayacak bir
    // Güncelle yerine ilgili ayar gösterilir.
    function yeniEvrakBos() {
      const gizlenen = filtreninGizledigi(key => yeniMap.has(key)).length;
      if (gizlenen) return { text: `Seçili filtrelerde yeni evrak yok; filtre dışındaki ${fmtNum(gizlenen)} dosyada var.`,
        action: { label: 'Filtreleri kaldır', fn: () => { clearFilters(); renderFilters(); render(); } } };
      const takip = { label: 'Takibi ayarla', fn: () => openSettingsAt('evrakTakip') };
      if (!evrakTracked) return { text: 'Evrak takibi henüz açılmadı.', action: takip };
      if (evrakTakipKapali()) return { text: 'Evrak takibi kapalı.', action: takip };
      if (prefs.taramaDurum === 'kapali') return { text: 'Tarama kapsamında açık dosyalar taranmıyor.', action: { label: 'Tarama kapsamını aç', fn: () => openSettingsAt('taramaDurum') } };
      return { text: 'Son güncellemeden bu yana yeni evrak yok.', action: { label: 'Güncelle', fn: evrakTara } };
    }

    // ------------------------------------------------ müvekkil kartı

    function openPerson(name) {
      tagEditor = '';
      person = { name };
      personLimit = LIMIT;
      editing = null;
      sel = 0;
      render();
      list.scrollTop = 0;
      list.querySelector('.person button')?.focus();
    }

    function closePerson() {
      person = null;
      sel = 0;
      render();
      input.focus();
    }

    function renderPerson() {
      const keys = myKeys(myName());
      const files = personFiles(records, person.name, myName()).filter(f => !gizli[f.r.key]);
      const acik = files.filter(f => f.r.sorguDurum !== 1).length;
      const muvekkil = files.filter(f => f.roller.some(x => x.muvekkil));
      const diger = files.filter(f => !f.roller.some(x => x.muvekkil));
      const roller = new Map();
      for (const f of files) for (const x of f.roller) roller.set(x.rol, (roller.get(x.rol) || 0) + 1);

      const back = el('button', { class: 'btn sm', title: 'Aramaya dön (Esc)' }, icon('back'), 'Geri');
      back.addEventListener('click', closePerson);
      const copyAll = el('button', { class: 'btn sm', title: 'Bu kişinin tüm dosyalarının künyelerini alt alta kopyala' }, icon('copy'), 'Künyeleri kopyala');
      copyAll.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(files.map(f => kunyeOf(f.r)).join('\n'));
          copyAll.replaceChildren(icon('check'), 'Kopyalandı');
        } catch { copyAll.textContent = 'Kopyalanamadı'; }
      });
      const head = el('div', { class: 'person' },
        el('div', { class: 'kind' }, muvekkil.length ? 'Müvekkil kartı' : 'Kişi kartı'),
        el('div', { class: 'top' }, el('b', null, trTitle(person.name)), back),
        el('div', { class: 'sum' }, files.length
          ? `${fmtNum(files.length)} dosya · ${fmtNum(acik)} açık · ${fmtNum(files.length - acik)} kapalı` +
            (roller.size ? ' — ' + [...roller].map(([rol, n]) => `${rol} (${n})`).join(', ') : '')
          : 'Bu adla kayıtlı dosya bulunamadı.'),
        muvekkil.length && diger.length
          ? el('div', { class: 'warn' }, `Dikkat: ${fmtNum(diger.length)} dosyada müvekkiliniz olarak değil, başka bir tarafın ya da vekilin tarafında geçiyor. Aynı adlı farklı bir kişi de olabilir; dosyaları kontrol edin.`)
          : null,
        files.length ? el('div', { class: 'row' }, copyAll) : null,
        el('div', { class: 'hint' }, 'UYAP taraf listesinde kimlik numarası yer almadığından aynı ad-soyada sahip farklı kişiler birlikte listelenebilir.'));
      list.append(head);
      // Binlerce dosyada geçen taraf (banka, şirket) için kartlar sayfa sayfa çizilir; özet ve kopyalama tüm dosyaları kapsar.
      const shown = files.slice(0, personLimit);
      current = shown.map(f => f.r);
      if (sel >= current.length) sel = 0;
      shown.forEach((f, i) => {
        const bizde = f.roller.some(x => x.muvekkil);
        const rolText = f.roller.map(x => x.rol + (x.muvekkil ? ' · müvekkiliniz' : '')).join(', ');
        list.append(item(f.r, i, [], keys, el('div', { class: 'rolein' + (bizde ? '' : ' other') }, `Bu dosyada: ${rolText}`)));
      });
      if (files.length > shown.length) {
        const more = el('button', { class: 'btn sm load-more', 'data-focus': 'loadmore' }, `Daha fazla göster · ${fmtNum(shown.length)} / ${fmtNum(files.length)}`);
        more.addEventListener('click', () => {
          const previous = current.length;
          personLimit += LIMIT; render();
          list.querySelectorAll('.item')[previous]?.querySelector('button')?.focus();
        });
        list.append(more);
      }
    }

    // ------------------------------------------------ kayıt işlemleri

    async function openRecord(r, openOpts) {
      recent = [r.key, ...recent.filter(k => k !== r.key)].slice(0, SON_ACILAN_MAX);
      // Son açılanlar listesi yazılamazsa dosya yine açılır. Yazım açılıştan önce başlar: popup açılışın sonunda kapanır.
      // UHDStorage varken dosya depo kuyruğunda başa alınır; başka sekmenin açtığı dosya listeden düşmez.
      (async () => (globalThis.UHDStorage ? UHDStorage.pushRecent(r.key, SON_ACILAN_MAX) : chrome.storage.local.set({ uhdRecent: recent })))().catch(() => {});
      if (openOpts) opts.onOpen(r, openOpts);
      else opts.onOpen(r);
    }

    // Boş metin notu siler. Silinen not “Geri al” ile önceki metniyle (biçim işaretleri dahil) geri yazılır; arada aynı
    // dosyaya yeni not yazıldıysa o not ezilmez. bildirimsiz: geri almayı çağıran ekran kendi sunar (dosya ekranı).
    async function saveNote(key, text, { bildirimsiz = false } = {}) {
      const before = notes;
      const next = { ...notes };
      const onceki = notes[key] || '';
      text = text.trim();
      if (text) next[key] = text; else delete next[key];
      notes = next;
      render();
      try {
        const saved = await globalThis.UHDStorage.mergeNote(key, text);
        if (notes === next) { notes = saved; render(); }
        if (!text && onceki && !bildirimsiz) setNotice('Not silindi.', '', { label: 'Geri al', undo: true, fn: async () => {
          if (notes[key]) return setNotice('Bu dosyaya yeni bir not yazılmış; silinen not geri yüklenmedi.');
          // Veriler bu arada silindiyse (başka sekmede “Tüm verileri sil”) dosya artık yoktur; not geri yazılmaz.
          if (!records.some(r => r.key === key)) return setNotice('Dosya artık listede yok; silinen not geri yüklenmedi.');
          setNotice('');
          await saveNote(key, onceki);
        } });
      } catch (error) {
        if (notes === next) { notes = before; render(); }
        setNotice('Not kaydedilemedi. Lütfen yeniden deneyin.', 'err');
        throw error;
      }
    }

    function exportCsv() {
      const keys = myKeys(myName());
      const rows = [['Dosya No', 'Birim', 'Yargı Türü', 'Dosya Türü', 'Durum', 'Açılış', 'Müvekkil', 'Diğer Taraflar', 'Karşı Taraf Vekilleri', 'Son Evrak', 'Sonraki Duruşma', 'Not', 'Not Hatırlatma']];
      const sorted = [...records].sort((a, b) =>
        (a.yargiTuruAdi || '').localeCompare(b.yargiTuruAdi || '', 'tr') ||
        (a.birimAdi || '').localeCompare(b.birimAdi || '', 'tr') ||
        (a.acilisTs || 0) - (b.acilisTs || 0));
      for (const r of sorted) {
        const ps = r.taraflar || [];
        const clients = ps.filter(p => isClient(p, keys));
        const others = ps.filter(p => !isClient(p, keys));
        const vek = [...new Set(others.flatMap(p => p.vekil || []))];
        rows.push([
          r.dosyaNo, r.birimAdi, r.yargiTuruAdi, r.dosyaTur, r.durum, r.acilis,
          clients.map(p => `${p.adi}${p.rol ? ' (' + p.rol + ')' : ''}`).join(', '),
          others.map(p => `${p.rol ? p.rol + ': ' : ''}${p.adi}`).join('; '),
          vek.join(', '),
          sonText(r),
          (d => (d ? `${gunSaat(d, false)} ${d.islem}${durusmaYapilmaz(d) ? ` (${d.sonuc})` : ''}` : ''))(siradakiDurusma(durusmaByKey.get(r.key))),
          globalThis.UHD.noteText(notes[r.key] || ''),
          fmtIso(globalThis.UHD.noteRemind(notes[r.key] || ''))
        ]);
      }
      const csv = '﻿' + rows.map((row, r) => row.map((v, i) => (r > 0 && i === 0 ? csvDosyaNo(v) : csvCell(v))).join(';')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const d = new Date();
      const a = el('a', { href: url, download: `uyap-dosyalar-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    // ------------------------------------------------ durum satırı

    let statusStopState = null, statusUpdateState = null;
    // Durdurulurken yarım kalan evrak taramasının beklettiği güncelleme de sürdürülebilir.
    const guncellemeYarida = () => !running() && !!pendingJob && (!pendingJob.stop || !!pendingJob.onceki);
    const evrakTakipKapali = () => typeof prefs.evrakTakip === 'boolean' ? !prefs.evrakTakip : !!prefs.evrakKapali;
    // Yeni evrak listesi ekrandayken (üstünde Ayarlar, kişi kartı ya da indirmeler yokken) Güncelle yalnız yeni evrak arar; yarıda kalan
    // genel güncelleme varsa alt çubuk yine onu sürdürür.
    const evrakGuncelle = () => filter.onlyNew && settings.hidden && !person && !(hasDownloads && !downloadArea.hidden) &&
      evrakTracked && !evrakTakipKapali() && prefs.taramaDurum !== 'kapali' && !guncellemeYarida();
    const evrakTara = () => { setNotice(''); opts.onUpdate(false, true); };
    function guncelleBasligi() {
      btnUpdate.title = guncellemeYarida() ? 'Yarıda kalan güncellemeyi kaldığı yerden sürdürür.'
        : evrakGuncelle() ? 'Yalnız kayıtlı açık dosyalarınızda yeni evrak arar. Dosya listesi ve duruşmalar için Dosyalar görünümündeki Güncelle’yi kullanın.'
          : 'Dosya listesini, yeni dosyaların taraflarını ve duruşmaları UYAP’tan yeniler.';
    }
    // UYAP'taki ad okunamadı, sekme kullanıcının onayını bekliyor (hesap-kimligi.js): yarıda kalan iş kendiliğinden sürmez. Yalnız
    // “Sürdür” ile devam eden işin (durduruldu, doğrulama, hata) kendi metni kalır. Popup ve Ayarlar sayfası bunu onayIzle (tabs.js) ile öğrenir.
    function onayMetni() {
      if (!opts.onayBekler?.() || !guncellemeYarida() || ['kullanici', 'dogrulama', 'hata'].includes(pendingJob.paused)) return '';
      return pendingJob.setupPending ? 'İlk tarama onayınızı bekliyor.' : 'Güncelleme onayınızı bekliyor.';
    }
    function renderStatus() {
      if (document.hidden || (opts.isVisible && !opts.isVisible())) return;
      const run = running();
      if (!run) stopping = false;
      const paused = guncellemeYarida();
      if (optionsPage) root.querySelector('footer').hidden = !run && !paused;
      btnStop.hidden = !run && !paused;
      if (evrakHazirla) evrakHazirla.hidden = run || paused;
      btnStop.setAttribute('aria-disabled', String(run && stopping));   // disabled odağı düşürürdü
      const stopState = paused ? 'cancel' : stopping ? 'stopping' : 'stop';
      if (statusStopState !== stopState) {
        btnStop.replaceChildren(icon(paused ? 'x' : 'stop'), el('span', null, paused ? 'İptal et' : stopping ? 'Durduruluyor…' : 'Durdur'));
        statusStopState = stopState;
      }
      btnStop.title = paused ? pendingJob?.setupPending ? 'Bağlantı bekleyen ilk taramayı iptal eder.' : 'Yarıda kalan güncellemeyi bırakır; o ana kadar alınan bilgiler saklı kalır.' : 'Güncellemeyi durdurur; sonra “Sürdür” ile kaldığı yerden devam edebilirsiniz.';
      btnUpdate.hidden = run || (quick && !paused);
      const updateState = paused ? 'resume' : 'update';
      if (statusUpdateState !== updateState) {
        btnUpdate.replaceChildren(icon('sync'), el('span', null, paused ? 'Sürdür' : 'Güncelle'));
        statusUpdateState = updateState;
      }
      guncelleBasligi();
      const onay = onayMetni(), err = !run && !onay && !!(progress && progress.error);
      statusText.classList.toggle('err', err);
      status.hidden = !run || !progress.total;
      bar.hidden = status.hidden;
      if (run) {
        let text = progress.text || 'Güncelleniyor…';
        if (progress.adim && progress.adimlar) text = `Adım ${progress.adim}/${progress.adimlar} · ${text}`;
        if (progress.total && progress.done && progress.phaseStart) {
          const perItem = (Date.now() - progress.phaseStart) / progress.done;
          const min = Math.ceil(perItem * (progress.total - progress.done) / 60000);
          text += ` · kalan ~${min} dk`;
        }
        statusText.textContent = text;
        barFill.style.width = progress.total ? `${Math.round(100 * progress.done / progress.total)}%` : '0';
        bar.setAttribute('aria-valuenow', String(progress.total ? Math.min(100, Math.round(100 * progress.done / progress.total)) : 0));
      } else {
        const son = meta.tamamAt || meta.updatedAt;
        const last = son ? `Son güncelleme: ${fmtAgo(son)} (${fmtDate(son)})` : dizinBayat ? '' : 'Henüz güncelleme yapılmadı.';
        const recentText = progress && progress.text && progress.endedAt && (paused || err || Date.now() - progress.endedAt < 3600000);
        statusText.textContent = onay || (pendingJob?.setupPending ? progress?.text || 'İlk tarama UYAP bağlantısını bekliyor.' : recentText ? `${progress.text} · ${fmtAgo(progress.endedAt)}` : last);
      }
      statusText.title = statusText.textContent;
    }

    // ------------------------------------------------ gizlenen dosyalar

    // Yazılamazsa bellek, arada başka değişiklik gelmediyse önceki hâline döner: görünüm depoyla ayrışmaz. UHDStorage varken
    // yalnız değişen anahtar depo kuyruğunda yamalanır; başka sekmede gizlenen ya da gösterilen dosya ezilmez.
    async function hideFile(r) {
      const onceki = gizli, next = { ...gizli, [r.key]: { dosyaNo: r.dosyaNo, birimAdi: r.birimAdi, at: Date.now() } };
      gizli = next;
      try {
        if (globalThis.UHDStorage) await UHDStorage.patchMap({ key: 'uhdGizli', set: { [r.key]: next[r.key] } });
        else await chrome.storage.local.set({ uhdGizli: next });
      }
      catch {
        if (gizli === next) gizli = onceki;
        return setNotice('Dosya gizlenemedi. Tekrar deneyin.', 'err');
      }
      render();
      setNotice(`${r.dosyaNo} ${cleanBirim(r.birimAdi)} aramalarda gösterilmeyecek.`, '', { label: 'Geri al', undo: true, fn: () => unhideFile(r.key) });
    }

    const unhideFile = key => unhideFiles([key]);
    async function unhideFiles(keys) {
      const onceki = gizli, next = { ...gizli };
      for (const key of keys) delete next[key];
      gizli = next;
      try {
        if (globalThis.UHDStorage) await UHDStorage.patchMap({ key: 'uhdGizli', remove: keys });
        else await chrome.storage.local.set({ uhdGizli: next });
      }
      catch {
        if (gizli === next) gizli = onceki;
        return setNotice('Dosya yeniden gösterilemedi. Tekrar deneyin.', 'err');
      }
      setNotice('');
      if (!settings.hidden) ayarlariCiz();
      render();
    }

    // ------------------------------------------------ yedek

    // dene verilirse parola pencere kapanmadan sınanır: hata pencerenin içinde gösterilir, kullanıcı yeniden yazar.
    function backupPassword(repeat, dene) {
      return new Promise(resolve => {
        const id = `uhd-backup-${crypto.randomUUID()}`;
        // Açma penceresi okuma alt sınırını kullanır: yeni yedeğin sınırı yükselse de eski kısa parolalı yedek açılır.
        const minLength = repeat ? UHDVaultCrypto.BACKUP_PASSWORD_MIN_LENGTH : UHDVaultCrypto.BACKUP_PASSWORD_OPEN_MIN_LENGTH, maxLength = UHDVaultCrypto.BACKUP_PASSWORD_MAX_LENGTH;
        const dialog = el('dialog', { class: 'backup-password', 'aria-labelledby': id });
        const password = el('input', { type: 'password', autocomplete: repeat ? 'new-password' : 'current-password', minlength: String(minLength), maxlength: String(maxLength), required: true, 'data-backup-password': 'main' });
        const again = repeat ? el('input', { type: 'password', autocomplete: 'new-password', minlength: String(minLength), maxlength: String(maxLength), required: true, 'data-backup-password': 'again' }) : null;
        const error = el('p', { class: 'backup-error', role: 'alert' });
        const cancel = el('button', { type: 'button', class: 'btn' }, 'Vazgeç');
        const form = el('form', null,
          el('h3', { id }, repeat ? 'Yedek parolası belirleyin' : 'Yedeğin parolasını girin'),
          el('p', null, repeat ? `Yedek bu parolayla şifrelenir. En az ${minLength} karakter kullanın ve parolayı güvenli bir yerde saklayın; unutulursa yedek açılamaz.` : 'Parola yalnız bu cihazda yedeği açmak için kullanılır. Mevcut veriler, yedek doğrulanmadan değiştirilmez.'),
          el('label', null, 'Parola', password), again ? el('label', null, 'Parola tekrar', again) : null, error,
          el('div', { class: 'backup-actions' }, cancel, el('button', { type: 'submit', class: 'btn primary' }, repeat ? 'Şifreli yedekle' : 'Yedeği aç')));
        dialog.append(form); root.append(dialog);
        let ended = false;
        const done = value => {
          if (ended) return; ended = true;
          password.value = ''; if (again) again.value = '';
          dialog.close(); dialog.remove(); resolve(value);
        };
        cancel.addEventListener('click', () => done(null));
        dialog.addEventListener('keydown', event => event.stopPropagation());
        dialog.addEventListener('cancel', event => { event.preventDefault(); done(null); });
        dialog.addEventListener('close', () => done(null));
        let deniyor = false;
        form.addEventListener('submit', async event => {
          event.preventDefault();
          if (deniyor) return;
          if (password.value.length < minLength || password.value.length > maxLength) { error.textContent = `Parola ${minLength}–${maxLength} karakter olmalı.`; return; }
          if (again && password.value !== again.value) { error.textContent = 'Parolalar aynı değil.'; return; }
          if (!dene) { done(password.value); return; }
          deniyor = true; error.textContent = 'Yedek açılıyor…';
          let sonuc;
          try { sonuc = await dene(password.value); }
          catch (e) {
            if (ended) return;
            error.textContent = e?.message || 'Yedek açılamadı.';
            password.value = ''; password.focus();
            return;
          } finally { deniyor = false; }
          done({ sonuc });
        });
        dialog.showModal(); password.focus();
      });
    }

    async function exportBackup() {
      try {
        const password = await backupPassword(true); if (password === null) return;
        const data = evrakIziniGom(checkBackup({ app: BACKUP_APP, format: BACKUP_FORMAT, data: await chrome.storage.local.get(BACKUP_KEYS) }));
        const version = (chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : '';
        const body = JSON.stringify(await UHDVaultCrypto.encryptBackup({ app: BACKUP_APP, format: BACKUP_FORMAT, version, exportedAt: new Date().toISOString(), data }, password));
        const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
        const a = el('a', { href: url, download: `legaluga-uyap-sifreli-yedek-${todayIso()}.json` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setNotice('Parolalı yedek indirildi.');
      } catch { setNotice('Şifreli yedek oluşturulamadı. Mevcut verileriniz korunuyor.', 'err'); }
    }

    async function importBackup(file) {
      try {
        if (file.size > 70 * 1024 * 1024) throw new Error('Yedek 70 MiB dosya sınırını aşıyor.');
        let value = JSON.parse(await file.text());
        if (value?.encrypted === true || value?.format === 2) {
          const sifreli = value;
          const acilan = await backupPassword(false, parola => UHDVaultCrypto.decryptBackup(sifreli, parola)); if (acilan === null) return;
          value = acilan.sonuc;
        }
        const data = checkBackup(value);
        const n = data.uhdIndex ? data.uhdIndex.records.length : 0;
        if (!(await onayIste(root, { baslik: 'Yedek yüklensin mi?', ileti: `Yedek yüklenecek${n ? ` (${fmtNum(n)} dosya)` : ''}. Bu bilgisayardaki eklenti verilerinin yerini alır.`, onay: 'Yedeği yükle', tehlikeli: true }))) return;
        await UHDStorage.replaceBackup(data);
        setNotice(`Yedek yüklendi${n ? `: ${fmtNum(n)} dosya` : ''}. Güncel bilgiler için bir kez ${guncelleYeri} basmanız önerilir.`);
      } catch (e) {
        setNotice(e instanceof SyntaxError ? 'Dosya okunamadı; yedek dosyası bozuk.' : e.message, 'err');
      }
    }

    // ------------------------------------------------ ayarlar ekranı

    // Ayarlar açıkken başka yerden (panelin raptiyesi, tema düğmesi, başka sekme, yedekten yükleme) değişen değerler
    // ekrana yansır. Yazı yazılırken ekran yenilenmez; odak aynı denetime döner.
    let ayarKosu = false;   // Ayarlar çizilirken güncelleme sürüyor muydu (Baştan tara ve Tüm verileri sil düğmeleri)
    function refreshSettings(baskaHesap = false) {
      if (syncSetup()) return;
      const a = root.getRootNode().activeElement;
      if (!baskaHesap && a && settings.contains(a) && a.matches('input[type=text], input[type=number], select')) return;
      ayarlariCiz();
    }

    // Açık Ayarlar'ı yeniden çizer; kaydırma yeri, eklenmemiş ad ya da il ve klavye odağı korunur. Odak aynı denetime döner;
    // denetim kalktıysa (çıkarılan ad ya da il, yeniden gösterilen dosya) aynı kutuda yerine gelene geçer. eklenen: ad ya da
    // ilin eklendiği alan (data-pref); boşaltılır ve sıradaki için odaklanır.
    const ayarAlani = anahtar => settings.querySelector(`[data-pref="${anahtar}"]`);
    const ayarAdi = x => x.getAttribute('data-pref') || x.getAttribute('aria-label') || x.textContent;
    const ayarDenetimleri = kap => (kap ? [...kap.querySelectorAll('h1,a,button,input:not([type=file]),select')] : []);
    function ayarlariCiz(eklenen) {
      const kutu = no => settings.querySelectorAll('.box')[no];
      const a = root.getRootNode().activeElement, icinde = !!a && settings.contains(a);
      const ad = icinde ? ayarAdi(a) : '', kutuNo = icinde ? [...settings.querySelectorAll('.box')].indexOf(a.closest('.box')) : -1;
      const sira = ayarDenetimleri(kutu(kutuNo)).indexOf(a), top = settings.scrollTop;
      const yarim = ['myName', 'savcilikIlSec'].filter(k => k !== eklenen).map(k => [k, ayarAlani(k)?.value]);
      renderSettings();
      for (const [k, deger] of yarim) if (deger && ayarAlani(k)) ayarAlani(k).value = deger;
      settings.scrollTop = top;
      const yeni = ayarDenetimleri(kutu(kutuNo)), ayni = x => ayarAdi(x) === ad;
      const hedef = eklenen ? ayarAlani(eklenen)
        : icinde ? yeni.slice(sira, sira + 1).find(ayni) || ayarDenetimleri(settings).find(ayni) || yeni[sira] || yeni.at(-1) : null;
      hedef?.focus({ preventScroll: true });
    }
    // Odak çıkarılanın yerine gelene geçtiğinden basılı tutulan Enter bütün adları art arda silmesin.
    settings.addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && e.target.matches('button')) e.preventDefault(); });

    function openSettings() {
      if (!loaded || loadFailed) return;
      if (hasDownloads && !downloadArea.hidden) showDownloads(false);
      if (typeof closeCardMenu === 'function') closeCardMenu();
      if (syncSetup()) return;
      settings.hidden = false;
      list.hidden = true;
      filters.hidden = true;
      views.hidden = true;
      btnSettings.classList.add('on');
      btnSettings.setAttribute('aria-expanded', 'true');
      renderSettings();
      settings.scrollTop = 0;
      guncelleBasligi();
      autoNotice();
      // Ayarlar sayfasında “Geri” yoktur, ilk düğme vekil adını silen ×’tir: odak başlığa verilir, basılan ilk tuş ad silmez.
      settings.querySelector(optionsPage ? 'h1' : 'button:not([hidden]),input:not([type=file]),select')?.focus();
    }

    // Ayarlar’ı açar, verilen tercihe (data-pref) kaydırıp odaklar. Tercih çizilmediyse Ayarlar en üstten açık kalır.
    function openSettingsAt(hedef) {
      openSettings();
      if (settings.hidden) return;   // yükleme bitmedi ya da kurulum açık
      const odak = settings.querySelector(`[data-pref="${hedef}"]`);
      if (!odak) return;
      odak.focus({ preventScroll: true });
      (odak.closest('label, .field') || odak).scrollIntoView({ block: 'center' });
    }

    function closeSettings() {
      if (syncSetup()) return;
      if (optionsPage) { ayarlariCiz(); return; }   // ayarlar sayfasında ayarlar hep açık
      settings.hidden = true;
      list.hidden = false;
      btnSettings.classList.remove('on');
      btnSettings.setAttribute('aria-expanded', 'false');
      render();
      input.focus();
      autoNotice();
    }

    // Tek seferlik hedef: kalıcı tarama ayarlarına yazılmaz. İl değişimindeki geç yanıt önceki hedefi geri getiremez.
    const cbsScanSelection = { ilKodu: '', birimId: '', birimler: [], loading: false, ready: false, error: '', starting: false };
    let cbsScanEpoch = 0, syncCbsScan = null;
    function cbsScanControls() {
      if (!opts.onCbsScan || !opts.onCbsDirectory) return null;
      const s = cbsScanSelection;
      const il = el('select', { 'aria-label': 'Bir kez taranacak il', 'data-pref': 'cbsScanIl' },
        el('option', { value: '' }, 'İl seçin'), ILLER.map((ad, i) => /** @type {[string, number]} */ ([ad, i + 1])).sort((a, b) => a[0].localeCompare(b[0], 'tr'))
          .map(([ad, n]) => el('option', { value: String(n) }, ad)));
      il.value = s.ilKodu;
      const birim = el('select', { 'aria-label': 'Bir kez taranacak başsavcılık', 'data-pref': 'cbsScanBirim' });
      const scan = el('button', { class: 'btn sm primary', 'data-pref': 'cbsScanStart' }, 'Bir kez tara');
      const retry = el('button', { class: 'btn sm', hidden: true }, 'Başsavcılıkları tekrar al');
      const hint = el('div', { class: 'hint', role: 'status', 'aria-live': 'polite' });
      let drawnUnits = null;
      const sync = syncCbsScan = () => {
        if (drawnUnits !== s.birimler) {
          birim.replaceChildren(el('option', { value: '' }, 'İldeki tüm başsavcılıklar'),
            ...s.birimler.map(b => el('option', { value: b.birimId }, cleanBirim(b.birimAdi))));
          drawnUnits = s.birimler;
        }
        birim.value = s.birimId;
        birim.disabled = !s.ready || s.loading || s.starting;
        il.disabled = s.starting;
        scan.disabled = !s.ilKodu || !s.ready || !s.birimler.length || s.loading || s.starting || running() || !!pendingJob;
        scan.textContent = s.starting ? 'Başlatılıyor…' : 'Bir kez tara';
        retry.hidden = !s.error || s.ready || !s.ilKodu || s.loading;
        hint.textContent = s.error || (s.loading ? 'Başsavcılıklar UYAP’tan alınıyor…'
          : s.ready && !s.birimler.length ? 'UYAP bu il için başsavcılık vermedi. Başka il seçebilirsiniz.'
            : pendingJob ? 'Önce süren veya yarıda kalan güncellemeyi tamamlayın ya da iptal edin.'
              : 'Seçtiğiniz il veya başsavcılığın açık ve kapalı CBS dosyaları taranır. Genel güncelleme başlatılmaz; tarama ayarlarınız değişmez.');
      };
      sync();
      const loadDirectory = async () => {
        const epoch = ++cbsScanEpoch;
        s.ilKodu = il.value; s.birimId = ''; s.birimler = []; s.ready = false; s.error = ''; s.loading = !!s.ilKodu;
        syncCbsScan();
        if (!s.ilKodu) return;
        try {
          const res = await opts.onCbsDirectory(Number(s.ilKodu));
          if (epoch !== cbsScanEpoch) return;
          if (!res?.ok || !Array.isArray(res.birimler)) throw new Error(res?.error || 'Başsavcılıklar alınamadı. İli yeniden seçip deneyin.');
          s.birimler = res.birimler; s.ready = true;
        } catch (error) {
          if (epoch !== cbsScanEpoch) return;
          s.error = error.message || 'Başsavcılıklar alınamadı.';
        } finally {
          if (epoch === cbsScanEpoch) { s.loading = false; syncCbsScan(); }
        }
      };
      il.addEventListener('change', loadDirectory);
      retry.addEventListener('click', loadDirectory);
      birim.addEventListener('change', () => { s.birimId = birim.value; });
      scan.addEventListener('click', async () => {
        if (scan.disabled) return;
        s.starting = true; s.error = ''; syncCbsScan();
        try {
          const res = await opts.onCbsScan({ ilKodu: Number(s.ilKodu), birimId: s.birimId });
          if (!res?.ok) throw new Error(res?.error || 'Savcılık taraması başlatılamadı.');
          setNotice('Savcılık taraması başladı. İlerlemeyi durum satırından takip edebilir; Durdur ve Sürdür ile yönetebilirsiniz.');
        } catch (error) { s.error = error.message || 'Savcılık taraması başlatılamadı.'; }
        finally { s.starting = false; syncCbsScan(); }
      });
      return el('div', { class: 'box' }, el('b', null, 'Savcılık dosyalarını bir kez tara'),
        el('div', { class: 'field' }, el('span', null, 'İl'), il),
        el('div', { class: 'field' }, el('span', null, 'Başsavcılık'), birim), el('div', { class: 'row' }, scan, retry), hint);
    }

    // Ayarlar'da UYAP portal sayfaları, giriş sayfası ve eklenti ekranlarının temaları: açılır liste ve her tema için küçük ön izleme kartı. Küçük ekran
    // yalnız yerel CSS ile çizilmiş bir süstür (ekran okuyucuya okunmaz). Karta basmak listeyle aynı ayarı yazar; ikisi
    // birbirini izler, kayıt hatasında depodaki temaya dönülür.
    function temaOnizlemesi(prefSelect) {
      const kartlar = EK_TEMALAR.map(([deger, ad]) => [deger, el('button', { type: 'button', class: 'ti-kart', 'data-tema': deger, title: ad },
        el('span', { class: 'ti-ekran', 'data-tema': deger, 'aria-hidden': 'true' },
          ['ti-serit', 'ti-menu', 'ti-hero', 'ti-k ti-k1', 'ti-k ti-k2', 'ti-k ti-k3'].map(c => el('i', { class: c }))),
        el('span', { class: 'ti-ad' }, ad))]);
      const goster = secili => { for (const [deger, kart] of kartlar) kart.setAttribute('aria-pressed', String(deger === secili)); };
      const uygula = secili => { goster(secili); applyTheme(); };
      const alan = prefSelect('anaSayfaTema', 'yok', 'Görünüm teması', EK_TEMALAR, uygula, uygula);
      const liste = alan.querySelector('select');
      liste.addEventListener('change', () => goster(liste.value));
      for (const [deger, kart] of kartlar) {
        kart.addEventListener('click', () => {
          const geri = () => { liste.value = pref('anaSayfaTema', 'yok'); goster(liste.value); };
          liste.value = deger; goster(deger);
          return tercihYaz({ anaSayfaTema: deger }, geri).then(tamam => { applyTheme(); return tamam; });
        });
      }
      goster(pref('anaSayfaTema', 'yok'));
      return [alan, el('div', { class: 'tema-onizleme', role: 'group', 'aria-label': 'Tema ön izlemesi' }, kartlar.map(([, kart]) => kart))];
    }

    // Ayarlar'daki koruma durumu: kilit açıksa kısa ileti; kilitliyse kilidi koyan asıl neden ve zamanı (kayıtlıysa).
    function korumaDurumu(koruma, ayrinti) {
      if (koruma?.durdu !== true) return 'Durum: otomatik işlemler açık.';
      if (!ayrinti || typeof ayrinti.mesaj !== 'string' || !ayrinti.mesaj) return 'Durum: otomatik işlemler duraklatıldı. Neden kaydedilmedi.';
      const zaman = Number.isFinite(ayrinti.at) ? ` (${fmtDate(ayrinti.at)})` : '';
      return `Durum: otomatik işlemler duraklatıldı${zaman}. Neden: ${ayrinti.mesaj}${Number.isInteger(ayrinti.durum) ? ` (HTTP ${ayrinti.durum})` : ''}`;
    }

    function renderSettings() {
      const korumaSatir = el('div', { class: 'hint', role: 'status' });
      chrome.storage.local.get(['uhdUyapKoruma', 'uhdUyapKorumaAyrinti'])
        .then(saved => { korumaSatir.textContent = korumaDurumu(saved.uhdUyapKoruma, saved.uhdUyapKorumaAyrinti); }).catch(() => {});
      const version = (chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : '';
      const check = (key, def, label, hint, onChange) => {
        const box = el('input', { type: 'checkbox', 'data-pref': key });
        box.checked = !!pref(key, def);
        box.addEventListener('change', async () => {
          if (!(await tercihYaz({ [key]: box.checked }, () => { box.checked = !!pref(key, def); }))) return;
          if (onChange) onChange(box.checked);
        });
        return el('label', { class: 'check' }, box, el('div', null, el('div', null, label), hint ? el('div', { class: 'hint' }, hint) : null));
      };
      const prefSelect = (key, def, label, options, onChange, onRevert) => {
        const picker = el('select', { 'aria-label': label, 'data-pref': key }, options.map(([v, t]) => el('option', { value: v, selected: pref(key, def) === v }, t)));
        picker.addEventListener('change', async () => {
          if (!(await tercihYaz({ [key]: picker.value }, () => { picker.value = pref(key, def); if (onRevert) onRevert(picker.value); }))) return;
          if (onChange) onChange(picker.value);
        });
        return el('div', { class: 'field' }, el('span', null, label), picker);
      };
      // Duruşmalarım’daki düğmeyle aynı anahtar: kontrol ve bildirim birlikte açılır, birlikte kapanır.
      const cakismaKutu = el('input', { type: 'checkbox', 'data-pref': 'cakismaTarama' });
      cakismaKutu.checked = cakismaTaramaAcik();
      cakismaKutu.addEventListener('change', async () => {
        try { await setPref(cakismaYamasi(cakismaKutu.checked)); }
        catch { cakismaKutu.checked = cakismaTaramaAcik(); return setNotice('Çakışma kontrolü tercihi kaydedilemedi. Tekrar deneyin.', 'err'); }
        computeDurusma(); renderFilters(); autoNotice(); refreshSettings();
      });
      const cakismaSecim = el('label', { class: 'check' }, cakismaKutu, el('div', null, el('div', null, 'Duruşma çakışmalarını kontrol et ve bildir'),
        el('div', { class: 'hint' }, `Aynı gün farklı mahkemelerdeki iki duruşma arasında aynı adliyede ${CAKISMA_DK.ayniAdliye} dakikadan, başka adliyede ${CAKISMA_DK.ayriAdliye / 60} saatten az varsa uyarır. Aynı mahkemedeki ve saati belli olmayan duruşmalar sayılmaz. Duruşmalarım’daki düğme de bu ayarı değiştirir.`
          + (cakismaSessiz() ? ' Bildirim daha önce kapatılmış; kutuyu kapatıp yeniden işaretlerseniz bildirilir.' : ''))));

      const scanTypes = globalThis.UHD.taramaKapsami(prefs).turler.map(t => t.kod);
      const scanChecks = globalThis.UHD.TURLER.map(t => {
        const box = el('input', { type: 'checkbox', 'data-pref': `taramaTur-${t.kod}` });
        box.checked = scanTypes.includes(t.kod);
        box.addEventListener('change', async () => {
          const selected = scanChecks.filter(label => label.querySelector('input').checked).map(label => label.querySelector('input').value);
          if (!selected.length && pref('savcilik', 'otomatik') === 'kapali') {
            box.checked = true;
            return setNotice('En az bir yargı türü seçin veya savcılık taramasını açın.', 'err');
          }
          try { await setPref('taramaTurleri', selected); }
          catch { box.checked = !box.checked; setNotice('Tarama kapsamı kaydedilemedi. Tekrar deneyin.', 'err'); }
        });
        box.value = t.kod;
        return el('label', { class: 'check' }, box, t.ad);
      });

      const btnSetup = el('button', { class: 'btn sm', disabled: running() || !!pendingJob }, 'Kurulum seçimlerini yeniden aç');
      btnSetup.addEventListener('click', async () => {
        try { await setPref('kurulumTamamlandi', false); syncSetup(); }
        catch { setNotice('Kurulum ekranı açılamadı. Tekrar deneyin.', 'err'); }
      });

      // Vekil adları: etiket olarak eklenir, çarpıyla çıkarılır.
      const names = myNames();
      const tags = el('div', { class: 'tags' });
      if (!names.length && detected) tags.append(el('span', { class: 'tag auto', title: 'Dosyalarda en çok vekil olarak geçen ad' }, `${trTitle(detected)} (otomatik)`));
      for (const n of names) {
        const x = el('button', { title: 'Çıkar', 'aria-label': `${n} adını çıkar` }, '×');
        x.addEventListener('click', async () => {
          if (!(await tercihYaz({ myName: myNames().filter(v => v !== n).join(', ') }, null, 'Vekil adı kaydedilemedi. Tekrar deneyin.'))) return;
          ayarlariCiz(); render();
        });
        tags.append(el('span', { class: 'tag' }, trTitle(n), x));
      }
      const nameIn = el('input', { type: 'text', 'data-pref': 'myName', placeholder: 'Ad Soyad', 'aria-label': 'Müvekkilleri ayırmak için vekil adı', autocomplete: 'off', spellcheck: 'false' });
      const add = async () => {
        const v = nameIn.value.trim().replace(/^av\.?\s+/i, '');
        if (!v) return;
        // Otomatik bulunan ad da kalıcı etikete dönüşür; aynı ad iki kez eklenmez.
        const guncel = myNames();
        const base = guncel.length ? guncel : (detected ? [detected] : []);
        const yama = { myName: (base.some(x => nameKey(x) === nameKey(v)) ? base : [...base, v]).join(', ') };
        if (!(await tercihYaz(yama, null, 'Vekil adı kaydedilemedi. Tekrar deneyin.'))) return;   // yazılan ad kutuda kalır
        ayarlariCiz('myName');
        render();
      };
      const addBtn = el('button', { class: 'btn sm' }, 'Ekle');
      addBtn.addEventListener('click', add);
      nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });

      // Savcılık dosyaları: taranacak iller. "Dosyalarımın bulunduğu iller"de ek iller etiket olarak eklenir.
      const ekIller = () => (Array.isArray(prefs.savcilikIller) ? prefs.savcilikIller : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= ILLER.length);
      const ilTags = el('div', { class: 'tags' }, ekIller().map(n => {
        const x = el('button', { title: 'Çıkar', 'aria-label': `${ILLER[n - 1]} ilini çıkar` }, '×');
        x.addEventListener('click', async () => {
          if (await tercihYaz({ savcilikIller: ekIller().filter(v => v !== n) }, null, 'İl seçimi kaydedilemedi. Tekrar deneyin.')) ayarlariCiz();
        });
        return el('span', { class: 'tag' }, ILLER[n - 1], x);
      }));
      const ilSec = el('select', { 'aria-label': 'Eklenecek il', 'data-pref': 'savcilikIlSec' }, el('option', { value: '' }, 'İl seçin'),
        ILLER.map((ad, i) => /** @type {[string, number]} */ ([ad, i + 1])).sort((a, b) => a[0].localeCompare(b[0], 'tr')).map(([ad, n]) => el('option', { value: String(n) }, ad)));
      const ilEkle = el('button', { class: 'btn sm' }, 'Ekle');
      ilEkle.addEventListener('click', async () => {
        const n = Number(ilSec.value);
        if (!n) return;
        if (!ekIller().includes(n) && !(await tercihYaz({ savcilikIller: [...ekIller(), n] }, null, 'İl seçimi kaydedilemedi. Tekrar deneyin.'))) return;
        ayarlariCiz('savcilikIlSec');
      });
      // Bir sonraki Güncelle'de aranacak iller (başsavcılık rehberi varsa kayıtlardan hesaplanır).
      const kapsamYazi = el('div', { class: 'hint', 'aria-live': 'polite' });
      chrome.storage.local.get('uhdCbsRehber').then(/** @param {Record<string, any>} res */ ({ uhdCbsRehber: rehber }) => {
        if (!rehber || !Array.isArray(rehber.iller)) { kapsamYazi.textContent = 'İller ilk Güncelle’de UYAP’tan alınır.'; return; }
        const kapsam = globalThis.UHD.cbsKapsam(rehber, records, prefs);
        kapsamYazi.textContent = kapsam.length ? `Sonraki Güncelle’de aranacak iller: ${kapsam.map(il => ilAdi(il.ad)).join(', ')}.` : 'Aranacak il yok; aşağıdan il ekleyin.';
      }).catch(() => {});

      const btnFull = el('button', { class: 'btn sm', title: 'Seçili kapsamdaki dosya listesini ve taraf bilgilerini baştan alır. Uzun sürebilir.' }, 'Baştan tara');
      btnFull.addEventListener('click', async () => {
        if (!(await onayIste(root, { baslik: 'Dosyalar baştan taransın mı?', ileti: 'Seçili tarama kapsamındaki dosyaların taraf bilgileri UYAP’tan baştan alınacak. Dosya sayısına göre uzun sürebilir; durdurursanız kaldığı yerden sürdürebilirsiniz.', onay: 'Baştan tara' }))) return;
        if (running()) return;   // onay beklerken başka bir güncelleme başladı
        closeSettings(); setNotice(''); opts.onUpdate(true);
      });
      btnFull.disabled = running();
      const btnExport = el('button', { class: 'btn sm', title: 'Tüm dosyaları taraflar, son evrak, sonraki duruşma ve notlarla Excel’de açılabilen dosya olarak indirir.' }, 'Excel’e aktar (CSV)');
      btnExport.addEventListener('click', () => {
        if (!records.length) return setNotice(`Dışa aktarılacak dosya yok. Önce ${guncelleYeri} basın.`, 'err');
        exportCsv();
      });
      const btnBackup = el('button', { class: 'btn sm', title: 'Dosya listesi, notlar, duruşmalar, kalan tutar kayıtları, banka sorgusu ve talep/cevap özetleri ile ayarlar parola ile şifrelenmiş tek dosyaya yedeklenir.' }, 'Şifreli yedekle');
      btnBackup.addEventListener('click', exportBackup);
      const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
      fileIn.addEventListener('change', () => { if (fileIn.files[0]) importBackup(fileIn.files[0]); fileIn.value = ''; });
      const btnRestore = el('button', { class: 'btn sm', title: 'Başka bilgisayarda alınan yedeği yükler; yeniden tarama gerekmez.' }, 'Yedekten yükle');
      btnRestore.addEventListener('click', () => fileIn.click());
      const btnClear = el('button', { class: 'btn sm danger', title: 'Eklentinin bu bilgisayarda sakladığı her şeyi siler.' }, 'Tüm verileri sil');
      btnClear.disabled = running();
      btnClear.addEventListener('click', async () => {
        if (!(await onayIste(root, { baslik: 'Tüm veriler silinsin mi?', ileti: 'Dosya listesi, duruşmalar, notlarınız, gizlenen dosyalar, son açılanlar, banka ve borçlu sorgusu sonuçları, toplu indirme planları, indirilenler kaydı ve ayarlarınız bu bilgisayardan silinir. Bu işlem geri alınamaz; UYAP’taki dosyalarınız ve indirilmiş ZIP dosyaları etkilenmez.', onay: 'Tüm verileri sil', tehlikeli: true }))) return;
        // İş sahipliği ve bütün veriler tek commit ile silinir; eski sekme tarama verilerini geri yazamaz.
        let result;
        try { result = await globalThis.UHDStorage.clearAppData(); }
        catch { setNotice('Yerel veriler silinemedi; hiçbir veri silinmedi. Yeniden deneyin.', 'err'); return; }
        if (result?.pending) { setNotice('Devam eden bir toplu indirme var. İndirmeyi durdurup parça kaydı bitince yeniden deneyin; hiçbir veri silinmedi.', 'err'); return; }
        if (!result?.cleared) { setNotice('Yerel veriler silinemedi; hiçbir veri silinmedi. Yeniden deneyin.', 'err'); return; }
        closeSettings();
        setNotice('Tüm yerel veriler silindi.');
      });

      const gz = Object.entries(gizli);
      const gzBox = el('div', null, gz.length ? gz.map(([k, g]) => {
        const b = el('button', { class: 'btn sm', title: 'Dosya yeniden arama sonuçlarında görünür' }, 'Aramalarda göster');
        b.addEventListener('click', () => unhideFile(k));
        return el('div', { class: 'gz' }, el('span', { title: `${g.dosyaNo} ${g.birimAdi}` }, `${g.dosyaNo} · ${cleanBirim(g.birimAdi)}`), b);
      }) : el('div', { class: 'hint' }, 'Gizlenen dosya yok. Bir dosyayı, kartının sağ üstündeki seçenekler (⋮) menüsünden aramalardan çıkarabilirsiniz.'));

      const back = el('button', { class: 'btn sm', hidden: optionsPage }, icon('back'), 'Geri');
      back.addEventListener('click', closeSettings);
      // Kısayol Chrome'un kısayollar sayfasından değiştirilir; o sayfa yalnız eklenti sayfasından açılabilir.
      const kisayolDegistir = optionsPage && chrome.tabs ? el('button', { class: 'btn sm' }, 'Kısayolu değiştir') : null;
      if (kisayolDegistir) kisayolDegistir.addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
      kisayolYaz();
      ayarKosu = running();
      settings.replaceChildren(
        el('div', { class: 'top' }, optionsPage ? el('h1', { tabindex: '-1' }, 'Ayarlar') : el('b', null, 'Ayarlar'), back),

        el('h3', null, 'Müvekkil'),
        el('div', { class: 'box' },
          el('div', null, 'Müvekkil olarak gösterilecek vekil adları'),
          tags,
          el('div', { class: 'field' }, nameIn, addBtn),
          el('div', { class: 'hint' }, 'İlk UYAP bağlantısında hesabınızın adı otomatik alınır. Hesabınızın adının vekil olduğu taraflar kartta “Müvekkil” olarak gösterilir. Buraya eklediğiniz diğer vekil adları için de aynı ayrım yapılır. Hiç ad yoksa dosyalarda en çok vekil olarak geçen ad kullanılır.')),

        el('h3', null, 'Baro bilgileri'),
        baroAlanlari(),

        el('h3', null, 'Arama ve görünüm'),
        el('div', { class: 'box' },
          check('vekilAra', true, 'Karşı taraf vekillerinin adlarında da ara', 'Kapatırsanız avukat adıyla yapılan aramalarda yalnız taraflar ve dosya bilgileri aranır.', () => render()),
          prefSelect('siralama', 'relevance', 'Sonuç sıralaması', [['relevance', 'En uygun'], ['newest', 'Açılış: yeniden eskiye'], ['fileNo', 'Dosya no: büyükten küçüğe']], () => render()),
          prefSelect('tema', 'auto', 'Tema', [['auto', 'Sistemle aynı'], ['light', 'Açık'], ['dark', 'Koyu']], () => applyTheme())),

        el('h3', null, 'UYAP paneli'),
        el('div', { class: 'box' },
          check('panelSabit', true, 'Paneli sabit tut', 'Panel UYAP’ın yanına yerleşir, UYAP kalan alana sığar; panel yalnız siz kapatınca kapanır. Kapalıyken panel UYAP’ı küçültmeden üstte açılır, UYAP’a tıklayınca kapanır. Paneldeki raptiye de bu ayarı değiştirir.'),
          el('div', { class: 'field' }, kisayolSatiri, kisayolDegistir),
          el('div', { class: 'hint' }, 'Araç çubuğundaki Legaluga simgesi ve kısayol UYAP sekmesinde paneli açıp kapatır; başka sitelerde hızlı aramayı açar.')),

        el('h3', null, 'UYAP ana sayfası'),
        el('div', { class: 'box' },
          temaOnizlemesi(prefSelect),
          el('div', { class: 'hint' }, 'Avukat Portalı sayfalarının (ana sayfa, dosya sorgulama ve öteki ekranlar), oturum açmadan önceki giriş sayfasının ve Legaluga’nın kendi ekranlarının (UYAP paneli, araç çubuğu penceresi, Ayarlar) görünümünü cihazda değiştirir (Cam veya Kış Masalı). Lite · Hızlı UYAP’ın sade görünüşünü korur, bütün geçiş ve animasyonları kapatır; sayfa çizimi hafifler ama UYAP’ın sunucu yanıtını hızlandırmaz. Açık/koyu tema tercihi ayrıca geçerlidir. Dışarıya veri ya da istek göndermez; ana sayfadaki Legaluga şeridinden ve giriş sayfasının sol altındaki seçiciden de tek tıkla değiştirilebilir.'),
          check('anaSayfaTanitimGizle', true, 'Ana sayfadaki tanıtım kutularını gizle', 'E-Duruşma ve UYAP SMS kartları, indirme bağlantıları kutusu ve görsel kaydırıcı Avukat Portalı ana sayfasında gösterilmez. Kapatınca sayfa UYAP’taki gibi görünür.'),
          check('durusmaSayfasiDuzen', true, 'Duruşma Sorgula ve Takip sayfasını derli toplu göster', 'Ajanda kalan süreyi ve takip tablosunda görülen sırayı gösterir. Arama ve saat çakışmaları açık sayfayı kapsar. UYAP destekliyorsa “Tüm sayfalar” ile sonuçları birleştirebilirsiniz. Dosya numarasıyla dosyayı açabilir, “Takvim” ile Google Takvim’de taslak oluşturabilirsiniz. “İşlemler” ilgili satırı, “Tablo” tüm sütunları gösterir. Tablo görünümünde mahkeme adı kelime ortasından bölünmez, boş sütunlar dar tutulur, tablo kutusuna sığar. Kapatınca sayfa UYAP’taki gibi görünür.'),
          check('anaSayfaDurusma', true, 'Bugün ve bu hafta duruşmalar', 'Ana sayfanın üstündeki Legaluga şeridinde bugünkü ve önümüzdeki 7 günün duruşmalarını gösterir. Basınca dosya açılır.'),
          check('anaSayfaHizli', true, 'Hızlı işlemler', 'Dosya sorgulama ve Legaluga panelindeki dosyalar, duruşmalar ve yeni evraklar için kısayollar.'),
          check('anaSayfaYeniEvrak', true, 'Yeni evrak özeti', 'Son taramadan beri gelen ve henüz görülmemiş evrakları dosya dosya gösterir.'),
          check('anaSayfaSonAcilan', true, 'Son açılan dosyalar', `Legaluga ile açtığınız son ${SON_ACILAN_MAX} dosya. Liste yalnız bu bilgisayarda tutulur.`),
          el('div', { class: 'hint' }, 'Şeritteki bilgiler yalnız uzantının bu bilgisayardaki kayıtlarından okunur; hiçbir yere gönderilmez.')),

        el('h3', null, 'Dosya açma'),
        el('div', { class: 'box' },
          prefSelect('acilisSekme', 'yok', 'Dosya açılınca geçilecek sekme', [['yok', 'Hiçbiri'], ['evrak', 'Evrak'], ['taraf', 'Taraf bilgileri']]),
          el('div', { class: 'hint' }, 'Sekme o dosyada yoksa (ör. Yargıtay dosyaları) hiçbir şeye basılmaz.')),

        el('h3', null, 'Evrak görüntüleyici'),
        el('div', { class: 'box' },
          check('atifIsaretle', true, 'Evraktaki karar atıflarını işaretle', 'Açılan evrakın metni yalnız bu cihazda taranır; bulunan Yargıtay, Danıştay, AYM ve bölge adliye künyeleri Atıflar listesinde gösterilir. Atıflar paneli açıldığında en çok 20 künye Legaluga künye havuzuna (legaluga.com/havuz) sorulur. “Tam metni aç”a tıkladığınızda yalnız künye bilgisi mcp.legaluga.com’da açılan yeni sekmenin adresine eklenir. İkisinde de evrak metni, taraf ve dosya bilgisi gönderilmez.'),
          check('uyapPdfLegaluga', true, 'UYAP’ın “PDF Olarak İndir” düğmesinde Legaluga PDF’ini kullan', 'UYAP’ın kendi ürettiği PDF’te İ, Ş, Ğ gibi harfler eksik çıkabiliyor. Açıkken UDF evrakının PDF’i bu cihazda Legaluga ile üretilir; belge hiçbir yere gönderilmez. Dönüştürülemezse düğmeye yeniden basınca UYAP’ın kendi PDF’i iner.')),

        el('h3', null, 'Güncelleme'),
        el('div', { class: 'box' },
          el('div', null, 'Taranacak yargı türleri'),
          el('div', { class: 'setup-grid' }, scanChecks),
          prefSelect('taramaDurum', 'tum', 'Taranacak dosya durumu', [['tum', 'Açık ve kapalı dosyalar'], ['acik', 'Yalnız açık dosyalar'], ['kapali', 'Yalnız kapalı dosyalar']]),
          el('div', { class: 'hint' }, 'Bu seçimler UYAP’tan alınacak dosyaları belirler. Kapsam dışındaki önceki kayıtlar korunur; arama filtreleri kayıtlı listeyi daraltır. Süren taramada kapsam değişmez; yeni seçim bir sonraki güncellemede uygulanır.'),
          check('akilliGuncelleme', true, 'Akıllı güncelleme', 'Açık ve kapalı dosyalar birlikte seçildiğinde açık liste her seferinde kontrol edilir. Açık listesi değişmeyen birimlerde kapalı liste 24 saate kadar saklanır. Yalnız kapalı listede görünen değişiklikler gecikebilir. Hemen yenilemek için “Baştan tara”yı seçin. Savcılık taraması değişmez.'),
          check('evrakTakip', evrakTakipAcik(prefs, records), 'Yeni evrakları bul', 'Her açık dosya için UYAP’a bir istek daha gider; dosya sayısına göre güncelleme belirgin uzar.'),
          prefSelect('ilkTaramaGeriyeGun', '7', 'İlk taramada geriye dönük göster', [['kapali', 'Kapalı'], ['7', 'Son 7 gün'], ['15', 'Son 15 gün'], ['30', 'Son 30 gün']]),
          el('div', { class: 'hint' }, 'Bir dosyanın evrakına ilk kez bakılırken onay tarihi bu süre içindeki evraklar “yeni” gösterilir; daha eskileri ve tarihi okunamayanlar başlangıç sayılır. Evrakına daha önce bakılmış dosyalar etkilenmez. Kapalıyken ilk taramada yeni evrak gösterilmez.'),
          check('safahatTakipOptIn', false, 'Son işlemi (safahat) kartta göster', 'Son elle çekilen ve kaydedilen safahattan en yeni işlemi kartta gösterir. Tarama safahat sorgusu yapmaz. Safahat sekmesindeki düğmeyle güncellenir.'),
          prefSelect('otoGuncelle', 'kapali', 'Otomatik güncelleme', [['kapali', 'Kapalı'], ['6s', '6 saatte bir'], ['gunluk', 'Günde bir']]),
          el('div', { class: 'hint' }, 'Otomatik güncelleme yalnız UYAP sekmesi açıkken, son güncellemenin üzerinden bu süre geçtiyse başlar. Bu bilgisayarda kayıtlı hesap varken UYAP’taki adınız okunamazsa önce onayınız sorulur.'),
          el('div', { class: 'row' }, btnFull, el('span', { class: 'hint' }, '“Güncelle” yeni ve yeniden açılan dosyaların taraflarını alır, eksikleri tamamlar. “Baştan tara” seçili kapsamdaki tüm listeleri ve tarafları yeniler.')),
          el('div', { class: 'row' }, btnSetup)),

        el('h3', null, 'Savcılık dosyaları'),
        cbsScanControls(),
        el('div', { class: 'box' },
          prefSelect('savcilik', 'otomatik', 'Aranacak iller', [['otomatik', 'Dosyalarımın bulunduğu iller'], ['secili', 'Yalnız seçtiğim iller'], ['tum', 'Tüm iller (yavaş)'], ['kapali', 'Savcılık dosyalarını arama']], () => ayarlariCiz()),
          ['otomatik', 'secili'].includes(pref('savcilik', 'otomatik')) ? [
            el('div', { class: 'hint' }, pref('savcilik', 'otomatik') === 'secili' ? 'Yalnız aşağıya eklediğiniz iller taranır. İl eklemek için:' : 'İller mahkeme dosyalarınızın adliyelerinden bulunur (ör. Küçükçekmece → İstanbul). Başka il eklemek için:'),
            ilTags, el('div', { class: 'row' }, ilSec, ilEkle)] : null,
          pref('savcilik', 'otomatik') !== 'kapali' ? kapsamYazi : null,
          el('div', { class: 'hint' }, 'UYAP savcılık dosyalarını il il ve başsavcılık başsavcılık verir; Güncelle seçilen illerin bütün başsavcılıklarını sizin yerinize sorgular, büyükşehirler önce. Her başsavcılık için açık ve kapalı dosyalar ayrı sorgulanır (İstanbul’da 11 başsavcılık, 22 istek). UYAP savcılık dosyalarında taraf ve safahat vermez; evrak, Cumhuriyet savcısı inceleme talebinizi onaylayınca görünür.')),

        el('h3', null, 'Bildirimler'),
        el('div', { class: 'box' },
          check('durusmaBildirim', true, 'Yaklaşan duruşmaları hatırlat', 'Bugün ve yarınki duruşmaları bildirir. Duruşmalar ekranına her zaman ulaşabilirsiniz.', () => autoNotice()),
          cakismaSecim,
          check('notHatirlatma', true, 'Not hatırlatmalarını göster', 'Dosya notuna eklediğiniz hatırlatma tarihi gelince bildirir. Tarihi siz girersiniz; yasal süre hesaplanmaz.', () => autoNotice()),
          gunlukHatirlatmaKutusu(setNotice),
          check('duyuruBildirim', true, 'Duyuruları bildirim olarak göster', 'Kesinti duyurusu UYAP Ana Sayfa’da, diğer duyurular sağ altta görünür. Metnin tamamını okuyabilirsiniz. × ile, sayfada boş bir yere tıklayarak ya da asistandan dosya açarak kapanır; başka bir ekrana geçince gizlenir.')),

        el('h3', null, 'UYAP bağlantısı ve koruma'),
        el('div', { class: 'box' },
          check('oturumAcik', false, 'UYAP oturumunu koru', 'Varsayılan kapalıdır. Açıkken, siz işlem yapmasanız da eklenti belirli aralıklarla UYAP’a küçük bir okuma isteği gönderir. İşlem koruması bunu da durdurur.'),
          korumaSatir,
          el('div', { class: 'row' }, (() => {
            const korumaBirak = el('button', { type: 'button', class: 'btn sm' }, 'Otomatik işlemleri yeniden aç');
            korumaBirak.addEventListener('click', async () => {
              try {
                const res = await chrome.runtime.sendMessage({ type: 'uhd-uyap-koruma-birak' });
                if (res?.ok) korumaSatir.textContent = korumaDurumu(null, null);
                setNotice(res?.ok
                  ? 'Otomatik işlem kilidi açıldı. İndirme, tarama ve oturum yoklaması kendiliğinden başlamaz; sürdürmek için ilgili işi yeniden başlatın.'
                  : 'Kilit açılamadı. UYAP sekmesini yenileyip tekrar deneyin.', 'warn');
              } catch { setNotice('Kilit açılamadı. UYAP sekmesini yenileyip tekrar deneyin.', 'warn'); }
            });
            return korumaBirak;
          })()),
          el('div', { class: 'hint' }, 'UYAP indirme ve işlem koruması otomatik işleri durdurursa kendiliğinden devam etmez. Bu düğme yalnız kilidi açar; indirme, tarama ve oturum yoklaması yeniden başlamaz.')),

        el('h3', null, 'Veriler'),
        el('div', { class: 'box' },
          el('div', { class: 'row' }, btnExport, btnBackup, btnRestore, fileIn),
          el('div', { class: 'hint' }, 'Şifreli yedek dosya listesini, notları, duruşmaları ve ayarları içerir; belirlediğiniz parolayla şifrelenir. CSV çıktısı şifresizdir; güvenli bir yerde saklayın.'),
          el('div', { class: 'gizli-baslik' }, `Gizlenen dosyalar (${fmtNum(gz.length)})`),
          gzBox),

        ...(globalThis.UHDMasaustuSenkron ? [el('h3', null, 'Legaluga Masaüstü'),
          globalThis.UHDMasaustuSenkron.ayarKutusu({ el, root, onayIste, setNotice, fmtDate, fmtNum })] : []),

        el('h3', null, 'Hakkında'),
        el('div', { class: 'box' },
          el('div', null, el('b', null, BRAND.name), version ? ` · sürüm ${version}` : ''),
          el('div', { class: 'hint' }, 'Dosya indeksi, notlar ve banka takip özetleri bu Chrome profilinde şifreli saklanır. Evrak ve banka cevapları tarayıcıda işlenir. Banka sorgusu siz başlatınca çalışır; ücret bildiriliyorsa ayrıca onay gerekir. Talep evrakı kaydı gönderim veya tebliğ kanıtı değildir; cevap bulunmaması talep gönderilmediğini göstermez. Notlar eklentiye aittir; UYAP’taki notlarla ilgisi yoktur.'),
          el('div', { class: 'hint' }, BRAND.disclaimer),
          el('div', { class: 'hint' }, 'Görüş ve öneriler: ', el('a', { href: 'mailto:' + BRAND.email }, BRAND.email)),
          el('div', { class: 'row' },
            el('a', { href: BRAND.site, target: '_blank', rel: 'noopener' }, 'legaluga.com'),
            el('a', { href: 'https://github.com/hasanimer/legaluga-uyap-ui/blob/main/docs/PRIVACY.md', target: '_blank', rel: 'noopener' }, 'Gizlilik politikası'),
            el('a', { href: 'https://github.com/hasanimer/legaluga-uyap-ui', target: '_blank', rel: 'noopener' }, 'Arayüz kaynakları'))),

        // Yıkıcı işlem yedekleme düğmelerinden ayrı, en sonda durur.
        el('h3', null, 'Verileri sil'),
        el('div', { class: 'box' },
          el('div', { class: 'hint' }, 'Eklentinin bu bilgisayarda sakladığı dosya listesi, notlar ve ayarlar silinir; geri alınamaz. UYAP’taki dosyalarınız etkilenmez.'),
          el('div', { class: 'row' }, btnClear)),
        el('p', { class: 'hint author-note' }, 'Bu eklenti, Av. Hasan İmer Akın tarafından meslektaşlarının ücretsiz kullanımı için geliştirilmiştir. Arayüz ve genel araçlar açık kaynaklıdır. ',
          el('a', { href: 'https://github.com/hasanimer/legaluga-uyap-ui/issues', target: '_blank', rel: 'noopener' }, 'Öneri ve hata bildirimi')));
      if (!optionsPage) return;
      // Ayrı sekmede bölümler uzundur; geniş ekranda solda bölüm listesi durur.
      const bolumler = [...settings.querySelectorAll('h3')];
      bolumler.forEach((h, i) => { h.setAttribute('aria-level', '2'); h.setAttribute('id', `ayar-${i + 1}`); });
      settings.querySelector('.top')?.after(el('nav', { class: 'settings-nav', 'aria-label': 'Ayar bölümleri' },
        bolumler.map((h, i) => el('a', { href: `#ayar-${i + 1}` }, h.textContent))));
    }

    // ------------------------------------------------ olaylar

    // Yazma bittikten kısa süre sonra ara; büyük listelerde ana iş parçacığını her tuşta meşgul etme.
    let typeTimer;
    input.addEventListener('input', () => {
      desk = ''; tagEditor = '';
      sel = 0;
      shownLimit = LIMIT;
      editing = null;
      person = null;
      btnQClear.hidden = !input.value;
      if (!settings.hidden) closeSettings();
      clearTimeout(typeTimer);
      typeTimer = setTimeout(() => { typeTimer = null; render(); list.scrollTop = 0; }, records.length > 3000 ? 100 : 60);
    });
    // Oklar sonuç seçer; Tab tarayıcının doğal odak sırasını korur.
    input.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
        // Ayarlar açıkken liste görünmez: Enter görünmeyen dosyayı açmaz, yazmak gibi Ayarlar'ı kapatıp sonuçları gösterir.
        if (!settings.hidden) { if (e.key === 'Enter' && !optionsPage) { e.preventDefault(); closeSettings(); } return; }
        if (typeTimer) { clearTimeout(typeTimer); typeTimer = null; render(); }
        if (e.key === 'ArrowDown') { e.preventDefault(); select(sel + 1, true, true); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); select(sel - 1, true, true); }
        else if (current[sel]) { e.preventDefault(); openRecord(current[sel]); }
      }
    });
    root.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented || optionsPage) return;
      if (setupOpen) return;
      e.preventDefault(); e.stopPropagation();
      clearTimeout(typeTimer);
      if (openMenu) closeCardMenu(true);
      else if (hasDownloads && !downloadArea.hidden) showDownloads(false);   // çekmece aramayı ve listeyi örter: önce o kapanır
      else if (!settings.hidden) closeSettings();
      else if (tagEditor) { tagEditor = ''; render(); }
      else if (person) closePerson();
      else if (desk) changeDesk('');
      else if (input.value) { input.value = ''; sel = 0; shownLimit = LIMIT; render(); input.focus(); }
      else if (filter.onlyDurusma || filter.onlyNew || filter.onlyNote) { switchView('files'); input.focus(); }
      else if (filtersExpanded) { filtersExpanded = false; renderFilters(); input.focus(); }
      else if (opts.onEscape) opts.onEscape();
      else if (opts.onClose) opts.onClose();
    });
    const icindeMi = (e, kap) => (typeof e.composedPath === 'function' ? e.composedPath().includes(kap) : kap.contains(e.target));
    const disTikKapat = e => { if (openMenu && !icindeMi(e, openMenu.wrap)) closeCardMenu(); };
    root.addEventListener('click', disTikKapat);
    document.addEventListener('click', disTikKapat);
    window.addEventListener('blur', () => closeCardMenu());
    btnQClear.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); });
    btnHelp.addEventListener('click', () => {
      const kisayol = !shortcut ? '' : quick ? ` ${shortcut} bu pencereyi, UYAP sekmesinde ise paneli açar.` : ` ${shortcut} paneli açıp kapatır.`;
      setNotice('İsim, dosya no, mahkeme veya not yazın; Türkçe karakter gerekmez. ↑ ↓ ile sonuç seçin, Enter ile açın. Tab kontrollere geçer, Esc bir adım geri döner.' + kisayol, '', { label: 'Tamam', fn: () => { setNotice(''); input.focus(); } });
    });
    btnUpdate.addEventListener('click', () => {
      if (evrakGuncelle()) return evrakTara();
      setNotice(''); opts.onUpdate(false);
    });
    btnStop.addEventListener('click', async e => {
      if (e?.detail > 1) return;   // çift tıklamanın ikincisi, ilkinin geri koyduğu güncellemeyi iptal etmesin
      if (pendingJob?.setupPending) return opts.onStop();
      if (running()) {
        if (stopping) return;
        stopping = true;
        renderStatus();
        return opts.onStop(pendingJob?.id);
      }
      // Yürüten sekme yok: duraklamış işi doğrudan iptal et (popup'ta açık UYAP sekmesi olmayabilir).
      const pending = pendingJob, priorProgress = progress;
      if (!pending?.id) return;
      try {
        const { uhdScanEpoch: epoch } = /** @type {{ uhdScanEpoch?: string | null }} */ (await chrome.storage.local.get('uhdScanEpoch'));
        await globalThis.UHDStorage.stopScan({ jobId: pending.id, epoch, owner: priorProgress?.owner ?? null,
          running: !!priorProgress?.running, beat: priorProgress?.beat ?? null, stop: false });
      } catch { setNotice('Güncelleme iptal edilemedi. Tekrar deneyin.', 'err'); }
    });
    btnSettings.addEventListener('click', () => {
      if (hasDownloads && !downloadArea.hidden) { showDownloads(false); openSettings(); return; }
      return opts.onSettings ? opts.onSettings() : settings.hidden ? openSettings() : closeSettings();
    });
    btnTheme.addEventListener('click', async () => {
      if (!(await tercihYaz({ tema: TEMA[temaAyari()].sonraki }, null, 'Tema tercihi kaydedilemedi. Tekrar deneyin.'))) return;
      applyTheme();
      say(`Tema: ${TEMA[temaAyari()].ad}.`);
    });

    // Kayıtlı tema dizin okumasını beklemesin: küçük tercih okuması depo kuyruğunda önce gider. Sayfa panelinde
    // içerik betiğinin tercih okuması kullanılır (opts.prefsRead); ayrı istek gönderilmez.
    const temaRevision = prefsRevision;
    const temaRead = opts.prefsRead || (opts.mode === 'page' ? null : chrome.storage.local.get('uhdPrefs'));
    if (temaRead) temaRead.then(v => {
      if (loaded || prefsRevision !== temaRevision) return;
      prefs = { ...prefs, tema: v.uhdPrefs?.tema, anaSayfaTema: v.uhdPrefs?.anaSayfaTema };
      applyTheme();
    }).catch(() => {});
    render();
    // Kapalı açılan panelin dizini hiç okunamadıysa liste “hazırlanıyor”da kalmaz: hata ve “Tekrar dene” gösterilir; panel
    // yeniden gösterilince de okunur. Eldeki (bayat) dizin varsa görünmeye devam eder.
    function dizinOkunamadi() {
      if (records.length) return;
      dizinHatasi = true;
      if (!editing && settings.hidden) render();
    }
    function dizinYenidenDene() {
      dizinHatasi = false;
      render();
      return dizinTazele();
    }
    // İlk okuma; geri/ileri önbellekten dönüşte de bellek kopyalarını tazeler. Görünmeyen panel (UYAP sayfasında kapalı panel)
    // büyük dizini okumaz: dizin bayat sayılır, panel gösterilince ya da dizin isteyen çağrıda tek okumayla alınır (dizinTazele).
    // Kurulum kararı dizine bakabildiğinden (bayraksız eski profil, dosya varlığı) kurulum gerekiyorsa dizin hemen okunur.
    // Okuma sürerken gelen değerli dizin olayı (dizinDegerSurum) eski sonuçla ezilmez; sürüm duyurusu ilk okumayı geçersiz
    // kılmaz (depo, duyurudan eski yanıtı kendisi yeniden okur) ve dizini okunmamış panelde bayatlığı kaldırmaz. Açık ayar
    // ekranı baştan açılmaz, düzenlenen not yeniden çizilmez.
    function ilkDizin(okundu, surum, index) {
      if (okundu && surum === dizinDegerSurum) { dizinBayat = false; setIndex(index); return; }
      if (surum === dizinDegerSurum) dizinBayat = true;   // araya değerli olay girdiyse dizinDegisti bayatlığı zaten belirledi
      computeYeni();
    }
    function yuklemeyiCiz() {
      renderFilters();
      if (!editing && settings.hidden) render();
      renderStatus();
      autoNotice();
      if (!settings.hidden) refreshSettings();
      else if (optionsPage) openSettings();
      if (dizinBayat && !gorunmuyor()) dizinTazele();
    }
    function loadInitial() {
      const surum = dizinDegerSurum;
      const initialPrefsRevision = prefsRevision;
      const initialTurFilterRevision = turFilterRevision;
      const kucuk = ['uhdProgress', 'uhdNotes', 'uhdRecent', 'uhdPrefs', 'uhdEvrakGoruldu', 'uhdJob', 'uhdDurusmalar', 'uhdMasaustuDurusma', 'uhdGizli', 'uhdTurFilter'];
      let dizinOkundu = !gorunmuyor();
      const okuma = chrome.storage.local.get(dizinOkundu ? ['uhdIndex', ...kucuk] : kucuk)
        .then(v => (dizinOkundu || !globalThis.UHD.kurulumGerekli(v.uhdPrefs, null) ? v
          : chrome.storage.local.get('uhdIndex').then(d => { dizinOkundu = true; return { ...v, ...d }; })));
      return okuma.then(/** @param {Record<string, any>} v */ v => {
        const tazeleme = loaded;
        if (loadFailed) setNotice('');
        loaded = true;
        loadFailed = false;
        btnSettings.disabled = false;
        btnTheme.disabled = false;
        btnUpdate.disabled = false;
        if (prefsRevision === initialPrefsRevision) prefs = v.uhdPrefs || {};
        if (quick) ozetTur = v.uhdTurFilter?.pinned === false || !Array.isArray(v.uhdTurFilter?.tur) ? [] : v.uhdTurFilter.tur;
        else if (!pendingTurWrites && turFilterRevision === initialTurFilterRevision) turFilterAl(v.uhdTurFilter, tazeleme);
        applyTheme(); syncPrivacy();
        kendiDurusma = v.uhdDurusmalar || null;
        masaustuDurusma = v.uhdMasaustuDurusma || null;
        gizli = v.uhdGizli || {};
        computeDurusma();
        goruldu = v.uhdEvrakGoruldu || {};
        pendingJob = v.uhdJob || null;
        ilkDizin(dizinOkundu, surum, v.uhdIndex);
        progress = v.uhdProgress || null;
        notes = v.uhdNotes || {};
        recent = v.uhdRecent || [];
        yuklemeyiCiz();
      }).catch(error => {
        // Tazeleme okunamazsa eldeki kopyalar kalır; sonraki yayınlar onları günceller. Bağlam gittiyse (eklenti güncellendi)
        // hata yutulmaz: sayfadaki unhandledrejection işleyicisi paneli durdurup “Yenile”yi gösterir.
        if (loaded && !loadFailed) { if (baglamGitti(error)) throw error; return; }
        loaded = false;
        loadFailed = true;
        btnSettings.disabled = true;
        btnTheme.disabled = true;
        btnUpdate.disabled = true;
        render();
        setNotice('Yerel ayarlar ve dosyalar okunamadı. Tekrar deneyin; eklentiyi güncellediyseniz UYAP sayfasını yenileyin.', 'err', { label: 'Tekrar dene', fn: loadInitial });
      });
    }
    loadInitial();
    // Masaüstünün son taramasındaki duruşmalar (yalnız eşitleme açık ve masaüstü bağlıyken; masaustu-senkron.js yokla).
    const masaustuYokla = () => { if (!document.hidden) globalThis.UHDMasaustuSenkron?.yokla?.().catch(() => {}); };
    masaustuYokla();
    document.addEventListener('visibilitychange', masaustuYokla);
    // Geri/ileri önbellekteki sayfa (UYAP sekmesi) depo yayınlarını almaz; dönünce görüldü, gizli, son açılan, not ve
    // tercih kopyaları eskiyle yazılmasın diye yeniden okunur.
    window.addEventListener('pageshow', e => { if (e.persisted && loaded) loadInitial(); });
    // Aynı sekmede başka bir UYAP hesabına geçildi (ya da bütün veriler silindi): önceki kişinin yazdığı ve açık bıraktığı
    // ad, dosya numarası ve not taslağı panelde kalmaz.
    function oncekiKisiyiUnut() {
      hesapSirasi++;
      clearTimeout(typeTimer); typeTimer = null;
      input.value = desk = tagEditor = '';
      person = editing = null;
      sel = 0; shownLimit = LIMIT;
      for (const draft of noteDrafts.values()) draft.rich?.destroy?.();
      noteDrafts.clear();
      dismissedNotices.clear();
      // Oturumluk filtreler yeni kişinin dosyalarını gizlerdi. Sabit yargı türü hesaplar arasında ortaktır (storage.js), kalır.
      clearFilters(false);
      readTurFilter(kayitliTur);
      // Elle konmuş bildirim önceki kişinin işini anlatır (“Geri al” dosya numarasını) ve yeni kişininkini engellerdi.
      manualNotice = undoNotice = false;
      setupScanNoticeId = null;
      showNotice('');
      if (!settings.hidden) for (const alan of ['myName', 'savcilikIlSec']) if (ayarAlani(alan)) ayarAlani(alan).value = '';
    }
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      // redraw: dizin dışındaki çizim nedeni; filtre: filtre satırı ve sekme sayaçları yenilenir.
      let redraw = false, filtre = false;
      // İlk hesap tanımada yalnız duyuru gelir; kişi aynıdır, yazdığı silinmez.
      const baskaHesap = !!ch.uhdHesapDuyuru && !!ch.uhdPrefs;
      if (baskaHesap) oncekiKisiyiUnut();
      if (ch.uhdPrefs) { prefsRevision++; prefs = ch.uhdPrefs.newValue || {}; applyTheme(); syncPrivacy(); redraw = true; }
      if (ch.uhdTurFilter && !quick) {
        turFilterRevision++;
        if (!pendingTurWrites) {
          turFilterAl(ch.uhdTurFilter.newValue, true);
          sel = 0; shownLimit = LIMIT;
          filtre = redraw = true;
        }
      }
      if (ch.uhdEvrakGoruldu) goruldu = ch.uhdEvrakGoruldu.newValue || {};
      if (ch.uhdJob) pendingJob = ch.uhdJob.newValue || null;
      if (ch.uhdGizli) { gizli = ch.uhdGizli.newValue || {}; filtre = redraw = true; }
      if (ch.uhdDurusmalar) kendiDurusma = ch.uhdDurusmalar.newValue || null;
      if (ch.uhdMasaustuDurusma) masaustuDurusma = ch.uhdMasaustuDurusma.newValue || null;
      if (ch.uhdDurusmalar || ch.uhdMasaustuDurusma || ch.uhdPrefs) { computeDurusma(); filtre = redraw = true; }
      // Görünmeyen panelde dizin okunmaz, bayat işaretlenir; sürüm duyurusunu görünür panel okuyup sonra çizer.
      const dizin = (!!ch.uhdIndex || !!ch.uhdIndexRev) && dizinDegisti(ch.uhdIndex);
      if (!dizin && ch.uhdEvrakGoruldu) computeYeni();
      if (ch.uhdEvrakGoruldu) filtre = redraw = true;
      if (ch.uhdNotes) { notes = ch.uhdNotes.newValue || {}; redraw = true; }
      if (ch.uhdRecent) recent = /** @type {any[]} */ (ch.uhdRecent.newValue) || [];
      if (ch.uhdProgress) {
        progress = ch.uhdProgress.newValue || null;
        if (!records.length) redraw = true;   // ilk kullanım ekranındaki düğmenin durumu
      }
      // Sekme satırını renderFilters kurduysa liste çizimi yeniden kurmaz; tek nedeni dizin olan çizim değişmeyen kartları korur.
      if (filtre || dizin) renderFilters();
      if ((redraw || dizin) && !editing && settings.hidden) render({ yalnizDizin: !redraw, sekmeler: !filtre && !dizin });
      if (!settings.hidden && (ch.uhdPrefs || ch.uhdGizli || ch.uhdUyapKoruma || ch.uhdUyapKorumaAyrinti || dizin || (ch.uhdProgress && running() !== ayarKosu))) refreshSettings(baskaHesap);
      // Ayarı başka sayfa değiştirmiş ya da Ayarlar izin penceresi açıkken yeniden çizilmiş olabilir: ekrandaki kutu depoyu gösterir.
      const hatirlatma = ch.uhdHatirlatmaAyar && settings.querySelector('[data-hatirlatma]');
      if (hatirlatma) hatirlatma.checked = /** @type {any} */ (ch.uhdHatirlatmaAyar.newValue)?.acik === true;
      if (dizin || ch.uhdProgress || ch.uhdJob) renderStatus();
      if (ch.uhdProgress || ch.uhdJob) syncSetupScanNotice();
      if ((ch.uhdProgress || ch.uhdJob) && syncCbsScan) syncCbsScan();
      if (dizin || ch.uhdProgress || ch.uhdEvrakGoruldu || ch.uhdDurusmalar || ch.uhdMasaustuDurusma || ch.uhdPrefs || ch.uhdNotes || ch.uhdGizli) autoNotice();
    });
    setInterval(() => { gunDenetle(); renderStatus(); }, 5000);

    // Popup ve bildirimlerden gelen görünüm isteği. Dizin tazelenirken arama kutusuna yeni yazılan metin korunur.
    function showView(name, { hatirlatma = false } = {}) {
      // Bilgisayar bildirimi yalnız görünüm adı taşır (gunluk-hatirlatma.js).
      if (name === 'notes-hatirlatma') { name = 'notes'; hatirlatma = true; }
      const arama = input.value;
      return dizinTazeyken(() => {
        if (hasDownloads && !downloadArea.hidden) showDownloads(false);
        if (name === 'hearings' || name === 'hearings-today' || name === 'hearings-cakisma') {
          showDurusmalar(name === 'hearings-today' ? 'today' : name === 'hearings-cakisma' ? 'cakisma' : 'week');
          return;
        }
        if (input.value === arama) input.value = '';
        // Filtreden bağımsız sayan yerden (bildirim, ana sayfa şeridi, Günüm) gelindi: sayılanı gizleyen filtre bu oturumluk kalkar.
        if (hatirlatma && (name === 'new' ? filtreninGizledigi(key => yeniMap.has(key)).length
          : name === 'notes' && globalThis.UHD.noteRemindDue(notes, todayIso(), filtreninGizledigi(key => notes[key])))) clearFilters(false);
        switchView(name === 'new' ? 'new' : name === 'notes' ? 'notes' : 'files');
        input.focus();
      });
    }

    return {
      root,
      input,
      setNotice,
      setSetupConnection(value) { onboarding?.setConnection?.(value); },
      focus() { if (hasDownloads && !downloadArea.hidden) downloadArea.querySelector('h3')?.focus(); else if (setupOpen) onboarding?.focus(); else { input.focus(); input.select(); } },
      setQuery(q) { desk = ''; tagEditor = ''; input.value = q || ''; render(); },
      setBusy,
      getNote: key => notes[key] || '',
      saveNote,
      // Panel gösterilince (content.js showPanel): gizliyken değişen dizin tek okumayla tazelenir, doluluk denetlenir, durum
      // çubuğu yenilenir.
      refreshStatus() { gorununce(); renderStatus(); },
      showDurusmalar: range => dizinTazeyken(() => showDurusmalar(range)),
      showDownloads,
      // Dosya ekranındaki "Bu dosyadaki yeni evrakları görüldü say".
      markSeen: (keys, kadar) => dizinTazeyken(() => markSeen(keys, false, kadar)),
      // Dosya ekranının dilekçe şablonu kart düğmesiyle aynı adı kullanır: Ayarlar'daki ad, boşsa otomatik bulunan ad.
      vekilAdi: () => myName(),
      showView
    };
  }

  globalThis.UHD.el = el;
  globalThis.UHD.xmlOnizleme = xmlOnizleme;
  globalThis.UHD.mountUI = mountUI;
  globalThis.UHD.ekTemaUygula = ekTemaUygula;
  globalThis.UHD.EK_TEMA_KABUK_CSS = EK_TEMA_KABUK_CSS;
})();
