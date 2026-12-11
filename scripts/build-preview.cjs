// Usage: set MOCK_VIEW_PASSWORD, then node scripts/build-preview.cjs
// GitHub Pages receives only docs/. Source index.html remains local-development friendly.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const delivery = process.env.DELIVERY_BUILD === '1';
const buildId=require('node:child_process').execFileSync('git',['-c','safe.directory='+root.replace(/\\/g,'/'),'rev-parse','--short','HEAD'],{cwd:root,encoding:'utf8'}).trim()+(process.env.PREVIEW_COMMITTED==='1'?'':'-local');
// Optional release snapshot: do not publish unrelated work-in-progress assets.
function readSource(file){return process.env.PREVIEW_COMMITTED==='1'&&path.relative(root,file).replace(/\\/g,'/')!=='TYPE_MATCHUP_v0.1.html'
 ?require('node:child_process').execFileSync('git',['-c','safe.directory='+root.replace(/\\/g,'/'),'show','HEAD:'+path.relative(root,file).replace(/\\/g,'/')],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024})
 :fs.readFileSync(file,'utf8');}
const password = process.env.MOCK_VIEW_PASSWORD;
if (!password) throw new Error('MOCK_VIEW_PASSWORD is required. No unprotected build is produced.');
const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
const iterations = 210000;
const key = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
// Inline local game modules before encryption; deployed preview remains self-contained.
function inlinePage(relativePage){
const base=path.dirname(path.join(root,relativePage));
let source = readSource(path.join(root, relativePage)).replace('<head>','<head>\n<meta name="tsuguneko-build" content="'+buildId+'">').replace(/<script src="([^"]+)"><\/script>/g, (_, relative) => {
  const file = path.resolve(base, relative);
  if (!file.startsWith(root + path.sep)) throw new Error('External script not allowed: ' + relative);
  if(delivery && relativePage==='index.html'){
   if(relative==='game-v030.js')return '<script>const checkMode=false,checkScenario=null;</script>';
   if(['game-debug-start.js','game-diagnostics.js','game-palette-review.js','alpha-report-config.js','game-alpha-report.js','assets/vendor/html2canvas.min.js'].includes(relative))return '';
   if(relative==='game-v017.js'){
    const code=readSource(file).replace('DEBUG_CLOCK_ENABLED=true','DEBUG_CLOCK_ENABLED=false')
     .replace(/^.*insertAdjacentHTML.*class="new-release-game".*$/m,'');
    return '<script>\n'+code.replace(/<\/script/gi,'<\\/script')+'\n</script>';
   }
  }
  return '<script>\n' + readSource(file).replace(/<\/script/gi, '<\\/script') + '\n</script>';
});
// Embed the town artwork as well; encrypted releases must not depend on loose assets.
source=source.replaceAll('src="assets/tsuguneko-logo.png"','src="data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/tsuguneko-logo.png')).toString('base64')+'"');
source=source.replaceAll('src="assets/town-map.svg"', 'src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(readSource(path.join(root,'assets/town-map.svg')))+'"');
source=source.replaceAll('href="assets/town-map.svg"', 'href="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(readSource(path.join(root,'assets/town-map.svg')))+'"');
source=source.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,relative)=>{
 const file=path.resolve(base,relative);if(!file.startsWith(root+path.sep))throw new Error('Invalid stylesheet');
 const css=readSource(file).replace(/url\(['"]?(\.\.?\/[^'"\)]+\.(?:otf|woff2?))['"]?\)/g,(_,asset)=>{
  const font=path.resolve(path.dirname(file),asset);if(!font.startsWith(root+path.sep))throw new Error('Invalid font path');
  const ext=path.extname(font).slice(1);return 'url("data:font/'+ext+';base64,'+fs.readFileSync(font).toString('base64')+'")';
 });
 return '<style>'+css+'</style>';
});
// Fonts are embedded above; a local-path preload would request a missing deployed file.
source=source.replace(/<link\b[^>]*\bas="font"[^>]*>/g,'');
if(relativePage!=='ui-color-review.html'&&relativePage!=='index.html'&&relativePage!=='check.html'&&relativePage!=='check-view.html'&&relativePage!=='heart-study.html'&&relativePage!=='heart-fall.html'){
 const back=relativePage.startsWith('art/')?'../../check.html':'check.html';
 source=source.replace('</body>',`<a href="${back}" target="_top" style="position:fixed;right:8px;bottom:8px;z-index:99999;background:#514940;color:#fff;padding:8px 12px;border-radius:24px;text-decoration:none;font:12px system-ui">チェック一覧へ</a></body>`);
}
return source;
}
let source=inlinePage('index.html');
if(delivery){
 source=source.replace(/const SAVE_KEY = [^\r\n]+/, "const SAVE_KEY = 'hogoneko_mock_save';");
 source=source.replace(/const intakeButton = [^\r\n]+/, 'const intakeButton = "";');
}
const encrypted = Buffer.concat([cipher.update(source), cipher.final(), cipher.getAuthTag()]);
const payload = {salt:salt.toString('base64'),iv:iv.toString('base64'),data:encrypted.toString('base64'),iterations};
const template = fs.readFileSync(path.join(__dirname, 'preview-gate.html'), 'utf8');
fs.mkdirSync(path.join(root, 'docs'), {recursive:true});
const entry=delivery?template.replaceAll('つぐねこ｜アルファテスト用','つぐねこ')
 .replace('アルファテスト用<br>','').replace('<small>開発中のアルファテスト版です</small>',''):template;
fs.writeFileSync(path.join(root, 'docs/index.html'), entry.replace('__PREVIEW_PAYLOAD__', JSON.stringify(payload)));
fs.writeFileSync(path.join(root, 'docs/.nojekyll'), '');
// Ship only the six approved BGM files; trial/free-plan audio stays local.
const bgmOutput=path.join(root,'docs/assets/audio/bgm');fs.mkdirSync(bgmOutput,{recursive:true});
const seOutput=path.join(root,'docs/assets/audio/se');fs.mkdirSync(seOutput,{recursive:true});
for(const name of ['rustle','crowd']){const relative='assets/audio/se/'+name+'.mp3';const bytes=process.env.PREVIEW_COMMITTED==='1'?require('node:child_process').execFileSync('git',['-c','safe.directory='+root.replace(/\\/g,'/'),'show','HEAD:'+relative],{cwd:root,maxBuffer:32*1024*1024}):fs.readFileSync(path.join(root,relative));fs.writeFileSync(path.join(seOutput,name+'.mp3'),bytes);}
for(const name of ['opening','room','town','shop','clinic','center']){
 const relative='assets/audio/bgm/'+name+'.mp3';
 const bytes=process.env.PREVIEW_COMMITTED==='1'?require('node:child_process').execFileSync('git',['-c','safe.directory='+root.replace(/\\/g,'/'),'show','HEAD:'+relative],{cwd:root,maxBuffer:32*1024*1024}):fs.readFileSync(path.join(root,relative));
 fs.writeFileSync(path.join(bgmOutput,name+'.mp3'),bytes);
}
fs.writeFileSync(path.join(root, 'docs/robots.txt'), 'User-agent: *\nDisallow: /\n');
for(const page of delivery?[]:['ui-color-review.html','heart-fall.html','heart-study.html','check.html','check-view.html','TYPE_MATCHUP_v0.1.html',...['cat-lab','toy-study','interior-toy-study','scene-study','room-study'].map(name=>'art/cat-directions/'+name+'.html')]){
 const pageIv=crypto.randomBytes(12),pageCipher=crypto.createCipheriv('aes-256-gcm',key,pageIv);
 const data=Buffer.concat([pageCipher.update(inlinePage(page)),pageCipher.final(),pageCipher.getAuthTag()]);
 const output=path.join(root,'docs',page);fs.mkdirSync(path.dirname(output),{recursive:true});
 fs.writeFileSync(output,template.replace('__PREVIEW_PAYLOAD__',JSON.stringify({salt:salt.toString('base64'),iv:pageIv.toString('base64'),data:data.toString('base64'),iterations})));
}
console.log('Password-protected preview built in docs/.');
