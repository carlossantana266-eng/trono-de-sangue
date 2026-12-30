import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const log = [];
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const target = pathname === '/' ? path.join(root, 'index.html') : path.resolve(root, '.' + pathname);
  if (!target.startsWith(root + path.sep) && target !== path.join(root, 'index.html')) {
    res.writeHead(403).end('Forbidden'); return;
  }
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
  const context = await browser.newContext({ viewport:{width:390,height:844}, screen:{width:390,height:844}, deviceScaleFactor:1, isMobile:true, hasTouch:true, reducedMotion:'no-preference' });
  // Mock external font/API hosts so console diagnostics focus on app startup and local asset integrity.
  await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, route => route.fulfill({status:200, contentType:'text/css', body:''}));
  await context.route(/https:\/\/[^/]*supabase\.co\/.*/, route => route.fulfill({status:200, contentType:'application/json', body:'[]', headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}}));
  await context.route(/https:\/\/trono-de-sangue\.onrender\.com\/.*/, route => route.fulfill({status:200, contentType:'application/json', body:'{"ok":true}', headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}}));
  const page = await context.newPage();
  await page.addInitScript(() => { window.__TDS_CLICKED_BUILDINGS__ = []; window.__TDS_CLICKED_BARRACKS__ = []; document.addEventListener('click', e => { const pin=e.target.closest && e.target.closest('.map-pin[data-building]'); if(pin) window.__TDS_CLICKED_BUILDINGS__.push(pin.dataset.building); const barracks=e.target.closest && e.target.closest('[data-cs-open="b:infantry"]'); if(barracks) window.__TDS_CLICKED_BARRACKS__.push('infantry'); }, true); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Debugger.enable');
  // Simula WebViews Android mais antigos, nos quais structuredClone pode não existir.
  await context.addInitScript(() => { try { delete window.structuredClone; } catch (_) {} });
  log.push('COMPATIBILITY: structuredClone disabled to simulate older mobile WebView');
  page.on('console', msg => { if(msg.type()==='error') log.push('CONSOLE_ERROR: '+msg.text()); });
  page.on('request', req => { if(new URL(req.url()).origin===origin && /\.js(?:\?|$)/.test(req.url())) log.push('SCRIPT_REQUEST: '+req.url()); });
  page.on('response', res => { if(new URL(res.url()).origin===origin && /\.js(?:\?|$)/.test(res.url())) log.push('SCRIPT_RESPONSE_'+res.status()+': '+res.url()); });
  page.on('pageerror', err => log.push('PAGE_ERROR: '+err.name+' '+err.message+' :: '+err.stack));
  page.on('requestfailed', req => { if(new URL(req.url()).origin===origin) { const error=req.failure()?.errorText||'unknown'; log.push((error==='net::ERR_ABORTED'?'REQUEST_ABORTED: ':'REQUEST_FAILED: ')+req.url()+' :: '+error); } });
  page.on('response', res => { if(new URL(res.url()).origin===origin && res.status()>=400) log.push('HTTP_'+res.status()+': '+res.url()); });

  await page.goto(origin+'/', {waitUntil:'commit', timeout:10000});
  try { await page.waitForLoadState('domcontentloaded', {timeout:12000}); }
  catch (err) {
    log.push('DOM_CONTENTLOADED_TIMEOUT: '+err.message);
    log.push('DIAGNOSTIC_LAST_SCRIPT_REQUESTS: '+log.filter(s=>s.startsWith('SCRIPT_REQUEST:')||s.startsWith('SCRIPT_RESPONSE_')).slice(-30).join(' || '));
    try {
      const paused = new Promise(resolve => cdp.once('Debugger.paused', resolve));
      await cdp.send('Debugger.pause');
      const event = await paused;
      log.push('DEBUGGER_PAUSED_CALLFRAMES: '+event.callFrames.slice(0,18).map(f=>((f.functionName||'<anonymous>')+'@'+f.url+':'+f.location.lineNumber+':'+f.location.columnNumber+' scriptId='+f.location.scriptId)).join(' <- '));
      const top = event.callFrames[0];
      if (top) { const source = await cdp.send('Debugger.getScriptSource', {scriptId:top.location.scriptId}); const lines=source.scriptSource.split('\\n'); const line=top.location.lineNumber; log.push('DEBUGGER_TOP_SOURCE: '+lines.slice(Math.max(0,line-4),Math.min(lines.length,line+5)).join('\\n')); }
    } catch (debugErr) { log.push('DEBUGGER_PAUSE_FAILED: '+debugErr.message); }
    throw err;
  }
  await page.evaluate(() => {
    const seeded = {
      resources:{food:1234,wood:987,stone:654,iron:321,gold:222},
      levels:{fortaleza:4,fazenda:3,serraria:2,pedreira:3,mina:2,moeda:4,quartel:3,academia:2,forja:2,muralha:3},
      techs:{engineering:1,economy:2,tactics:1},
      troops:{infantry:77,archers:33,cavalry:12},
      unlockedHeroes:['aldric'],activeHero:'aldric',inventory:{speedup15:7,finishNow:2},
      attackBuffUntil:0,unlockedCastles:['fortaleza-real'],equippedCastle:'fortaleza-real',
      clanId:null,claimedMissions:[],stats:{collects:0,battlesWon:0,bossKills:0,territoriesCaptured:0},
      territories:{bridge:{owner:'neutral',control:0,garrison:0,cooldownUntil:0},bandits:{owner:'enemy',control:0,garrison:0,cooldownUntil:0},outpost:{owner:'enemy',control:0,garrison:0,cooldownUntil:0},bloodfort:{owner:'enemy',control:0,garrison:0,cooldownUntil:0}},
      boss:{level:1,hp:1500,maxHp:1500,cooldownUntil:0},buildQueue:null,soundOn:true,scoutCooldown:0
    };
    localStorage.setItem('trono_de_sangue_v2',JSON.stringify(seeded));
  });
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(2600);
  fs.mkdirSync(path.join(root,'artifacts'),{recursive:true});
  await page.screenshot({path:path.join(root,'artifacts','citadel-mobile-390x844.png'),fullPage:false});

  const values = await page.evaluate(() => ({
    resources:['food','wood','stone','iron','gold'].map(k=>document.querySelector('#res-'+k)?.textContent),
    castleLevel:document.querySelector('#hud-castle-lv')?.textContent,
    pinLevels:[...document.querySelectorAll('#citadel-map .map-pin .pin-lv')].map(e=>e.textContent),
    topBar:!!document.querySelector('#ts-hud-top-bar'),
    topButtons:['tdso-fab','ts-rg-btn','ts-al-btn','ts-lo-btn'].map(id=>!!document.getElementById(id)),
    lowerButtons:['ts-cr-btn','ts-rx-btn','ts-extras-dock','ts-sv-btn'].map(id=>!!document.getElementById(id)),
    dock:!!document.querySelector('#ts-citadel-quickdock'),
    dockVisible:!!document.querySelector('#ts-citadel-quickdock') && getComputedStyle(document.querySelector('#ts-citadel-quickdock')).display!=='none',
    dockExpanded:document.querySelector('#ts-cqd-toggle')?.getAttribute('aria-expanded'),
    dockBottom:document.querySelector('#ts-cqd-toggle')?.getBoundingClientRect().bottom,
    navTop:document.querySelector('.hud-bottom')?.getBoundingClientRect().top,
    profile:!!document.querySelector('#ts-prof-btn'),
    navVisible:getComputedStyle(document.querySelector('.hud-bottom')).display!=='none',
    save:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}')
  }));
  log.push('MOBILE_VIEWPORT: 390x844');
  log.push('SAVE_LOAD: '+JSON.stringify({resources:values.resources,castleLevel:values.castleLevel,pinLevels:values.pinLevels,profile:values.profile}));
  log.push('HUD_DOCK: '+JSON.stringify({topBar:values.topBar,topButtons:values.topButtons,lowerButtons:values.lowerButtons,dock:values.dock,dockVisible:values.dockVisible,navVisible:values.navVisible}));

  const seededResources=[1234,987,654,321,222];
  const hydratedResources=values.resources.map(value=>Number(value.replace(/\./g,'')));
  assert(hydratedResources.every((value,index)=>value>=seededResources[index] && value<seededResources[index]+25),'save resources should hydrate and continue normal production');
  assert.equal(values.castleLevel,'Nv. 4','castle level should hydrate from save');
  assert(values.topBar && values.topButtons.every(Boolean),'Online/Ranking/Alliance/Events bar should mount');
  assert(values.lowerButtons.every(Boolean),'Chronicles/Central/Extras/Salvage controls should mount');
  assert(values.dock && values.dockVisible,'collapsible Citadel dock should be visible above bottom nav');
  assert.equal(values.dockExpanded,'false','quick dock should start collapsed');
  assert(values.dockBottom<=values.navTop,'quick dock arrow must sit above bottom navigation');
  assert(values.navVisible,'bottom navigation should remain visible');

  await page.locator('#ts-cqd-toggle').click();
  await page.waitForTimeout(300);
  const dockLayout = await page.evaluate(() => {
    const panel=document.querySelector('#ts-cqd-panel'), row=document.querySelector('#ts-cqd-row');
    return {expanded:document.querySelector('#ts-cqd-toggle')?.getAttribute('aria-expanded'),panelVisible:panel && getComputedStyle(panel).opacity==='1',direction:row && getComputedStyle(row).flexDirection,overflowX:row && getComputedStyle(row).overflowX,actions:[...row.querySelectorAll('button')].map(b=>b.id||b.textContent.trim())};
  });
  log.push('DOCK_EXPANDED: '+JSON.stringify(dockLayout));
  const expandedDockBounds=await page.evaluate(()=>{
    const box=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom}};
    const row=box(document.querySelector('#ts-cqd-row')),toggle=box(document.querySelector('#ts-cqd-toggle')),nav=box(document.querySelector('.hud-bottom'));
    const actions=[...document.querySelectorAll('#ts-cqd-row button')].map(box);
    const queue=box(document.querySelector('#tab-citadel .build-progress-card'));
    const ready=box(document.querySelector('#tab-citadel #progress-time'));
    const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const visibleActions=actions.map(a=>({left:Math.max(a.left,row.left),right:Math.min(a.right,row.right),top:Math.max(a.top,row.top),bottom:Math.min(a.bottom,row.bottom)})).filter(a=>a.left<a.right&&a.top<a.bottom);\n    return {row,toggle,nav,actions,visibleActions,queue,ready,rowBottom:row.bottom,navTop:nav.top,visibleActionOverlapsToggle:visibleActions.some(a=>overlaps(a,toggle)),rowOverlapsToggle:overlaps(row,toggle),rowOverlapsQueue:overlaps(row,queue),dockOverlapsReady:overlaps(box(document.querySelector('#ts-citadel-quickdock')),ready)};
  });
  log.push('DOCK_GEOMETRY_EXPANDED: '+JSON.stringify(expandedDockBounds));
  assert(expandedDockBounds.rowBottom<=expandedDockBounds.navTop,'expanded quick dock row must remain above bottom navigation');
  assert.equal(expandedDockBounds.rowOverlapsToggle,false,'scrollable action row must not pass underneath the fixed toggle');
  assert.equal(expandedDockBounds.visibleActionOverlapsToggle,false,'visible portion of scrollable buttons must not overlap the toggle');
  assert.equal(expandedDockBounds.rowOverlapsQueue,false,'expanded shortcut row must not overlap the construction queue');
  assert.equal(expandedDockBounds.dockOverlapsReady,false,'dock must not cover the Pronto status');
  const flowBounds=await page.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom}};const dock=document.querySelector('#ts-citadel-quickdock'),queue=document.querySelector('#tab-citadel .build-progress-card');const a=r(dock),b=queue?r(queue):null;return {dock:a,queue:b,overlap:!!(b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)}});
  log.push('DOCK_QUEUE_FLOW_BOUNDS: '+JSON.stringify(flowBounds));
  assert.equal(flowBounds.overlap,false,'quick dock must not overlap the construction queue card');
  const badgeBefore=await page.locator('#ts-cqd-badge').textContent();
  await page.locator('#ts-cqd-row').evaluate(el=>{el.scrollLeft=el.scrollWidth});
  await page.waitForTimeout(350);
  const badgeAfter=await page.locator('#ts-cqd-badge').textContent();
  log.push('DOCK_BADGE_SCROLL_STABILITY: '+JSON.stringify({before:badgeBefore,after:badgeAfter}));
  assert.equal(badgeAfter,badgeBefore,'badge must not change solely because the shortcut row scrolls');
  assert.equal(dockLayout.expanded,'true');
  assert.equal(dockLayout.panelVisible,true,'expanded quick dock panel should become visibly opaque after its transition');
  assert.equal(dockLayout.direction,'row');
  assert(['auto','scroll'].includes(dockLayout.overflowX),'dock row must be horizontally scrollable');

  const tabClickResults = [];
  for (const tab of ['shop','castles','world','kingdom']) {
    await page.locator('.nav-btn[data-tab="'+tab+'"]').click();
    await page.waitForTimeout(180);
    tabClickResults.push({tab, active: await page.locator('#tab-'+tab).evaluate(el=>el.classList.contains('active'))});
  }
  log.push('REAL_NAV_CLICKS: '+JSON.stringify(tabClickResults));
  assert(tabClickResults.every(r=>r.active),'real taps on Loja, Castelos, Mundo, Reino must activate their tab');
  await page.evaluate(() => window.TDS_HEROES && window.TDS_HEROES.openPacksTab());
  await page.waitForTimeout(350);
  const shopPackages = await page.evaluate(() => {
    const panel = document.getElementById('ts-hg-packs-panel');
    const text = panel ? panel.innerText : '';
    return { exists: !!panel, text, demoButton: /Simular Entrega|Modo Teste|Demo/i.test(text), fakePaymentCopy: /Pix\s*\/\s*Play Billing|Sem cobrança real/i.test(text), enabledBuyButtons: panel ? [...panel.querySelectorAll('[data-hg-buy]')].filter(b=>!b.disabled).length : -1, buyButtons: panel ? [...panel.querySelectorAll('[data-hg-buy]')].length : -1 };
  });
  log.push('SHOP_PACKAGES_DEMO_AUDIT: '+JSON.stringify(shopPackages));
  assert(shopPackages.exists,'Loja → Pacotes panel should render');
  assert.equal(shopPackages.demoButton,false,'free Demo delivery must not be shown');
  assert.equal(shopPackages.fakePaymentCopy,false,'Pix/Play Billing demo notice must not be shown');
  assert.equal(shopPackages.enabledBuyButtons,0,'web purchase buttons must stay disabled without a confirmed real checkout provider');
  await page.locator('.nav-btn[data-tab="castles"]').click();
  await page.waitForTimeout(180);
  const otherTab = await page.evaluate(()=>({quickDock:getComputedStyle(document.querySelector('#ts-citadel-quickdock')).display,globalDock:getComputedStyle(document.querySelector('#ts-bottom-dock')).display,crParent:document.getElementById('ts-cr-btn')?.parentElement?.id,tabActive:document.getElementById('tab-castles')?.classList.contains('active'),citadelActive:document.getElementById('tab-citadel')?.classList.contains('active'),bodyQuickDockClass:document.body.classList.contains('ts-citadel-quickdock-active'),activeNavTabs:[...document.querySelectorAll('.nav-btn.active')].map(b=>b.getAttribute('data-tab'))}));
  log.push('OTHER_TAB: '+JSON.stringify(otherTab));
  assert.equal(otherTab.quickDock,'none','quick dock should be hidden outside Citadel');
  assert.notEqual(otherTab.globalDock,'none','global shortcuts dock should return outside Citadel');
  assert.equal(otherTab.tabActive,true);

  // Patrol coordinate snapshots in mobile Chromium with reducedMotion explicitly no-preference.
  await page.locator('.nav-btn[data-tab="citadel"]').click();
  await page.waitForTimeout(100);
  const patrolSnapshots = [];
  patrolSnapshots.push({t:0, ...(await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG()))});
  await page.waitForTimeout(2000);
  patrolSnapshots.push({t:2, ...(await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG()))});
  await page.waitForTimeout(2000);
  patrolSnapshots.push({t:4, ...(await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG()))});
  await page.waitForTimeout(2000);
  patrolSnapshots.push({t:6, ...(await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG()))});
  log.push('PATROL_COORDINATES_390x844_NO_PREFERENCE: '+JSON.stringify(patrolSnapshots));
  assert.deepEqual(patrolSnapshots.map(s=>s.t),[0,2,4,6]);
  assert(patrolSnapshots.every(s=>!s.reducedMotion),'patrol sampling must use reducedMotion=no-preference');
  assert(new Set(patrolSnapshots.map(s=>s.hero.x+','+s.hero.y)).size>1,'hero 2D patrol must move over 0-4s');
  assert(patrolSnapshots.some(s=>s.guards.some((g,i)=>g.x!==patrolSnapshots[0].guards[i].x)),'2D courtyard guards must move over 0-4s');
  const spriteAudit = await page.evaluate(()=>({backgroundSrc:document.querySelector('#citadel-map .map-bg')?.getAttribute('src'),backgroundCurrentSrc:document.querySelector('#citadel-map .map-bg')?.currentSrc,backgroundLoaded:document.querySelector('#citadel-map .map-bg')?.naturalWidth>0,backgroundObjectFit:getComputedStyle(document.querySelector('#citadel-map .map-bg')).objectFit,fxCanvas:document.querySelector('#citadel-fx-canvas')?.tagName,fxPointerEvents:getComputedStyle(document.querySelector('#citadel-fx-canvas')).pointerEvents,heroSpriteSrc:window.TDS_CITADEL_PATROL_DEBUG().heroSpriteSrc,heroSpriteLoaded:window.TDS_CITADEL_PATROL_DEBUG().heroSpriteLoaded,threeScript:[...document.scripts].some(s=>/citadel-3d\\.js/.test(s.src))}));
  log.push('CITADEL_DOM_IMAGE_AND_CANVAS: '+JSON.stringify(spriteAudit));
  assert.equal(spriteAudit.backgroundSrc,'assets/cidadela-bg.webp?v=15','static Citadel background file must be confirmed');
  assert(spriteAudit.backgroundLoaded && spriteAudit.backgroundObjectFit==='cover','background WebP must be loaded and used as the map image');
  assert(spriteAudit.heroSpriteSrc && spriteAudit.heroSpriteSrc.includes('assets/hero_sheet.') && spriteAudit.heroSpriteSrc.includes('?v=15'),'runtime hero is drawn from the hero sprite sheet');
  assert.equal(spriteAudit.heroSpriteLoaded,true,'hero sprite sheet must be decoded and ready');
  assert.equal(spriteAudit.fxPointerEvents,'none','2D animation canvas must not block map pointer input');
  assert.equal(spriteAudit.threeScript,false,'mobile default HTML must not load citadel-3d.js');
  for (const building of ['fortaleza','fazenda','pedreira','quartel','academia','serraria','mina','moeda','muralha']) {
    if (building === 'quartel') {
      // O pin nativo está intencionalmente oculto pelo sistema de quartel; o alvo real é o marcador clicável de Infantaria.
      await page.locator('#citadel-map [data-cs-open="b:infantry"]').click({force:true});
      await page.waitForTimeout(80);
      const barracksVisible=await page.locator('#ts-cs-overlay').evaluate(el=>getComputedStyle(el).display==='flex');
      const barracksClicks=await page.evaluate(()=>window.__TDS_CLICKED_BARRACKS__);
      log.push('BUILDING_TAP: quartel via marker openedBarracks='+barracksVisible+' captured='+JSON.stringify(barracksClicks));
      assert.equal(barracksVisible,true,'visible Quartel/Infantaria marker should open its real barracks modal');
      assert.deepEqual(barracksClicks,['infantry']);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(80);
      continue;
    }
    await page.locator('#citadel-map .map-pin[data-building="'+building+'"]').click({force:true});
    await page.waitForTimeout(80);
    if (building === 'academia') {
      // Academia é interceptada pelo citadel-systems para abrir a modal de Ciência, não o sheet genérico do pin.
      const scienceVisible = await page.locator('#ts-cs-overlay').evaluate(el=>getComputedStyle(el).display==='flex');
      log.push('BUILDING_TAP: academia openedScience='+scienceVisible+' captured='+JSON.stringify(await page.evaluate(()=>window.__TDS_CLICKED_BUILDINGS__)));
      assert.equal(scienceVisible,true,'Academia pin should open its real Science modal');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(80);
      continue;
    }
    const sheetOpened=await page.locator('#sheet-backdrop').evaluate(el=>!el.hidden);
    log.push('BUILDING_TAP: '+building+' openedSheet='+sheetOpened+' captured='+JSON.stringify(await page.evaluate(()=>window.__TDS_CLICKED_BUILDINGS__)));
    assert.equal(sheetOpened,true,'building click should open the real building sheet: '+building);
    assert.equal(await page.locator('#sheet-title').textContent(),({fortaleza:'Fortaleza Real',fazenda:'Fazenda Real',pedreira:'Pedreira',academia:'Academia',serraria:'Serraria',mina:'Mina de Ferro',moeda:'Casa da Moeda',muralha:'Muralha & Ponte Sul'})[building],'building sheet title should match tapped pin: '+building);
    await page.locator('#sheet-close').click();
    await page.waitForTimeout(80);
  }
  const buildingClicks=await page.evaluate(()=>window.__TDS_CLICKED_BUILDINGS__);
  log.push('REAL_BUILDING_PIN_CLICKS: '+JSON.stringify(buildingClicks));
  assert.deepEqual(buildingClicks,['fortaleza','fazenda','pedreira','academia','serraria','mina','moeda','muralha'],'visible building pins receive real browser clicks; Quartel verified via its replacement marker');

  // Reload once with the service worker installed to check cache coherence.
  await page.waitForTimeout(500);
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(2300);
  const cachedReload = await page.evaluate(()=>({dock:!!document.querySelector('#ts-cqd-toggle'),top:!!document.querySelector('#ts-hud-top-bar #tdso-fab'),resources:document.querySelector('#res-food')?.textContent,sw:!!navigator.serviceWorker.controller}));
  log.push('SERVICE_WORKER_RELOAD: '+JSON.stringify(cachedReload));
  assert(cachedReload.dock && cachedReload.top,'HUD/dock should survive a service-worker-controlled reload');
  const reloadFood=Number((cachedReload.resources||'').replace(/\./g,''));
  assert(reloadFood>=1234 && reloadFood<1259,'save remains loaded after reload and normal production continues');

  log.push('CONSOLE_ERROR_COUNT: '+log.filter(s=>s.startsWith('CONSOLE_ERROR:')||s.startsWith('PAGE_ERROR:')||s.startsWith('HTTP_')||s.startsWith('REQUEST_FAILED:')).length);
  assert.equal(log.filter(s=>s.startsWith('CONSOLE_ERROR:')||s.startsWith('PAGE_ERROR:')||s.startsWith('HTTP_')||s.startsWith('REQUEST_FAILED:')).length,0,'browser console/page/network errors must be zero');
  log.push('RESULT: PASS — mobile 390x844 startup, save hydration, HUD bars, quick dock interaction, other-tab behavior, service worker reload, zero console/network errors.');
} catch (err) {
  log.push('RESULT: FAIL — '+(err.stack||err.message));
  throw err;
} finally {
  fs.writeFileSync(path.join(root,'tests','citadel-mobile-console.log'),log.join('\n')+'\n');
  if(browser) await browser.close();
  server.close();
  console.log(log.join('\n'));
}
