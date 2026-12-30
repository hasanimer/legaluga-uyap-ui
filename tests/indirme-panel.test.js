const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/extension/indirme-panel.js'), 'utf8');
// Kurulum ve panel testlerinin ortak sentetik DOM'u.
const domTaklidi = require('./dom-taklidi.js');
const job = (extra = {}) => ({ id: 'plan-a', fileKey: 'file-a', rec: { dosyaNo: '2031/100', birimAdi: 'Sentetik İcra Dairesi' },
  status: 'paused', phase: 'idle', saved: 200, total: 10840, partCount: 2, inPart: 0, partBytes: 0,
  currentTitle: '', elapsedMs: 0, updatedAt: 10, lastPart: null, error: '', ...extra });
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness(states = [], options = {}) {
  const context = vm.createContext({ setTimeout, clearTimeout });
  const { Node, all } = domTaklidi();
  const document = { activeElement: null };
  document.createElement = tag => new Node(tag, null, document);
  const container = new Node('main', null, document);
  context.document = document;
  // Gölge kökü: içerideki odak yalnız kökün activeElement'inde görünür, belge gölge ana öğesini gösterir.
  const shadow = options.shadow ? { activeElement: null } : null;
  if (shadow) {
    const host = new Node('div', null, document);
    Node.prototype.getRootNode = () => shadow;
    Node.prototype.focus = function () { shadow.activeElement = this; document.activeElement = host; };
  }
  const calls = [], subscribers = new Set();
  let snapshot = states, retained;
  const manager = {
    list() { calls.push(['list']); if (options.listError) throw options.listError; return snapshot; },
    subscribe(fn) {
      calls.push(['subscribe']); subscribers.add(fn); retained = fn;
      if (options.immediate !== false) fn(snapshot);
      return () => { calls.push(['unsubscribe']); subscribers.delete(fn); };
    },
    start(...args) { calls.push(['start', ...args]); },
    pause(key) { calls.push(['pause', key]); return options.pause?.(key); },
    resume(key, extra) { calls.push(extra === undefined ? ['resume', key] : ['resume', key, JSON.parse(JSON.stringify(extra))]); return options.resume?.(key, extra); },
    ...(options.forget ? { forget(key) { calls.push(['forget', key]); return options.forget(key); } } : {})
  };
  options.baglam?.(context);
  vm.runInContext(source, context);
  const api = context.UHDBulkPanel.mount(container, { manager,
    ...(options.callbacks === false ? {} : {
      openFile(key) { calls.push(['open', key]); return options.open?.(key); },
      showPart(value) { calls.push(['folder', JSON.parse(JSON.stringify(value))]); return options.folder?.(value); }
    }) });
  const field = (name, key) => all(key ? all(container).find(node => node.attrs['data-file-key'] === key) : container)
    .find(node => node.attrs['data-download'] === name);
  return { api, manager, calls, container, document, shadow, field, all: () => all(container),
    update(next) { snapshot = next; for (const fn of subscribers) fn(next); },
    late(next) { retained(next); } };
}

test('boş İndirmeler alanı işi başlatmadan abonelik kurar ve açık boş durumu gösterir', () => {
  const h = harness();
  assert.equal(h.field('count').textContent, '0 indirme');
  assert.equal(h.field('empty').hidden, false);
  assert.match(h.field('empty').textContent, /Toplu indir/);
  assert.deepEqual(h.calls, [['subscribe']]);
  assert.equal(h.field('panel').attrs['aria-labelledby'], h.all().find(node => node.tag === 'h3').attrs.id);
  assert.equal(h.field('list').attrs.role, 'list');
  h.api.destroy();
});

test('1000 altındaki sayılar yerel biçimlendirici kurulmadan yazılır; çıktı tr-TR biçimiyle aynı kalır', () => {
  let cagri = 0;
  const h = harness([], { baglam: context => {
    const proto = vm.runInContext('Number.prototype', context), asil = proto.toLocaleString;
    proto.toLocaleString = function (...args) { cagri++; return asil.apply(this, args); };
  } });
  assert.equal(h.field('count').textContent, '0 indirme');
  assert.equal(cagri, 0, 'gizli panelin ilk çiziminde toLocaleString çağrılmaz');
  h.update([job({ saved: 20, total: 100 }), job({ id: 'plan-b', fileKey: 'file-b', status: 'running', saved: 999, total: 999, partCount: 3 })]);
  assert.equal(h.field('count').textContent, '2 indirme · 1 sürüyor');
  assert.equal(cagri, 0);
  h.update([job({ saved: 1000, total: 10840 })]);
  assert.match(h.field('saved', 'file-a').textContent, /1\.000 \/ 10\.840 evrak işlendi/);
  assert.ok(cagri > 0);
  h.api.destroy();
  const context = vm.createContext({}); vm.runInContext(source, context);
  const { sayimMetni } = context.UHDBulkPanel;
  for (const n of [...Array.from({ length: 999 }, (_, i) => i + 1), 1000, 1234, 10840, 999999, 1000000, Number.MAX_SAFE_INTEGER])
    assert.equal(sayimMetni({ saved: n }), `${n.toLocaleString('tr-TR')} evrak indi.`);
});

test('yüzde alınan evrakları sayar, diske kaydedilen sayı ayrı yazılır; ölçülen parça boyutu ayrı görünür', () => {
  const state = job({ status: 'running', phase: 'fetching', saved: 230, inPart: 47,
    partBytes: 2 * 1024 * 1024, currentTitle: 'Sentetik belge', elapsedMs: 80000 });
  const before = JSON.stringify(state), h = harness([state]);
  assert.equal(h.field('count').textContent, '1 indirme · 1 sürüyor');
  assert.equal(h.field('status', 'file-a').textContent, 'Evraklar alınıyor');
  assert.equal(h.field('percent', 'file-a').textContent, '%2');
  assert.equal(h.field('progress', 'file-a').attrs.value, '2');
  assert.match(h.field('saved', 'file-a').textContent, /277 \/ 10\.840 evrak işlendi · 230 diske kaydedildi/);
  assert.match(h.field('received', 'file-a').textContent, /47.*henüz kaydedilmedi/);
  assert.equal(h.field('bytes', 'file-a').textContent, 'Bu parça: 2 MiB');
  assert.equal(h.field('elapsed', 'file-a').textContent, 'Etkin süre: 1 dk 20 sn');
  assert.match(h.field('parts', 'file-a').textContent, /2 ZIP parçası/);
  assert.doesNotMatch(h.container.textContent, /ETA|kalan ~|toplam.*MiB/);
  assert.equal(JSON.stringify(state), before);
  h.api.destroy();
});

test('ilk parça diske yazılmadan da yüzde alınan evrakla ilerler; doğrulanmış cursor geldikten sonra tamamlanır', () => {
  const state = job({ status: 'running', phase: 'saving', saved: 0, total: 100, partCount: 0, inPart: 40 });
  const h = harness([state]);
  assert.equal(h.field('percent', 'file-a').textContent, '%40');
  assert.match(h.field('saved', 'file-a').textContent, /40 \/ 100 evrak işlendi · 0 diske kaydedildi/);
  assert.equal(h.field('status', 'file-a').textContent, 'ZIP diske kaydediliyor');
  assert.equal(h.field('folder', 'file-a').hidden, true);
  h.update([job({ status: 'complete', saved: 100, total: 100, partCount: 1,
    lastPart: { downloadId: 7, filename: 'sentetik.zip', completedAt: 1900000000000 } })]);
  assert.equal(h.field('percent', 'file-a').textContent, '%100');
  assert.equal(h.field('status', 'file-a').textContent, 'Tamamlandı');
  assert.equal(h.field('control', 'file-a').hidden, true);
  assert.equal(h.field('folder', 'file-a').hidden, false);
  assert.equal(h.field('last', 'file-a').hidden, false);
  assert.match(h.field('live').textContent, /Tamamlandı.*100 \/ 100/);
  h.api.destroy();
});

test('kuyruktaki işi duraklatma ve başka dosyaya devam etme doğru fileKey ile tek kez çağrılır', async () => {
  const h = harness([job({ id: '', status: 'queued', phase: 'waiting' }),
    job({ id: 'plan-b', fileKey: 'file-b', rec: { dosyaNo: '2031/200', birimAdi: 'Başka Daire' }, status: 'error', error: 'Sentetik bağlantı hatası' })]);
  assert.equal(h.field('count').textContent, '2 indirme · 1 sırada');
  assert.equal(h.field('control', 'file-a').textContent, 'Duraklat');
  assert.equal(h.field('control', 'file-b').textContent, 'Kaldığı yerden devam et');
  await h.field('control', 'file-a').click();
  await h.field('control', 'file-b').click();
  assert.deepEqual(h.calls, [['subscribe'], ['pause', 'file-a'], ['resume', 'file-b']]);
  assert.match(h.field('error', 'file-b').textContent, /bağlantı/);
  assert.equal(h.field('job', 'file-b').attrs.role, 'listitem');
  h.api.destroy();
});

test('bekleyen kontrol tekrar çağrılmaz ve asenkron hata kaydedilmiş ilerlemeyi korur', async () => {
  let reject;
  const pending = new Promise((resolve, fail) => { reject = fail; });
  const h = harness([job()], { resume: () => pending });
  const first = h.field('control', 'file-a').click();
  assert.equal(h.field('control', 'file-a').disabled, true);
  await h.field('control', 'file-a').click();
  reject(new Error('Sentetik hata <script>literal</script>'));
  await first;
  assert.equal(h.field('control', 'file-a').disabled, false);
  assert.match(h.field('error', 'file-a').textContent, /Sentetik hata <script>literal<\/script>/);
  assert.match(h.field('saved', 'file-a').textContent, /200 \/ 10\.840/);
  assert.equal(h.calls.filter(call => call[0] === 'resume').length, 1);
  assert.equal(h.all().some(node => node.tag === 'script'), false);
  h.api.destroy();
});

test('duraklatılan fetch/paketleme/kayıt bitene kadar Devam et çalışmaz; prefix kaydolunca yeniden etkinleşir', async () => {
  const h = harness([job({ status: 'running', phase: 'fetching', inPart: 47 })], {
    pause: () => h.update([job({ status: 'paused', phase: 'fetching', inPart: 47 })])
  });
  await h.field('control', 'file-a').click();
  for (const phase of ['fetching', 'packing', 'saving']) {
    h.update([job({ status: 'paused', phase, inPart: 47, persistentPending: false })]);
    assert.equal(h.field('status', 'file-a').textContent, 'Duraklatılıyor…', phase);
    assert.equal(h.field('control', 'file-a').textContent, 'Duraklatılıyor…', phase);
    assert.equal(h.field('control', 'file-a').disabled, true, phase);
    assert.match(h.field('saved', 'file-a').textContent, /247 \/ 10\.840 evrak işlendi · 200 diske kaydedildi/);
    await h.field('control', 'file-a').click();
  }
  assert.equal(h.calls.filter(call => call[0] === 'pause').length, 1);
  assert.equal(h.calls.some(call => call[0] === 'resume'), false);
  h.update([job({ status: 'paused', phase: 'idle', saved: 247, partCount: 3, inPart: 0 })]);
  assert.equal(h.field('status', 'file-a').textContent, 'Duraklatıldı');
  assert.equal(h.field('control', 'file-a').textContent, 'Kaldığı yerden devam et');
  assert.equal(h.field('control', 'file-a').disabled, false);
  assert.equal(h.field('percent', 'file-a').textContent, '%2');
  await h.field('control', 'file-a').click();
  assert.deepEqual(h.calls.at(-1), ['resume', 'file-a']);
  h.api.destroy();
});

test('kalıcı bekleyen Chrome kaydı duraklatma geçişi sayılmaz; elle durum kontrolü engellenmez', async () => {
  const h = harness([job({ status: 'paused', phase: 'waiting', persistentPending: true })]);
  assert.equal(h.field('status', 'file-a').textContent, 'Duraklatıldı');
  assert.equal(h.field('control', 'file-a').textContent, 'İndirme durumunu kontrol et');
  assert.equal(h.field('control', 'file-a').disabled, false);
  assert.equal(h.field('folder', 'file-a').hidden, true);
  assert.equal(h.calls.some(call => call[0] === 'resume'), false);
  await h.field('control', 'file-a').click();
  assert.deepEqual(h.calls.at(-1), ['resume', 'file-a']);
  assert.match(h.field('saved', 'file-a').textContent, /200 \/ 10\.840/);
  h.api.destroy();
});

test('eski işte reader yoksa dosyayı açma önerilir; açma kendiliğinden yapılmaz', async () => {
  const h = harness([job()], { resume: () => { throw Object.assign(new Error('Reader yok'), { code: 'SOURCE_REQUIRED' }); } });
  await h.field('control', 'file-a').click();
  assert.match(h.field('error', 'file-a').textContent, /UYAP dosyasını açın.*Toplu indir/);
  assert.equal(h.calls.some(call => call[0] === 'open'), false);
  await h.field('open', 'file-a').click();
  assert.deepEqual(h.calls.at(-1), ['open', 'file-a']);
  h.api.destroy();
});

test('klasörde göster yalnız işin doğrulanmış son parça kimliğini root callback’ine iletir', async () => {
  const h = harness([job({ status: 'complete', saved: 10840, partCount: 109,
    lastPart: { downloadId: 0, filename: '<a>sentetik.zip', completedAt: 1900000000000 } })]);
  await h.field('folder', 'file-a').click();
  assert.deepEqual(h.calls.at(-1), ['folder', { fileKey: 'file-a', jobId: 'plan-a', downloadId: 0 }]);
  assert.equal(h.all().some(node => node.tag === 'a'), false);
  h.update([job({ lastPart: { downloadId: -1, completedAt: 1900000000000 } })]);
  assert.equal(h.field('folder', 'file-a').hidden, true);
  h.update([job({ id: '', lastPart: { downloadId: 4, completedAt: 1900000000000 } })]);
  assert.equal(h.field('folder', 'file-a').hidden, true);
  h.api.destroy();
});

test('her evrak/byte olayı okunmaz; aşama, parça ve hata değişimleri erişilebilir biçimde bildirilir', () => {
  const state = job({ status: 'running', phase: 'fetching' }), h = harness([state]);
  assert.equal(h.field('live').textContent, '');
  h.update([{ ...state, inPart: 1, partBytes: 100, currentTitle: 'Birinci belge', elapsedMs: 5000 }]);
  assert.equal(h.field('live').textContent, '');
  h.update([{ ...state, inPart: 2, partBytes: 200, currentTitle: 'İkinci belge', elapsedMs: 7000 }]);
  assert.equal(h.field('live').textContent, '');
  h.update([{ ...state, phase: 'packing', inPart: 2 }]);
  assert.match(h.field('live').textContent, /ZIP hazırlanıyor/);
  const previous = h.field('live').textContent;
  h.update([{ ...state, phase: 'packing', inPart: 2, partBytes: 200 }]);
  assert.equal(h.field('live').textContent, previous);
  h.update([{ ...state, saved: 300, partCount: 3 }]);
  assert.match(h.field('live').textContent, /300 \/ 10\.840/);
  h.update([{ ...state, status: 'error', phase: 'idle', error: 'Sentetik oturum hatası' }]);
  assert.match(h.field('live').textContent, /Sentetik oturum hatası/);
  assert.equal(h.field('live').attrs['aria-live'], 'polite');
  assert.equal(h.field('live').attrs['aria-atomic'], 'true');
  h.api.destroy();
});

test('canlı ilerleme düğmeyi yeniden yaratmaz; tamamlanan/kaldırılan işte odak görünür hedefe geçer', () => {
  const state = job({ status: 'running', phase: 'fetching' }), h = harness([state]);
  const control = h.field('control', 'file-a'); control.focus();
  h.update([{ ...state, inPart: 3 }]);
  assert.equal(h.field('control', 'file-a'), control);
  assert.equal(h.document.activeElement, control);
  h.update([job({ status: 'complete', saved: 10840, lastPart: { downloadId: 7, completedAt: 1900000000000 } })]);
  assert.equal(h.document.activeElement, h.field('folder', 'file-a'));
  h.update([]);
  assert.equal(h.document.activeElement.tag, 'h3');
  assert.equal(h.field('count').textContent, '0 indirme');
  h.api.destroy();
});

test('gölge kökü içinde de gizlenen ya da kaldırılan düğmenin odağı görünür hedefe geçer', () => {
  const state = job({ status: 'running', phase: 'fetching' }), h = harness([state], { shadow: true });
  h.field('control', 'file-a').focus();
  h.update([job({ status: 'complete', saved: 10840, lastPart: { downloadId: 7, completedAt: 1900000000000 } })]);
  assert.equal(h.shadow.activeElement, h.field('folder', 'file-a'));
  h.update([]);
  assert.equal(h.shadow.activeElement.tag, 'h3');
  h.api.destroy();
});

test('aynı başlıkların satır kimliği ayrıdır; başlık ve evrak içeriği sınırlı literal metindir', () => {
  const title = '<img onerror=x>'.repeat(30);
  const h = harness([job({ rec: { dosyaNo: title, birimAdi: title }, status: 'running', phase: 'fetching', currentTitle: title }),
    job({ id: 'plan-b', fileKey: 'file-b', rec: { dosyaNo: title, birimAdi: title } })]);
  const first = h.field('job', 'file-a'), second = h.field('job', 'file-b');
  assert.notEqual(first.attrs['aria-labelledby'], second.attrs['aria-labelledby']);
  assert.ok(h.field('title', 'file-a').textContent.length <= 100);
  assert.ok(h.field('current', 'file-a').textContent.length <= 227);
  assert.equal(h.all().some(node => node.tag === 'img'), false);
  assert.match(h.field('title', 'file-a').textContent, /<img onerror=x>/);
  h.api.destroy();
});

test('başlangıç okuma hatası açık kalır; yeniden okuma önceki işin kaydını değiştirmez', async () => {
  const options = { immediate: false, listError: new Error('Sentetik kayıt hatası') }, h = harness([job()], options);
  assert.equal(h.field('problem').hidden, false);
  assert.equal(h.field('empty').hidden, true);
  assert.equal(h.field('retry').hidden, false);
  delete options.listError;
  await h.field('retry').click();
  assert.equal(h.field('problem').hidden, true);
  assert.equal(h.field('retry').hidden, true);
  assert.match(h.field('saved', 'file-a').textContent, /200 \/ 10\.840/);
  assert.equal(h.calls.some(call => ['resume', 'start', 'pause'].includes(call[0])), false);
  h.api.destroy();
});

test('panel kapanışı aboneliği temizler, işi durdurmaz ve geç asenkron sonuç DOM’a dönmez', async () => {
  let reject;
  const pending = new Promise((resolve, fail) => { reject = fail; });
  const h = harness([job()], { resume: () => pending });
  const click = h.field('control', 'file-a').click();
  h.api.destroy(); h.api.destroy();
  h.late([job({ status: 'complete', saved: 10840 })]);
  reject(new Error('Geç sentetik hata')); await click; await flush();
  assert.equal(h.container.kids.length, 0);
  assert.equal(h.calls.filter(call => call[0] === 'unsubscribe').length, 1);
  assert.equal(h.calls.some(call => call[0] === 'pause'), false);
});

test('isteğe bağlı dosya/klasör callback’leri yokken ilgili düğmeler gösterilmez', () => {
  const h = harness([job({ lastPart: { downloadId: 7, completedAt: 1900000000000 } })], { callbacks: false });
  assert.equal(h.field('open', 'file-a').hidden, true);
  assert.equal(h.field('folder', 'file-a').hidden, true);
  h.api.destroy();
});

test('gizli tamamlanmış ve geçersiz parça düğmelerine programatik tıklama yeni iş başlatmaz', async () => {
  const h = harness([job({ status: 'complete', saved: 10840, lastPart: { downloadId: -1, completedAt: 1900000000000 } })]);
  await h.field('control', 'file-a').click();
  await h.field('folder', 'file-a').click();
  assert.deepEqual(h.calls, [['subscribe']]);
  h.api.destroy();
});

test('iş listeden kaldırılırsa bekleyen kontrolün geç hatası başka işin bildirimine dönüşmez', async () => {
  let reject;
  const pending = new Promise((resolve, fail) => { reject = fail; });
  const h = harness([job()], { resume: () => pending });
  const control = h.field('control', 'file-a'), click = control.click();
  h.update([]);
  const previous = h.field('live').textContent;
  reject(new Error('Kaldırılmış işin geç hatası')); await click;
  assert.equal(h.field('live').textContent, previous);
  await control.click();
  assert.equal(h.calls.filter(call => call[0] === 'resume').length, 1);
  h.api.destroy();
});

test('atlanan evrak sayısı ayrı not olarak görünür ve bildirilir; tamamlanan iş eksik diye işaretlenir', () => {
  const state = job({ status: 'running', phase: 'fetching' }), h = harness([state]);
  assert.equal(h.field('skipped').hidden, true);
  h.update([{ ...state, saved: 300, partCount: 3, skipped: 2 }]);
  assert.equal(h.field('skipped').hidden, false);
  assert.equal(h.field('skipped').textContent, '2 evrak indirilemedi; ZIP içinde yerine “İNDİRİLEMEDİ” notu var.');
  assert.doesNotMatch(h.field('skipped').textContent, /elle aç/);
  // İşlenen 300 hedefin 2'si not: diske kaydedilen belge 298.
  assert.match(h.field('saved').textContent, /300 \/ 10\.840 evrak işlendi · 298 diske kaydedildi/);
  assert.match(h.field('live').textContent, /300 \/ 10\.840 evrak işlendi\. 2 evrak indirilemedi;/);
  h.update([{ ...state, status: 'complete', phase: 'idle', saved: 10840, partCount: 109, skipped: 210, skippedEk: 205, dusen: 9 }]);
  assert.equal(h.field('status').textContent, 'Tamamlandı (eksik)');
  assert.equal(h.field('skipped').hidden, false);
  assert.match(h.field('saved').textContent, /10\.840 \/ 10\.840 evrak işlendi · 10\.630 diske kaydedildi/);
  assert.equal(h.field('skipped').textContent, '210 evrak indirilemedi (205’i ek); ZIP içinde yerine “İNDİRİLEMEDİ” notu var. 9 evrak aynı bilgileri taşıdığı için ayrı ayrı alınamadı.');
  // Yalnız plana alınamayan evrak varsa iş yine eksik tamamlanmıştır.
  h.update([{ ...state, status: 'complete', phase: 'idle', saved: 10840, partCount: 109, skipped: 0, dusen: 1 }]);
  assert.equal(h.field('status').textContent, 'Tamamlandı (eksik)');
  assert.equal(h.field('skipped').textContent, '1 evrak aynı bilgileri taşıdığı için ayrı ayrı alınamadı.');
  h.update([{ ...state, status: 'complete', phase: 'idle', saved: 10840, partCount: 109, skipped: 0 }]);
  assert.equal(h.field('status').textContent, 'Tamamlandı'); assert.equal(h.field('skipped').hidden, true);
  h.api.destroy();
});

test('dosya ekranı sayımı inen, notla geçilen (iyelik ekiyle kaçı ek) ve plana alınamayan evrakı ayırır; sıfır olan kısım yazılmaz', () => {
  const context = vm.createContext({}); vm.runInContext(source, context);
  const { sayimMetni, kartSayimi, karisikMetni } = context.UHDBulkPanel;
  assert.equal(sayimMetni({ saved: 712, skipped: 210, skippedEk: 205, dusen: 9 }),
    '502 evrak indi. 210 evrak indirilemedi (205’i ek); ZIP içinde yerine “İNDİRİLEMEDİ” notu var. 9 evrak aynı bilgileri taşıdığı için ayrı ayrı alınamadı.');
  for (const [ek, metin] of [[1, '1’i'], [6, '6’sı'], [10, '10’u'], [40, '40’ı'], [100, '100’ü'], [1000, '1.000’i']])
    assert.match(sayimMetni({ saved: 2000, skipped: 1500, skippedEk: ek }), new RegExp(`\\(${metin.replace('.', '\\.')} ek\\)`));
  assert.equal(sayimMetni({ saved: 3, skipped: 0, dusen: 0 }), '3 evrak indi.');
  assert.equal(sayimMetni({ saved: 3, skipped: 3 }, { inen: false }), '3 evrak indirilemedi; ZIP içinde yerine “İNDİRİLEMEDİ” notu var.');
  assert.equal(sayimMetni({}), '');
  // Liste indirme sürerken yenilendi: eşlerin hepsinin indiği doğrulanamadı.
  const dogrulanamadi = 'Evrak listesi indirme sırasında yenilendi; birbirinden ayırt edilemeyen 2 belgenin hepsinin indiği doğrulanamadı. Bu belgeler bu indirmede inmiş sayılmadı; hepsi aynı ZIP’te inene dek “İnmemişler” seçiminde kalır.';
  assert.equal(karisikMetni(2), dogrulanamadi); assert.equal(karisikMetni(0), ''); assert.equal(karisikMetni(undefined), '');
  assert.equal(sayimMetni({ saved: 3, karisik: 2 }), `3 evrak indi. ${dogrulanamadi}`);
  assert.equal(kartSayimi(null, { cursor: 3, targets: [{}, {}, {}], status: 'complete', parts: [{ karisik: [1, 2] }] }), `3 evrak indi. ${dogrulanamadi}`);
  // Motor özeti yoksa kayıtlı plandan sayılır: notlar parça kayıtlarından, ek olanlar hedeflerden; alanı olmayan eski planda düşen 0.
  const plan = { cursor: 3, status: 'paused', targets: [{ k: 'a' }, { k: 'a|ek|0', ana: { k: 'a' } }, { k: 'b' }, { k: 'c' }], parts: [{ skipped: [1, 2] }] };
  assert.equal(kartSayimi(null, plan), '1 evrak indi. 2 evrak indirilemedi (1’i ek); ZIP içinde yerine “İNDİRİLEMEDİ” notu var.');
  assert.equal(kartSayimi(null, { ...plan, parts: [{}] }), '', 'süren işte inemeyen yoksa ilerleme yeter');
  assert.equal(kartSayimi(null, { ...plan, cursor: 4, status: 'complete', parts: [{}], dusen: 2 }), '4 evrak indi. 2 evrak aynı bilgileri taşıdığı için ayrı ayrı alınamadı.');
  assert.equal(kartSayimi({ saved: 5, skipped: 1, status: 'complete' }, plan), '4 evrak indi. 1 evrak indirilemedi; ZIP içinde yerine “İNDİRİLEMEDİ” notu var.');
});

test('takılan evrak için atlama düğmesi yalnız motor bildirince görünür ve o evrakın kimliğiyle ister', async () => {
  const durdu = job({ status: 'error', phase: 'idle', error: 'Bu evrak 128 MiB sınırını aşıyor.' }), h = harness([durdu]);
  assert.equal(h.field('skip').hidden, true, 'bildirim yokken atlama sunulmaz');
  assert.equal(h.field('error').textContent, 'Bu evrak 128 MiB sınırını aşıyor.');
  // Tanınmayan neden ya da eksik kimlik düğmeyi açmaz.
  for (const stuck of [{ jobId: 'plan-a', cursor: 200, neden: 'oturum' }, { cursor: 200, neden: 'buyuk' }, { jobId: 'plan-a', cursor: -1, neden: 'buyuk' }]) {
    h.update([{ ...durdu, stuck }]);
    assert.equal(h.field('skip').hidden, true, JSON.stringify(stuck));
  }
  h.update([{ ...durdu, stuck: { jobId: 'plan-a', cursor: 200, neden: 'buyuk', tur: 'Sentetik  Bilirkişi Raporu', tarih: '03.10.2026' } }]);
  assert.equal(h.field('skip').hidden, false);
  assert.equal(h.field('skip').textContent, 'Bu evrakı atla ve sürdür');
  assert.match(h.field('skip').attrs['aria-label'], /2031\/100: alınamayan evrakı atla/);
  assert.match(h.field('error').textContent, /^Bu evrak 128 MiB sınırını aşıyor: Sentetik Bilirkişi Raporu · 03\.10\.2026\. Devam et yeniden dener; “Bu evrakı atla ve sürdür” ZIP’e/);
  assert.equal(h.field('control').textContent, 'Kaldığı yerden devam et');
  assert.match(h.field('live').textContent, /Bu evrak 128 MiB sınırını aşıyor: Sentetik Bilirkişi Raporu.*“Bu evrakı atla ve sürdür”/, 'duyuru atlama seçeneğini söyler');
  // UYAP'ın reddettiği evrak da aynı düğmeyle atlanır; neden kartta yazar.
  h.update([{ ...durdu, error: 'UYAP: Sentetik evrak bulunamadı.', stuck: { jobId: 'plan-a', cursor: 200, neden: 'reddedildi', tur: 'Sentetik Dilekçe', tarih: '03.10.2026' } }]);
  assert.equal(h.field('skip').hidden, false);
  assert.match(h.field('error').textContent, /^UYAP bu evrakı vermiyor: Sentetik Dilekçe · 03\.10\.2026\. Devam et yeniden dener; “Bu evrakı atla ve sürdür” ZIP’e/);
  await h.field('skip').click();
  assert.deepEqual(h.calls.filter(call => call[0] === 'resume'), [['resume', 'file-a', { skip: { jobId: 'plan-a', cursor: 200 } }]]);
  // İş yeniden başlayınca düğme kalkar.
  h.update([job({ status: 'running', phase: 'fetching' })]);
  assert.equal(h.field('skip').hidden, true);
  // Motor onayı reddederse neden kartta görünür.
  const r = harness([{ ...durdu, stuck: { jobId: 'plan-a', cursor: 200, neden: 'bos' } }], { resume() { throw new Error('Atlanacak evrak doğrulanamadı. Devam et’e basıp yeniden deneyin.'); } });
  assert.match(r.field('error').textContent, /^UYAP bu evrakı boş döndürüyor: evrak\./);
  await r.field('skip').click();
  assert.match(r.field('error').textContent, /^Atlanacak evrak doğrulanamadı/);
  h.api.destroy(); r.api.destroy();
});

test('mola açıkça yazılır ve duyurulur; kalan süre yalnız sürerken ve 5 dakikaya yuvarlı görünür', () => {
  const surer = job({ status: 'running', phase: 'fetching', currentTitle: 'Sentetik Evrak' }), h = harness([surer]);
  assert.equal(h.field('status').textContent, 'Evraklar alınıyor');
  assert.equal(h.field('eta').hidden, true);
  assert.equal(h.field('current').textContent, 'Evrak: Sentetik Evrak');
  h.update([{ ...surer, restUntil: Date.now() + 45000, etaMs: 23 * 60000 }]);
  assert.match(h.field('status').textContent, /^Mola veriliyor · \d+ sn$/);
  assert.match(h.field('current').textContent, /^Eklenti UYAP’a art arda istek göndermemek için bekliyor\. İndirme \d{2}:\d{2}:\d{2} civarında kendiliğinden devam eder\.$/);
  assert.match(h.field('live').textContent, /Mola veriliyor/);
  assert.equal(h.field('eta').textContent, 'Kalan süre: yaklaşık 25 dk');
  // Geçmiş mola anı ve duraklatılmış iş mola göstermez.
  h.update([{ ...surer, restUntil: Date.now() - 1, etaMs: 2 * 3600000 + 60000 }]);
  assert.equal(h.field('status').textContent, 'Evraklar alınıyor');
  assert.equal(h.field('eta').textContent, 'Kalan süre: yaklaşık 2 sa 5 dk');
  h.update([{ ...surer, etaMs: 60000 }]);
  assert.equal(h.field('eta').textContent, 'Kalan süre: 5 dakikadan az');
  h.update([{ ...surer, status: 'paused', phase: 'idle', restUntil: Date.now() + 45000, etaMs: 60000 }]);
  assert.equal(h.field('status').textContent, 'Duraklatıldı');
  assert.equal(h.field('eta').hidden, true);
  h.api.destroy();
});

// Tek ZIP indirmesi motor kaydına girmez; sayfa kabuğu onu "zip:" anahtarıyla aynı listeye ekler.
const zipJob = (extra = {}) => job({ kind: 'zip', key: 'zip:file-a', id: '', status: 'running', phase: 'fetching', saved: 3, total: 10,
  partCount: 0, missing: 0, currentTitle: 'Sentetik Dilekçe', ...extra });
const card = (h, jobKey) => h.all().find(node => node.attrs['data-job-key'] === jobKey);
// Bu testlerde tek kart vardır; alan doğrudan panelden bulunur.
const zipField = (h, name) => h.field(name);

test('tek ZIP kartı alınan evrakı sayar; parça ve klasör yoktur, Durdur kendi anahtarıyla çağrılır', async () => {
  const h = harness([zipJob()]);
  assert.equal(zipField(h, 'status').textContent, 'Evraklar alınıyor');
  assert.equal(zipField(h, 'saved').textContent, '3 / 10 evrak alındı');
  assert.equal(zipField(h, 'percent').textContent, '%30');
  assert.equal(zipField(h, 'parts').hidden, true);
  assert.equal(zipField(h, 'folder').hidden, true);
  assert.equal(zipField(h, 'control').hidden, false);
  assert.equal(zipField(h, 'control').textContent, 'Durdur');
  await zipField(h, 'control').click();
  await flush();
  assert.deepEqual(h.calls.filter(call => call[0] === 'pause'), [['pause', 'zip:file-a']]);
  assert.equal(zipField(h, 'open').hidden, false, 'süren tek ZIP’te Dosyayı aç görünür: indirme dosya penceresinden bağımsız sürer');
  await zipField(h, 'open').click();
  await flush();
  assert.deepEqual(h.calls.filter(call => call[0] === 'open'), [['open', 'file-a']], 'Dosyayı aç dosya anahtarını kullanır');
  h.update([zipJob({ status: 'complete', phase: 'idle', saved: 10 })]);
  assert.equal(zipField(h, 'open').hidden, false);
  await zipField(h, 'open').click();
  await flush();
  assert.deepEqual(h.calls.filter(call => call[0] === 'open'), [['open', 'file-a'], ['open', 'file-a']]);
  h.api.destroy();
});

test('durdurulan tek ZIP eksik ZIP hazırlanırken yeniden durdurulamaz', async () => {
  const h = harness([zipJob({ stopping: true })]);
  assert.equal(zipField(h, 'status').textContent, 'Durduruluyor…');
  assert.equal(zipField(h, 'control').disabled, true);
  assert.equal(zipField(h, 'control').textContent, 'Durduruluyor…');
  await zipField(h, 'control').click();
  h.update([zipJob({ stopping: true, phase: 'packing' })]);
  assert.equal(zipField(h, 'control').disabled, true, 'ZIP hazırlanırken de kapalı kalır');
  await zipField(h, 'control').click();
  assert.deepEqual(h.calls.filter(call => call[0] === 'pause'), []);
  h.update([zipJob({ status: 'complete', phase: 'idle', saved: 4, missing: 6, stopping: false })]);
  assert.equal(zipField(h, 'status').textContent, 'ZIP indirildi (eksik)');
  assert.doesNotMatch(zipField(h, 'skipped').textContent, /tekrar dene/i);
  h.api.destroy();
});

test('aynı dosyanın kayıtlı parçalı planı ile tek ZIP indirmesi iki ayrı kart olur', () => {
  const h = harness([job(), zipJob()]);
  assert.equal(h.field('count').textContent, '2 indirme · 1 sürüyor');
  assert.ok(card(h, 'file-a'), 'parçalı plan kartı');
  assert.ok(card(h, 'zip:file-a'), 'tek ZIP kartı');
  h.update([job()]);
  assert.equal(card(h, 'zip:file-a'), undefined, 'listeden kalkan tek ZIP kartı kaldırılır');
  assert.ok(card(h, 'file-a'));
  h.api.destroy();
});

test('biten tek ZIP eksikleri rapora yönlendirir; durdurulan tek ZIP sürdürülemez', () => {
  const h = harness([zipJob({ status: 'complete', phase: 'idle', saved: 8, missing: 2 })]);
  assert.equal(zipField(h, 'status').textContent, 'ZIP indirildi (eksik)');
  assert.match(zipField(h, 'skipped').textContent, /2 evrak alınamadı; .*indirme raporunda/);
  assert.equal(zipField(h, 'control').hidden, true);
  h.update([zipJob({ status: 'paused', phase: 'idle', error: 'ZIP oluşturulmadı.' })]);
  assert.equal(zipField(h, 'status').textContent, 'Durduruldu');
  assert.equal(zipField(h, 'control').hidden, true, 'tek ZIP için Devam et sunulmaz');
  assert.equal(zipField(h, 'error').textContent, 'ZIP oluşturulmadı.');
  h.update([zipJob({ status: 'complete', phase: 'idle', saved: 10 })]);
  assert.equal(zipField(h, 'status').textContent, 'ZIP indirildi');
  assert.equal(zipField(h, 'skipped').hidden, true);
  h.api.destroy();
});

// İndirme temposu (Toplu indir sekmesi): sayılar ve son denetim tam eklentinin service worker'ındadır; burada onun yanıtı sentetik verilir.
function tempoHarness(prefs = {}, { depo = false } = {}) {
  const context = vm.createContext({});
  const { Node, all } = domTaklidi();
  vm.runInContext(source, context);
  const document = {};
  const plain = value => JSON.parse(JSON.stringify(value));
  const el = (tag, attrs, ...kids) => { const node = new Node(tag, attrs, document); node.append(...kids); return node; };
  const ALANLAR = ['indirmeAraMin', 'indirmeAraMax', 'indirmeMolaHer', 'indirmeMolaMin', 'indirmeMolaMax'];
  const h = { ALANLAR, storage: { uhdPrefs: prefs }, sorular: [], yamalar: [], plain };
  const chrome = { storage: { local: { get: async () => ({ uhdPrefs: plain(h.storage.uhdPrefs) }), set: async value => { Object.assign(h.storage, plain(value)); } } },
    runtime: { sendMessage: async msg => {
      h.sorular.push(plain(msg));
      const tam = ALANLAR.every(alan => typeof msg.prefs[alan] === 'number');
      return { ok: true, kip: msg.prefs.indirmeTempo === 'ozel' && !tam ? 'temkinli' : msg.prefs.indirmeTempo, bekleme: [120000, 300000],
        alanlar: { indirmeAraMin: 2, indirmeAraMax: 4, indirmeMolaHer: 30, indirmeMolaMin: 10, indirmeMolaMax: 12 } };
    } } };
  const patchPrefs = async yama => { h.yamalar.push(plain(yama)); return (h.storage.uhdPrefs = { ...h.storage.uhdPrefs, ...yama }); };
  h.kok = context.UHDBulkPanel.tempoAyari({ el, chrome, depo: depo ? { patchPrefs } : null });
  h.bul = kosul => all(h.kok).filter(kosul);
  return h;
}

test('Toplu indir sekmesinde indirme temposu seçilir; sayı alanları yalnız Özel’de görünür, seçim ve değerler kaydedilir', async () => {
  for (const depo of [false, true]) {
    const h = tempoHarness({ myName: 'Sentetik Vekil' }, { depo }), ALANLAR = h.ALANLAR, plain = h.plain;
    await flush();
    const [secim] = h.bul(node => node.tag === 'select'), [kutu] = h.bul(node => node.attrs.role === 'group');
    const girisler = h.bul(node => node.tag === 'input'), [tahmin] = h.bul(node => node.attrs['data-tempo'] === 'tahmin'), [hata] = h.bul(node => node.attrs['data-tempo'] === 'hata');
    assert.equal(h.kok.tag, 'fieldset');
    assert.equal(h.kok.attrs['data-zip'], 'tempo');
    assert.equal(h.bul(node => node.tag === 'legend')[0].textContent, 'İndirme temposu');
    assert.equal(secim.attrs['aria-label'], 'İndirme temposu');
    assert.equal(secim.attrs['data-pref'], 'indirmeTempo');
    assert.deepEqual(plain(secim.kids.map(option => [option.attrs.value, option.textContent])), [['temkinli', 'Temkinli'], ['otomatik', 'Otomatik (varsayılan)'], ['hizli', 'Hızlı'], ['ozel', 'Özel']]);
    assert.equal(secim.value, 'otomatik');
    assert.equal(kutu.hidden, true);
    assert.deepEqual(plain(girisler.map(giris => giris.attrs['data-pref'])), ALANLAR);
    assert.equal(girisler.every(giris => h.bul(node => node === giris).length && giris.attrs.type === 'number' && giris.attrs['aria-label']), true);
    assert.equal(tahmin.attrs.role, 'status');
    assert.equal(tahmin.textContent, '100 evrakta yaklaşık 2–5 dakika bekleme (indirme süresi hariç).');
    assert.equal(hata.attrs.role, 'alert');
    assert.equal(hata.hidden, true);
    assert.match(h.kok.textContent, /bütün dosyalardaki toplu indirmeler için geçerlidir/);
    assert.match(h.kok.textContent, /Kısa aralık indirmeyi hızlandırır ama UYAP’ın otomatik etkinlik korumasına takılma olasılığını artırır/);
    assert.equal(h.bul(node => node.attrs['data-pref'] === 'hizliIndirme').length, 0);
    assert.deepEqual(h.sorular.at(-1), { type: 'uhd-indirme-tempo', prefs: { indirmeTempo: 'otomatik', ...Object.fromEntries(ALANLAR.map(alan => [alan, null])) } });

    await secim.choose('ozel'); await flush();
    assert.equal(kutu.hidden, false);
    assert.deepEqual(plain(girisler.map(giris => giris.value)), ['2', '4', '30', '10', '12']);
    assert.deepEqual(plain(ALANLAR.map(alan => h.storage.uhdPrefs[alan])), [2, 4, 30, 10, 12]);
    assert.equal(h.storage.uhdPrefs.indirmeTempo, 'ozel');
    assert.equal(h.storage.uhdPrefs.hizliIndirme, false);
    assert.equal(h.storage.uhdPrefs.myName, 'Sentetik Vekil', 'öteki tercihler korunur');
    if (depo) assert.equal(h.yamalar.length, 1, 'kip ve başlangıç değerleri tek yazmada kaydedilir');

    await girisler[0].choose('1'); await flush();
    assert.equal(h.storage.uhdPrefs.indirmeAraMin, 1);
    assert.equal(h.sorular.at(-1).prefs.indirmeAraMin, 1, 'tahmin kaydedilen değerle yeniden sorulur');
    for (const [i, girdi] of [[0, '-3'], [0, ''], [1, '61'], [2, '3'], [2, '2.5'], [3, '601']]) {
      const onceki = girisler[i].value;
      await girisler[i].choose(girdi); await flush();
      assert.equal(girisler[i].value, onceki, `${ALANLAR[i]}: ${girdi}`);
      assert.equal(h.storage.uhdPrefs[ALANLAR[i]], Number(onceki));
      assert.equal(hata.hidden, false);
      assert.ok(hata.textContent.startsWith(girisler[i].attrs['aria-label'] + ': '), hata.textContent);
    }
    await girisler[2].choose('0'); await flush();
    assert.equal(h.storage.uhdPrefs.indirmeMolaHer, 0, 'mola yok seçilebilir');
    assert.equal(hata.hidden, true, 'geçerli kayıt hatayı kaldırır');

    await secim.choose('hizli'); await flush();
    assert.equal(kutu.hidden, true);
    assert.equal(h.storage.uhdPrefs.indirmeTempo, 'hizli');
    assert.equal(h.storage.uhdPrefs.hizliIndirme, true);
    await secim.choose('temkinli'); await flush();
    assert.equal(h.storage.uhdPrefs.indirmeTempo, 'temkinli');
    assert.equal(h.storage.uhdPrefs.hizliIndirme, false);
    assert.equal(h.storage.uhdPrefs.indirmeAraMin, 1, 'Özel değerleri kip değişince silinmez');
  }
});

test('tempo denetimi kayıtlı seçimi varsayılanla değiştirmez: kapatılmış eski işaret ve bilinmeyen değer Temkinli’dir', async () => {
  for (const [prefs, kip] of [[{}, 'otomatik'], [{ hizliIndirme: true }, 'hizli'], [{ hizliIndirme: false }, 'temkinli'], [{ indirmeTempo: 'temkinli' }, 'temkinli'], [{ indirmeTempo: 'turbo' }, 'temkinli']]) {
    const h = tempoHarness(prefs);
    await flush();
    assert.equal(h.bul(node => node.tag === 'select')[0].value, kip, JSON.stringify(prefs));
    assert.equal(h.sorular.at(-1).prefs.indirmeTempo, kip);
  }
});

test('tempo denetimi chrome erişimi olmadan da çizilir: Otomatik gösterir, tahmin boş kalır', async () => {
  const context = vm.createContext({});
  const { Node, all } = domTaklidi();
  vm.runInContext(source, context);
  const kok = context.UHDBulkPanel.tempoAyari({ el: (tag, attrs, ...kids) => { const node = new Node(tag, attrs, {}); node.append(...kids); return node; } });
  await flush();
  assert.equal(all(kok).find(node => node.tag === 'select').value, 'otomatik');
  assert.equal(all(kok).find(node => node.attrs['data-tempo'] === 'tahmin').textContent, '');
});

test('Kaldır iki adımlıdır; devam sürerken kaldırılamaz, onaylanınca kart düşer', async () => {
  let bitir;
  const h = harness([job()], { forget: () => true, resume: () => new Promise(r => { bitir = r; }) });
  const kaldir = h.field('remove', 'file-a');
  assert.equal(kaldir.hidden, false); assert.equal(kaldir.textContent, 'Kaldır');
  await kaldir.click();
  assert.equal(kaldir.textContent, 'Kaldırmayı onayla');
  assert.equal(h.calls.some(c => c[0] === 'forget'), false, 'ilk basış silmez');
  // Onay beklerken devam başladı: onay düşer ve devam bitene dek Kaldır kilitlidir.
  const devam = h.field('control', 'file-a').click();
  assert.equal(kaldir.disabled, true); assert.equal(kaldir.textContent, 'Kaldır');
  bitir(); await devam;
  assert.equal(kaldir.disabled, false);
  await kaldir.click(); await kaldir.click();
  assert.deepEqual(h.calls.filter(c => c[0] === 'forget'), [['forget', 'file-a']]);
  h.api.destroy();
});

test('süren, başka sekmede süren ve Chrome kaydı bekleyen işte Kaldır görünmez; yarım iş "Yarım kaldı" ile devam sunar', () => {
  const h = harness([job({ status: 'running', phase: 'fetching' }), job({ fileKey: 'file-b', status: 'running', phase: 'fetching', uzak: true }),
    job({ fileKey: 'file-c', persistentPending: true, phase: 'waiting' }), job({ fileKey: 'file-d', yarim: true })], { forget: () => true });
  for (const key of ['file-a', 'file-b', 'file-c']) assert.equal(h.field('remove', key).hidden, true, key);
  assert.match(h.field('remote', 'file-b').textContent, /başka bir UYAP sekmesinde/);
  assert.equal(h.field('skip', 'file-b').hidden, true);
  assert.equal(h.field('status', 'file-d').textContent, 'Yarım kaldı');
  assert.equal(h.field('control', 'file-d').textContent, 'Kaldığı yerden devam et');
  assert.equal(h.field('remove', 'file-d').hidden, false);
  // Görünen ad erişilebilir adla aynıdır (WCAG 2.5.3).
  assert.match(h.field('control', 'file-c').attrs['aria-label'], /indirme durumunu kontrol et/);
  h.api.destroy();
});

function barHarness(fnName, states = [], options = {}) {
  let simdi = options.now ?? 1_700_000_000_000;
  const timers = new Map();
  let seq = 0;
  const setI = fn => { const id = ++seq; timers.set(id, fn); return id; };
  const clearI = id => { timers.delete(id); };
  const context = vm.createContext({ setTimeout, clearTimeout, setInterval: setI, clearInterval: clearI });
  const { Node, all } = domTaklidi();
  const document = { activeElement: null };
  document.createElement = tag => new Node(tag, null, document);
  const container = new Node('div', null, document);
  const before = options.withBefore ? new Node('div', { class: 'govde' }, document) : null;
  if (before) container.append(before);
  context.document = document;
  vm.runInContext(source, context);
  const calls = [], subscribers = new Set();
  let snapshot = states;
  const manager = {
    list: () => snapshot,
    subscribe(fn) { subscribers.add(fn); fn(snapshot); return () => subscribers.delete(fn); },
    pause(key) { calls.push(['pause', key]); return options.pause?.(key); }
  };
  const bar = context.UHDBulkPanel[fnName](container, {
    manager, before, now: () => simdi, setInterval: setI, clearInterval: clearI,
    openDownloads: () => calls.push(['openDownloads']),
    ...(options.barOpts || {})
  });
  const part = name => all(container).find(n => n.attrs['data-dlbar'] === name);
  return {
    bar, container, before, calls, part, timers,
    tick(ms = 1000) { simdi += ms; for (const fn of [...timers.values()]) fn(); },
    update(next) { snapshot = next; for (const fn of subscribers) fn(next); }
  };
}

test('yuzenBar canlı ilerleme, mola geri sayımı, duraklatma ve görünürlük kapısını yürütür', async () => {
  let acik = true;
  const h = barHarness('yuzenBar', [], { barOpts: { gorunur: () => acik } });
  assert.equal(h.part('root').hidden, true);
  assert.equal(h.timers.size, 0, 'etkin iş yokken zamanlayıcı çalışmaz');

  h.update([
    job({ status: 'running', phase: 'fetching', saved: 10, inPart: 5, total: 50, partBytes: 2 * 1024 * 1024, currentTitle: 'Bilirkişi Raporu', elapsedMs: 65000 }),
    job({ fileKey: 'file-b', rec: { dosyaNo: '2031/200', birimAdi: 'Daire' }, status: 'queued', phase: 'waiting', total: 20 })
  ]);
  assert.equal(h.part('root').hidden, false);
  assert.equal(h.part('title').textContent, '2031/100');
  assert.equal(h.part('percent').textContent, '%30');
  assert.equal(h.part('fill').attrs.style, 'width:30%');
  assert.equal(h.part('queue').textContent, '+1 sırada');
  assert.match(h.part('meta').textContent, /15 \/ 50 evrak işlendi · 10 kaydedildi · Bu parça: 2 MiB · 1 dk 5 sn/);
  assert.equal(h.part('current').textContent, 'Evrak: Bilirkişi Raporu');
  assert.equal(h.timers.size, 1);

  h.tick(3000);
  assert.match(h.part('meta').textContent, /1 dk 8 sn/, 'etkin süre saniye saniye akar');

  // Mola geri sayımı saniye saniye düşer.
  h.update([job({ status: 'running', phase: 'fetching', saved: 10, inPart: 5, total: 50, restUntil: 1_700_000_003_000 + 30000, elapsedMs: 68000 })]);
  assert.equal(h.part('root').attrs['data-mola'], 'true');
  assert.equal(h.part('phase').textContent, 'Mola · 30 sn');
  h.tick(5000);
  assert.equal(h.part('phase').textContent, 'Mola · 25 sn');

  // “İNDİRİLEMEDİ” notuyla geçilen evrak işlenmiştir ama kaydedilmemiştir; İndirmeler kartı da aynı sayıyı gösterir.
  h.update([job({ status: 'running', phase: 'fetching', saved: 100, skipped: 20, total: 400, elapsedMs: 0 })]);
  assert.match(h.part('meta').textContent, /^100 \/ 400 evrak işlendi · 80 kaydedildi/);
  assert.match(h.part('progress').attrs['aria-valuetext'], /100 \/ 400 evrak işlendi · 80 kaydedildi/);
  h.update([job({ kind: 'zip', key: 'zip:file-a', status: 'running', phase: 'fetching', saved: 3, total: 12, elapsedMs: 0 })]);
  assert.match(h.part('meta').textContent, /^3 \/ 12 evrak alındı(?! · \d+ kaydedildi)/, 'tek ZIP diske bitince yazılır');
  h.update([job({ status: 'running', phase: 'fetching', saved: 10, inPart: 5, total: 50, elapsedMs: 68000 })]);

  // Panel ya da dosya penceresi açılınca gizlenir ve zamanlayıcı durur.
  acik = false;
  h.bar.guncelle();
  assert.equal(h.part('root').hidden, true);
  assert.equal(h.timers.size, 0);
  acik = true;
  h.bar.guncelle();
  assert.equal(h.part('root').hidden, false);

  await h.part('pause').click();
  await h.part('open').click();
  assert.deepEqual(h.calls, [['pause', 'file-a'], ['openDownloads']]);
  h.bar.destroy();
  assert.equal(h.timers.size, 0);
  assert.equal(h.part('root'), undefined);
});

test('ekranBari gövdenin üstüne sabitlenir, kendi dosyasını önceler ve sekme düğmesini yönetir', async () => {
  let sekme = 'evrak';
  const h = barHarness('ekranBari', [
    job({ fileKey: 'file-b', rec: { dosyaNo: '2031/200', birimAdi: 'Daire' }, status: 'running', phase: 'fetching', saved: 4, total: 10 }),
    job({ kind: 'zip', key: 'zip:file-a', fileKey: 'file-a', status: 'running', phase: 'fetching', saved: 3, total: 12, currentTitle: 'Dilekçe' })
  ], { withBefore: true, barOpts: { fileKey: 'file-a', aktifSekme: () => sekme, openTab: () => { sekme = 'indir'; h.bar.guncelle(); } } });
  assert.equal(h.container.kids[0], h.part('root'), 'govde düğümünün hemen önüne yerleşir');
  assert.equal(h.part('title').textContent, '2031/100', 'bu dosyanın tek ZIP indirmesini önceler');
  assert.equal(h.part('percent').textContent, '%25');
  assert.equal(h.part('pause').textContent, 'Durdur');
  assert.equal(h.part('tab').hidden, false);
  await h.part('tab').click();
  assert.equal(sekme, 'indir');
  assert.equal(h.part('tab').hidden, true, 'Toplu İndir sekmesindeyken tekrar sekme düğmesi gösterilmez');

  // Bu dosyanın indirmesi bitince başka dosyada süren indirmeyi gösterir.
  h.update([job({ fileKey: 'file-b', rec: { dosyaNo: '2031/200', birimAdi: 'Daire' }, status: 'running', phase: 'packing', saved: 10, total: 10 })]);
  assert.equal(h.part('title').textContent, 'Başka dosya: 2031/200');
  assert.equal(h.part('phase').textContent, 'ZIP hazırlanıyor');
  assert.equal(h.part('tab').hidden, true);
  h.bar.destroy();
});

test('İndirmeler paneli kartında etkin süre saniye saniye güncellenir ve iş durunca zamanlayıcı kapanır', () => {
  let simdi = 1_700_000_000_000;
  const timers = new Map();
  let seq = 0;
  const setI = fn => { const id = ++seq; timers.set(id, fn); return id; };
  const clearI = id => { timers.delete(id); };
  const context = vm.createContext({ setTimeout, clearTimeout, setInterval: setI, clearInterval: clearI });
  const { Node, all } = domTaklidi();
  const document = { activeElement: null };
  document.createElement = tag => new Node(tag, null, document);
  const container = new Node('main', null, document);
  context.document = document;
  vm.runInContext(source, context);
  let onNext;
  const manager = { list: () => [], subscribe(fn) { onNext = fn; fn([job({ status: 'running', phase: 'fetching', elapsedMs: 12000 })]); return () => {}; } };
  const api = context.UHDBulkPanel.mount(container, { manager, now: () => simdi, setInterval: setI, clearInterval: clearI });
  const elapsedEl = () => all(container).find(n => n.attrs['data-download'] === 'elapsed');
  assert.equal(elapsedEl().textContent, 'Etkin süre: 12 sn');
  assert.equal(timers.size, 1);
  simdi += 4000;
  for (const fn of [...timers.values()]) fn();
  assert.equal(elapsedEl().textContent, 'Etkin süre: 16 sn');
  const status = () => all(container).find(n => n.attrs['data-download'] === 'status').textContent;
  onNext([job({ kind: 'zip', status: 'running', phase: 'fetching', restUntil: simdi + 53000 })]);
  assert.equal(status(), 'Mola veriliyor · 53 sn');
  simdi += 5000;
  for (const fn of timers.values()) fn();
  assert.equal(status(), 'Mola veriliyor · 48 sn');
  simdi += 48000;
  for (const fn of timers.values()) fn();
  assert.equal(status(), 'Evraklar alınıyor');
  onNext([job({ status: 'paused', phase: 'idle', elapsedMs: 16000 })]);
  assert.equal(timers.size, 0, 'duraklatılınca zamanlayıcı kapanır');
  api.destroy();
});

test('parça beklenen adla kaydedilmediyse (başka eklenti adı değiştirdiyse) kart dürüstçe uyarır ve diskteki gerçek adı gösterir', () => {
  const context = vm.createContext({}); vm.runInContext(source, context);
  const { adUyarisi } = context.UHDBulkPanel;
  const id = '12345678-aaaa-4bbb-8ccc-1234567890ab', beklenen = 'Sentetik Birim_2031-100_Parça_0002_12345678.zip';
  const uyari = 'Parçalar beklenen adla kaydedilmedi; başka bir indirme eklentisi adı değiştiriyor olabilir. ' +
    'Son parça diskte “88774b7f-1d2e-4c3b-9a8f-0123456789ab.zip” adıyla kayıtlı.';
  const son = filename => ({ downloadId: 3, filename, completedAt: 1900000000000 });
  assert.equal(adUyarisi({ id, lastPart: son('88774b7f-1d2e-4c3b-9a8f-0123456789ab.zip') }), uyari);
  // Beklenen ad, Chrome’un aynı ada eklediği “ (1)” ve ayrıştırılmış (NFD) Türkçe harf uyarı vermez.
  for (const ad of [beklenen, beklenen.replace(/\.zip$/, ' (1).zip'), beklenen.normalize('NFD')]) assert.equal(adUyarisi({ id, lastPart: son(ad) }), '');
  // Başka planın parça adı da beklenen değildir.
  assert.match(adUyarisi({ id, lastPart: son(beklenen.replace('12345678.zip', 'abcdef12.zip')) }), /^Parçalar beklenen adla kaydedilmedi/);
  // Son parça, plan kimliği ya da adı yoksa, tek ZIP’te ve kimliği plan kimliği biçiminde olmayan kayıtta uyarı yazılmaz.
  for (const state of [{ id, lastPart: null }, { id: '', lastPart: son('x.zip') }, { id, lastPart: son('') }, { id: 'plan-a', lastPart: son('x.zip') },
    { id, kind: 'zip', lastPart: son('x.zip') }]) assert.equal(adUyarisi(state), '');
  // Motor özeti yoksa kayıtlı planın son parçasına bakılır.
  assert.equal(adUyarisi(null, { id, parts: [{ filename: beklenen }, { filename: '88774b7f-1d2e-4c3b-9a8f-0123456789ab.zip' }] }), uyari);
  assert.equal(adUyarisi(null, { id, parts: [{ filename: beklenen }] }), '');
  assert.equal(adUyarisi(null, { id, parts: [] }), '');

  const h = harness([job({ id, status: 'complete', saved: 10840, partCount: 2, lastPart: son(beklenen) })]);
  assert.equal(h.field('filename', 'file-a').hidden, true);
  h.update([job({ id, status: 'complete', saved: 10840, partCount: 2, lastPart: son('<b>88774b7f-1d2e-4c3b-9a8f-0123456789ab.zip') })]);
  assert.equal(h.field('filename', 'file-a').hidden, false);
  assert.equal(h.field('filename', 'file-a').textContent, uyari.replace('“88774b7f', '“<b>88774b7f'));
  assert.equal(h.all().some(node => node.tag === 'b'), false);
  assert.equal(h.field('folder', 'file-a').hidden, false, 'gerçek klasörü son parçayı klasörde göster açar');
  h.api.destroy();
});

test('mola sırasında durdurulan tek ZIP için çubukta geri sayım ve devam sözü kalkar', () => {
  const h = barHarness('yuzenBar', [zipJob({ phase: 'fetching', restUntil: 1_700_000_025_000 })]);
  assert.equal(h.part('root').attrs['data-mola'], 'true');
  h.update([zipJob({ phase: 'fetching', restUntil: 1_700_000_025_000, stopping: true })]);
  assert.equal(h.part('phase').textContent, 'Durduruluyor…');
  assert.equal(h.part('root').attrs['data-mola'], 'false');
  assert.doesNotMatch(h.part('current').textContent, /sürecek/);
  h.bar.destroy();
});

// UYAP koruması: kilit ve nedeni chrome.storage.local'dan okunur; değerler sentetiktir.
function korumaDeposu(ilk = {}) {
  const veri = { ...ilk }, dinleyiciler = new Set();
  const chrome = { storage: {
    local: { get: async anahtarlar => Object.fromEntries(anahtarlar.filter(ad => ad in veri).map(ad => [ad, veri[ad]])) },
    onChanged: { addListener: fn => dinleyiciler.add(fn), removeListener: fn => dinleyiciler.delete(fn) }
  } };
  return { chrome, dinleyiciler, yaz(yeni, alan = 'local') {
    Object.assign(veri, yeni);
    for (const fn of [...dinleyiciler]) fn(Object.fromEntries(Object.entries(yeni).map(([ad, newValue]) => [ad, { newValue }])), alan);
  } };
}
const KILITLI = { uhdUyapKoruma: { durdu: true, neden: 'Genel ileti.' }, uhdUyapKorumaAyrinti: { mesaj: 'Sentetik neden.', tur: 'taninmayan', at: 5000 } };
const ACIK = { uhdUyapKoruma: { durdu: false }, uhdUyapKorumaAyrinti: null };
const YOL = /Ayarlar → UYAP bağlantısı ve koruma/;

test('koruma kilidi kapalıyken durdurduğu kart nedeni ve nereden açılacağını yazar; kilit açılınca olağan metne döner', async () => {
  const depo = korumaDeposu(KILITLI);
  const h = harness([job({ koruma: 5010 }), job({ fileKey: 'file-b', id: 'plan-b' })], { baglam: context => { context.chrome = depo.chrome; } });
  await flush();
  assert.equal(h.field('status', 'file-a').textContent, 'Koruma durdurdu');
  assert.equal(h.field('error', 'file-a').hidden, false);
  assert.match(h.field('error', 'file-a').textContent, /^UYAP koruması indirmeyi durdurdu\. Neden: Sentetik neden\./);
  assert.match(h.field('error', 'file-a').textContent, YOL);
  // Kullanıcının kendi duraklatması aynı kalır.
  assert.equal(h.field('status', 'file-b').textContent, 'Duraklatıldı');
  assert.equal(h.field('error', 'file-b').hidden, true);
  assert.equal(h.field('control', 'file-a').textContent, 'Kaldığı yerden devam et');
  depo.yaz(ACIK, 'session'); assert.equal(h.field('status', 'file-a').textContent, 'Koruma durdurdu', 'başka depo alanı sayılmaz');
  depo.yaz(ACIK);
  assert.equal(h.field('status', 'file-a').textContent, 'Duraklatıldı');
  assert.equal(h.field('error', 'file-a').hidden, true);
  assert.equal(h.calls.some(([ad]) => ad === 'resume' || ad === 'start'), false, 'kilit açılınca iş kendiliğinden başlamaz');
  h.api.destroy(); assert.equal(depo.dinleyiciler.size, 0);
});

test('koruma nedeni kaydedilmediyse genel ileti yazılır; HTTP kodu varsa nedene eklenir', async () => {
  for (const [ayrinti, beklenen] of [[null, /^UYAP koruması indirmeyi durdurdu\. Ayarlar/], [{ mesaj: '' }, /^UYAP koruması indirmeyi durdurdu\. Ayarlar/],
    [{ mesaj: 'Sentetik sınır.', durum: 429, at: 5000 }, /Neden: Sentetik sınır\. \(HTTP 429\) Ayarlar/]]) {
    const depo = korumaDeposu({ ...KILITLI, uhdUyapKorumaAyrinti: ayrinti });
    const h = harness([job({ koruma: 5010 })], { baglam: context => { context.chrome = depo.chrome; } });
    await flush();
    assert.match(h.field('error').textContent, beklenen);
    assert.match(h.field('error').textContent, YOL);
    assert.doesNotMatch(h.field('error').textContent, /undefined|null/);
    h.api.destroy();
  }
});

test('koruma metni süren, biten ve tek ZIP işinde ve sonradan başka nedenle kapanan kilitte yazılmaz; hata kartında asıl nedeni gösterir', async () => {
  const depo = korumaDeposu(KILITLI);
  const h = harness([job({ koruma: 5010, status: 'running', phase: 'fetching' }), job({ fileKey: 'file-b', koruma: 5010, status: 'complete' }),
    job({ fileKey: 'file-c', kind: 'zip', koruma: 5010 }), job({ fileKey: 'file-d', koruma: 5010, status: 'error', error: 'Eski ileti.' }),
    job({ fileKey: 'file-e', koruma: 5010, yarim: true })], { baglam: context => { context.chrome = depo.chrome; } });
  await flush();
  for (const key of ['file-a', 'file-b', 'file-c']) assert.notEqual(h.field('status', key).textContent, 'Koruma durdurdu', key);
  for (const key of ['file-d', 'file-e']) {
    assert.equal(h.field('status', key).textContent, 'Koruma durdurdu', key);
    assert.match(h.field('error', key).textContent, /Sentetik neden/, key);
  }
  depo.yaz(ACIK);
  assert.equal(h.field('error', 'file-d').textContent, 'Eski ileti.');
  depo.yaz({ ...KILITLI, uhdUyapKorumaAyrinti: { mesaj: 'Başka neden.', at: 5010 + 3600000 } });
  assert.doesNotMatch(h.container.textContent, /Başka neden|Koruma durdurdu/, 'eski işe sonraki kilidin nedeni yazılmaz');
  h.api.destroy();
});

test('koruma sürerken basılan devamın iletisi nedeni gizlemez; koruma duyurusu ekran okuyucuya gider', async () => {
  const depo = korumaDeposu(ACIK);
  const h = harness([job({ status: 'running', phase: 'fetching' })], { baglam: context => { context.chrome = depo.chrome; }, resume() { throw new Error('Yeniden bağlanılması bekleniyor.'); } });
  await flush();
  depo.yaz(KILITLI); h.update([job({ koruma: 5010 })]);
  assert.match(h.field('live').textContent, /Koruma durdurdu\..*Neden: Sentetik neden\./);
  await h.field('control').click(); await flush();
  assert.match(h.field('error').textContent, /Yeniden bağlanılması bekleniyor\./);
  assert.match(h.field('error').textContent, /Neden: Sentetik neden\./);
  h.api.destroy();
});

test('chrome deposu yoksa ya da okunamazsa panel olağan metinle çalışır', async () => {
  for (const chrome of [undefined, {}, { storage: { local: { get: async () => { throw new Error('kapalı'); } } } }]) {
    const h = harness([job({ koruma: 5010 })], { baglam: context => { context.chrome = chrome; } });
    await flush();
    assert.equal(h.field('status').textContent, 'Duraklatıldı');
    h.api.destroy();
  }
});
