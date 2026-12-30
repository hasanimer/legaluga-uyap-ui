const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const fixture=(name='safe.js',code='const demo=1;')=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'legaluga-public-'));
  fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});
  fs.mkdirSync(path.join(dir,'publication'),{recursive:true});
  fs.writeFileSync(path.join(dir,name),code);
  fs.writeFileSync(path.join(dir,'publication/PUBLIC-FILES.json'),JSON.stringify({schema:1,files:[{path:name,sha256:createHash('sha256').update(code).digest('hex')},{path:'publication/PUBLIC-FILES.json',sha256:null}]}));
  return dir;
};
test('açık kaynak envanteri bilinmeyen dosya ve değiştirilmiş kaynağı reddeder',async()=>{
  const {validate}=await import('../scripts/validate-public.mjs');const dir=fixture();
  try{
    assert.equal(validate(dir).ok,true);fs.writeFileSync(path.join(dir,'extra.js'),'extra');
    assert.throws(()=>validate(dir),/Envanter dışı/);fs.unlinkSync(path.join(dir,'extra.js'));
    fs.writeFileSync(path.join(dir,'safe.js'),'tampered');
    const beklenen=createHash('sha256').update('const demo=1;').digest('hex'),bulunan=createHash('sha256').update('tampered').digest('hex');
    assert.throws(()=>validate(dir),e=>/hash uyuşmazlığı: safe\.js/.test(e.message)&&e.message.includes('beklenen '+beklenen)&&e.message.includes('bulunan '+bulunan)&&e.message.includes('node scripts/update-hashes.mjs'));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('özel motor dosyası ve gerçek ağ kayıtlarının yolları açık kapsama alınamaz',async()=>{
  const {validate}=await import('../scripts/validate-public.mjs');
  for(const name of ['content.js','uyap-document-main.js','src/extension/uyap-document-native.js','evrak-indirme-motoru.js','danistay-content.js','session.har','ornek.HAR.json','kayit.log','evrak.udf','secret.key','src/extension/content.js','src/extension/danistay-content.js','src/fragments/background.js','docs/nested/banka-api.js','havuz-denetim.js','src/extension/ptt-main.js','ptt-offscreen.js','src/extension/ptt-report.js','uyap-kapi.js']){
    const dir=fixture(name);try{assert.throws(()=>validate(dir),/Özel veri|Tam motor/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
  }
});
test('adı genel görünen dosyanın içindeki servis adaptörü de reddedilir',async()=>{
  const {validate}=await import('../scripts/validate-public.mjs');const dir=fixture('helper.js',"fetch('/synthetic."+'ajx'+"')");
  try{assert.throws(()=>validate(dir),/endpoint adaptörü/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('sürüm manifest, package.json, README ve gizlilik politikasında aynı',()=>{
  const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
  const version=JSON.parse(read('src/extension/manifest.json')).version;
  assert.match(version,/^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package.json')).version,version,'package.json');
  assert.equal(read('README.md').match(/^> Bu rehber, \*\*([\d.]+)\*\* paketinin/m)?.[1],version,'README.md');
  assert.equal(read('docs/PRIVACY.md').match(/^Son güncelleme: .* · \*\*([\d.]+)\*\* sürümü için/m)?.[1],version,'docs/PRIVACY.md');
});
// Sürüm notları CHANGELOG.md'de "## x.y.z" başlıklarıyla, en yeni üstte durur; README yalnız güncel sürüm satırını ve bağlantıyı taşır.
test('CHANGELOG en üst başlığı manifest sürümüne eşit, sürümler yeniden eskiye ve her birinin notu yazılmış; README not taşımaz',()=>{
  const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
  const {changelogDenetle}=require('./changelog-denetimi');
  changelogDenetle({changelog:read('CHANGELOG.md'),readme:read('README.md'),surum:JSON.parse(read('src/extension/manifest.json')).version});
});
test('adı değişmiş ağ kaydı da açık envantere giremez',async()=>{
  const {validate}=await import('../scripts/validate-public.mjs');
  const dir=fixture('ornek.txt',JSON.stringify({log:{entries:[{request:{},response:{}}]}}));
  try{assert.throws(()=>validate(dir),/Ağ kaydı/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
