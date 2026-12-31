import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const worldSource = fs.readFileSync(path.join(root,'world-expeditions.js'),'utf8');
const loginStreakSource = fs.readFileSync(path.join(root,'daily-login-streak.js'),'utf8');
assert.match(loginStreakSource, /toISOString\(\)\.slice\(0, 10\)/, 'reset diário deve usar chave UTC estável contra DST/fuso');
assert.match(loginStreakSource, /Math\.min\(7, state\.streak \+ 1\)/, 'streak deve progredir até sete dias');
assert.match(loginStreakSource, /claimedDay === today/, 'resgate deve ser único por dia UTC');
assert.match(loginStreakSource, /TDS_SPEEDUPS\.addItem/, 'recompensas devem conceder aceleradores pela mochila existente');
assert.match(loginStreakSource, /TDS_GAME\.addGold/, 'recompensas devem integrar o ouro do save principal');
assert.match(worldSource, /const critical = \/CRÍTICO\//, 'dano crítico deve receber estado visual próprio');
assert.match(worldSource, /critical \? -66 : -46/, 'dano crítico deve subir mais rapidamente');
assert.match(worldSource, /critical \? 22 \* f\.scale/, 'números críticos devem usar fonte maior');
assert.match(worldSource, /Pulso de conquista dedicado a Bandidos e à Caravana Dourada/, 'vitórias devem destacar Bandidos e Caravana');
assert.match(worldSource, /Indicador próprio de marcha\/combate/, 'marcha deve ter indicador visual dedicado');
const EQUIPPABLE_CASTLE_SKINS = {
  'fortaleza-real': { key:'castle_skin_fortaleza_real', src:'./assets/castle-classic.png' },
  'bastilha-glacial': { key:'castle_skin_bastilha_glacial', src:'./assets/castle-glacial.png?v=47' },
  'santuario-elfico': { key:'castle_skin_santuario_elfico', src:'./assets/castle-elf.png' },
  'cidadela-solar': { key:'castle_skin_cidadela_solar', src:'./assets/castle-desert.png' },
  'bastiao-obsidiana': { key:'castle_skin_bastiao_obsidiana', src:'./assets/castle-obsidian.png' },
  'palacio-celestial': { key:'castle_skin_palacio_celestial', src:'./assets/castle-celestial.png' }
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const target = pathname === '/' ? path.join(root, 'index.html') : path.resolve(root, '.' + pathname);
  if (!target.startsWith(root + path.sep) && target !== path.join(root, 'index.html')) { res.writeHead(403).end(); return; }
  fs.stat(target, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404).end('Not found: ' + pathname); return; }
    const ext = path.extname(target);
    const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control':'no-store' });
    fs.createReadStream(target).pipe(res);
  });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ headless:true, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader'] });
  const context = await browser.newContext({ viewport:{width:390,height:844}, reducedMotion:'no-preference' });
  await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, route => route.fulfill({status:200, contentType:'text/css', body:''}));
  await context.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', route => route.fulfill({status:200, contentType:'text/javascript', body:''}));
  await context.route('https://trono-de-sangue.onrender.com/**', route => route.fulfill({status:200, contentType:'application/json', body:'{"ok":true}'}));
  await context.route(/https:\/\/[^/]*supabase\.co\/.*/, route => route.fulfill({status:200, contentType:'application/json', body:'[]', headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}}));
  await context.addInitScript(() => {
    localStorage.setItem('trono_de_sangue_v2', JSON.stringify({
      resources:{food:1000,wood:1000,stone:1000,iron:1000,gold:1000},
      levels:{fortaleza:20,fazenda:1,serraria:1,pedreira:1,mina:1,moeda:1,quartel:1,academia:1,forja:1,muralha:1},
      unlockedCastles:['fortaleza-real','bastilha-glacial'], equippedCastle:'bastilha-glacial',
      troops:{infantry:10,archers:5,cavalry:0}, unlockedHeroes:['aldric'], activeHero:'aldric'
    }));
  });
  const page = await context.newPage();
  const failed = [], imageResponses = [], consoleErrors = [], pageErrors = [];
  page.on('requestfailed', req => { if (new URL(req.url()).origin===origin) failed.push({url:req.url(),failure:req.failure()?.errorText||'requestfailed'}); });
  page.on('response', res => {
    if (new URL(res.url()).origin!==origin) return;
    if (res.status()>=400) failed.push({url:res.url(),status:res.status()});
    if (/\/assets\/castle-(classic|glacial|elf|desert|obsidian|celestial)\.png$/.test(new URL(res.url()).pathname)) {
      imageResponses.push({url:res.url(),status:res.status()});
    }
  });
  page.on('console', msg => { if (msg.type()==='error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => pageErrors.push(err.stack||err.message));
  await page.goto(origin+'/', {waitUntil:'domcontentloaded', timeout:20000});
  await page.waitForFunction(() => window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.getCastleSkinRenderInfo && window.TDS_LOGIN_STREAK && document.readyState==='complete', null, {timeout:20000});
  const streakBadge = page.locator('#ts-login-streak');
  await streakBadge.waitFor({state:'visible', timeout:10000});
  const streakBefore = await page.evaluate(() => ({ gold: window.TDS_GAME.getGold(), state: window.TDS_LOGIN_STREAK.getState(), rect: (() => { const r=document.getElementById('ts-login-streak').getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; })() }));
  assert(streakBefore.rect.left >= 0 && streakBefore.rect.right <= 390, 'badge de streak deve caber no viewport 390px');
  assert(streakBefore.rect.top >= 0 && streakBefore.rect.bottom < 844, 'badge de streak deve permanecer dentro da tela');
  await streakBadge.click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('trono_login_streak_v1')||'{}').claimedDay === new Date().toISOString().slice(0,10));
  assert.equal(await page.evaluate(() => window.TDS_GAME.getGold()), streakBefore.gold + 100, 'primeiro dia deve conceder 100 de ouro');
  assert.match(await streakBadge.textContent(), /Resgatado/, 'badge deve indicar resgate concluído');
  assert.equal(await streakBadge.isDisabled(), true, 'resgate não pode repetir no mesmo dia');
  await page.locator('.nav-btn[data-tab="world"]').click();
  await page.waitForFunction(() => document.getElementById('tab-world')?.classList.contains('active'), null, {timeout:10000});
  const worldOverflowAudit = await page.evaluate(() => {
    const frame = document.getElementById('world-frame');
    return { viewport: innerWidth, document: document.documentElement.scrollWidth, frame: frame?.getBoundingClientRect().width || 0, frameScroll: frame?.scrollWidth || 0 };
  });
  assert.equal(worldOverflowAudit.viewport, 390, 'Playwright deve validar viewport 390x844');
  assert.equal(worldOverflowAudit.document, 390, 'aba Mundo não pode causar overflow horizontal em 390x844');
  assert(worldOverflowAudit.frameScroll <= worldOverflowAudit.frame + 1, 'conteúdo do mapa Mundo não pode transbordar horizontalmente');
  // Aciona o mesmo ciclo de abertura usado pela UI, após confirmar a aba visível.
  await page.evaluate(() => window.TDS_WORLD_EXP.open());
  try {
    await page.waitForFunction(() => {
      const d = window.TDS_WORLD_EXP.getCastleSkinRenderInfo();
      return d.spriteReady || d.spriteFailed;
    }, null, {timeout:15000});
    await page.waitForFunction(() => {
      const info = window.TDS_WORLD_EXP.getWorldSpritesInfo();
      return [
        'castle_skin_fortaleza_real',
        'castle_skin_bastilha_glacial',
        'castle_skin_santuario_elfico',
        'castle_skin_cidadela_solar',
        'castle_skin_bastiao_obsidiana',
        'castle_skin_palacio_celestial'
      ].every(key => info.ready.includes(key) || info.failed.includes(key));
    }, null, {timeout:15000});
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      skin: window.TDS_WORLD_EXP?.getCastleSkinRenderInfo?.(),
      sprites: window.TDS_WORLD_EXP?.getWorldSpritesInfo?.(),
      tabClass: document.getElementById('tab-world')?.className,
      navActive: document.querySelector('.nav-btn[data-tab="world"]')?.className,
      save: (()=>{try{return JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}')}catch(e){return String(e)}})()
    }));
    throw new Error('Skin sprite wait failed: '+error.message+'\\nDIAGNOSTICS='+JSON.stringify({diagnostics,imageResponses,failed,consoleErrors,pageErrors}));
  }
  const report = await page.evaluate(() => ({
    render: window.TDS_WORLD_EXP.getCastleSkinRenderInfo(),
    sprites: window.TDS_WORLD_EXP.getWorldSpritesInfo(),
    build: document.getElementById('ts-build-marker')?.textContent.trim()
  }));
  assert.equal(report.render.equippedSkinId, 'bastilha-glacial', 'save deve manter slug canônico bastilha-glacial');
  assert.equal(report.render.spriteKey, 'castle_skin_bastilha_glacial', 'slug com hífen deve mapear à chave underscore registrada em sprites.files');
  assert.equal(report.render.spriteExists, true, 'a chave da skin equipada deve existir em sprites.files');
  assert.equal(report.render.spriteSrc, './assets/castle-glacial.png?v=47', 'skin deve usar o mesmo PNG da vitrine com cache-busting atual');
  assert.equal(report.render.spriteReady, true, 'PNG da Bastilha Glacial deve carregar sem 404');
  assert(report.render.naturalWidth > 0, 'PNG da Bastilha Glacial deve ter naturalWidth positivo');
  assert.equal(report.render.usesDefaultFallback, false, 'skin equipada não pode cair em castle_player');
  assert.equal(report.render.lastDraw?.spriteKey, 'castle_skin_bastilha_glacial', 'drawCastle deve desenhar efetivamente o PNG da Bastilha Glacial, nunca castle_player');
  assert.equal(new URL(report.render.lastDraw?.spriteSrc, origin).pathname, '/assets/castle-glacial.png', 'drawCastle deve desenhar o PNG glacial canônico (URL resolvida pelo browser)');
  assert.equal(new URL(report.render.lastDraw?.spriteSrc, origin).search, '?v=47', 'Mundo deve solicitar a versão atual do PNG glacial, sem cache antigo');
  assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'), /trono-de-sangue-v47/,'service worker deve invalidar o cache anterior');

  for (const [skinId, expected] of Object.entries(EQUIPPABLE_CASTLE_SKINS)) {
    const actualSrc = report.sprites.files[expected.key];
    assert.equal(actualSrc, expected.src, skinId + ': entrada/chave e caminho devem existir em sprites.files');
    assert(fs.existsSync(path.resolve(root, actualSrc.split('?')[0])), skinId + ': PNG referenciado deve existir no repositório');
    assert(report.sprites.ready.includes(expected.key), skinId + ': sprite deve carregar e ficar pronto');
  }
  const expectedSkinPngs = Object.values(EQUIPPABLE_CASTLE_SKINS).map(s => path.basename(s.src.split('?')[0])).sort();
  const loadedSkinPngs = [...new Set(imageResponses.filter(r => r.status===200).map(r => path.basename(new URL(r.url).pathname)))].sort();
  assert.deepEqual(loadedSkinPngs, expectedSkinPngs, 'os seis PNGs das skins equipáveis devem responder HTTP 200');
  assert.equal(report.build, 'build 41', 'marcador de build deve estar visível');
  const markerRects = await page.evaluate(() => { const a=document.querySelector('#ts-build-marker').getBoundingClientRect(); const b=document.querySelector('#btn-sound').getBoundingClientRect(); return {a:{left:a.left,right:a.right,top:a.top,bottom:a.bottom},b:{left:b.left,right:b.right,top:b.top,bottom:b.bottom}}; });
  assert(markerRects.a.right < markerRects.b.left || markerRects.a.left > markerRects.b.right || markerRects.a.bottom < markerRects.b.top || markerRects.a.top > markerRects.b.bottom, 'build 41 não pode cobrir o ícone de som');
  const alphaAudit = await page.evaluate(async (skins) => { const out={}; for(const [id,src] of Object.entries(skins)){const img=new Image();img.src=src+'?dimension-audit=40';await img.decode();out[id]={width:img.naturalWidth,height:img.naturalHeight};}return out;}, Object.fromEntries(Object.entries(EQUIPPABLE_CASTLE_SKINS).map(([id,s])=>[id,s.src])));
  for(const [id,a] of Object.entries(alphaAudit)){assert(a.width>0&&a.height>0,id+': PNG deve ter dimensões válidas');}
  console.log('CASTLE_SKIN_IMAGE_DIMENSIONS '+JSON.stringify(alphaAudit));
  await page.locator('.nav-btn[data-tab="castles"]').click();
  await page.locator('#tab-castles .skin-showcase').waitFor({state:'visible'});
  assert.equal(await page.locator('#tab-castles .skin-tile').count(),6,'vitrine deve mostrar as seis skins');
  const widthCheck=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
  assert(widthCheck.scroll<=widthCheck.client,'SKINS não pode ter overflow horizontal');
  await page.locator('[data-skin-select="palacio-celestial"]').click();
  assert.equal(await page.locator('#skin-stage-name').textContent(),'Palácio Celestial');
  assert.equal(await page.locator('#skin-stage-img').evaluate(el=>getComputedStyle(el).objectFit),'contain','palco deve preservar a silhueta completa');
  assert.equal(await page.locator('#skin-stage-fx, .skin-stage-fx').count(),1,'palco deve conter overlay de FX');
  await page.locator('.nav-btn[data-tab="citadel"]').click();
  assert.equal(await page.locator('#citadel-castle-skin-layer').count(),0,'Cidadela deve manter o cenário-base limpo, sem adesivo flutuante de skin');
  assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('assets/cidadela-bg.webp'),'o cenário-base da Cidadela deve permanecer ativo');
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.locator('.nav-btn[data-tab="citadel"]').click();
  await page.waitForFunction(() => typeof window.TDS_CITADEL_PATROL_DEBUG === 'function');
  const guardsBefore = await page.evaluate(() => window.TDS_CITADEL_PATROL_DEBUG().guards.map(g => g.x));
  await page.waitForTimeout(1400);
  const guardsAfter = await page.evaluate(() => window.TDS_CITADEL_PATROL_DEBUG().guards.map(g => g.x));
  assert.equal(guardsBefore.length, 2, 'devem existir exatamente dois guardas 2D no canvas da Cidadela');
  assert.equal(guardsAfter.length, 2);
  assert(guardsAfter.every((x, i) => Math.abs(x - guardsBefore[i]) > 0.1), 'os dois guardas devem continuar a patrulhar mesmo com reduced-motion ativo');
  assert.deepEqual(failed, [], 'não deve haver falha HTTP/rede para assets locais');
  assert.equal(new Set(imageResponses.map(r => new URL(r.url).pathname)).size, 6, 'os seis PNGs distintos das skins equipáveis devem ser requisitados');
  assert(imageResponses.every(x=>x.status===200), 'todos os PNGs das skins equipáveis devem responder HTTP 200');
  assert.deepEqual(consoleErrors, [], 'não deve haver erros de consola');
  assert.deepEqual(pageErrors, [], 'não deve haver exceções de runtime');
  console.log('WORLD_CASTLE_SKIN_PLAYWRIGHT_OK '+JSON.stringify(report));
} finally {
  if (browser) await browser.close();
  server.close();
}
