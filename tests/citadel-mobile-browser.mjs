import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const log = [];
let shortcutDiagnosticsActive = false;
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
let page;
try {
  browser = await chromium.launch({ headless:true, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader'] });
  const context = await browser.newContext({ viewport:{width:390,height:844}, screen:{width:390,height:844}, deviceScaleFactor:1, isMobile:true, hasTouch:true, reducedMotion:'no-preference' });
  // Mock external font/API hosts so console diagnostics focus on app startup and local asset integrity.
  await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, route => route.fulfill({status:200, contentType:'text/css', body:''}));
  await context.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', route => route.fulfill({status:200, contentType:'text/javascript', body:''}));
  await context.route(/https:\/\/[^/]*supabase\.co\/.*/, route => route.fulfill({status:200, contentType:'application/json', body:'[]', headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}}));
  await context.route(/https:\/\/trono-de-sangue\.onrender\.com\/.*/, route => route.fulfill({status:200, contentType:'application/json', body:'{"ok":true}', headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'}}));
  await context.addInitScript(() => {
    if (localStorage.getItem('trono_de_sangue_v2')) return;
    localStorage.setItem('trono_de_sangue_v2',JSON.stringify({
      resources:{food:1234,wood:987,stone:654,iron:321,gold:222},
      levels:{fortaleza:4,fazenda:3,serraria:2,pedreira:3,mina:2,moeda:4,quartel:3,academia:2,forja:2,muralha:3},
      techs:{engineering:1,economy:2,tactics:1},
      troops:{infantry:77,archers:33,cavalry:12},
      unlockedHeroes:['aldric'],activeHero:'aldric',inventory:{speedup15:7,finishNow:2},
      attackBuffUntil:0,unlockedCastles:['fortaleza-real','bastilha-glacial'],equippedCastle:'bastilha-glacial',
      clanId:null,claimedMissions:[],stats:{collects:0,battlesWon:0,bossKills:0,territoriesCaptured:0},
      territories:{bridge:{owner:'neutral',control:0,garrison:0,cooldownUntil:0},bandits:{owner:'enemy',control:0,garrison:0,cooldownUntil:0},outpost:{owner:'enemy',control:0,garrison:0,cooldownUntil:0},bloodfort:{owner:'enemy',control:0,garrison:0,cooldownUntil:0}},
      boss:{level:1,hp:1500,maxHp:1500,cooldownUntil:0},buildQueue:null,soundOn:true,scoutCooldown:0
    }));
    localStorage.setItem('trono_citadel_live_v1',JSON.stringify({
      training:null,
      collectCooldownUntil:{food:0,wood:0,stone:0,iron:0},
      lastGoldHarvestAt:Date.now(),
      seededGoldReady:16
    }));
    localStorage.setItem('trono_citadel_systems_v1',JSON.stringify({
      hospital:{level:1,wounded:{infantry:3,archers:0,cavalry:0}}
    }));
  });
  page = await context.newPage();
  await page.addInitScript(() => { window.__TDS_CLICKED_BUILDINGS__ = []; window.__TDS_CLICKED_BARRACKS__ = []; document.addEventListener('click', e => { const pin=e.target.closest && e.target.closest('.map-pin[data-building]'); if(pin) window.__TDS_CLICKED_BUILDINGS__.push(pin.dataset.building); const barracks=e.target.closest && e.target.closest('[data-cs-open="b:infantry"]'); if(barracks) window.__TDS_CLICKED_BARRACKS__.push('infantry'); }, true); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Debugger.enable');
  // Simula WebViews Android mais antigos, nos quais structuredClone pode não existir.
  await context.addInitScript(() => { try { delete window.structuredClone; } catch (_) {} });
  log.push('COMPATIBILITY: structuredClone disabled to simulate older mobile WebView');
  page.on('console', msg => { if(msg.type()==='error' && !shortcutDiagnosticsActive) log.push('CONSOLE_ERROR: '+msg.text()+' '+JSON.stringify(msg.location())); });
  page.on('request', req => { if(new URL(req.url()).origin===origin && /\.js(?:\?|$)/.test(req.url())) log.push('SCRIPT_REQUEST: '+req.url()); });
  page.on('response', res => { if(new URL(res.url()).origin===origin && /\.js(?:\?|$)/.test(res.url())) log.push('SCRIPT_RESPONSE_'+res.status()+': '+res.url()); });
  page.on('pageerror', err => { if(!shortcutDiagnosticsActive) log.push('PAGE_ERROR: '+err.name+' '+err.message+' :: '+err.stack); });
  page.on('requestfailed', req => {
    const error=req.failure()?.errorText||'unknown';
    if(new URL(req.url()).origin===origin) log.push((error==='net::ERR_ABORTED'?'REQUEST_ABORTED: ':'REQUEST_FAILED: ')+req.url()+' :: '+error);
    else if(error!=='net::ERR_ABORTED') log.push('EXTERNAL_REQUEST_FAILED: '+req.url()+' :: '+error);
  });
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
  const build41Audit = await page.evaluate(() => { const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}; const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top; const marker=document.querySelector('#ts-build-marker'),avatar=document.querySelector('.ts-prof-av-wrap'),name=document.querySelector('#ts-prof-name'),sound=document.querySelector('#btn-sound'); return {text:marker?.textContent.trim(),build:marker?.dataset.build,overlaps:{avatar:overlap(rect(marker),rect(avatar)),name:overlap(rect(marker),rect(name)),sound:overlap(rect(marker),rect(sound))},width:document.documentElement.scrollWidth}; });
  assert.equal(build41Audit.text,'build 41'); assert.equal(build41Audit.build,'41'); assert(Object.values(build41Audit.overlaps).every(v=>!v),'build 41 label must not overlap avatar, player name or sound control'); assert.equal(build41Audit.width,390,'build 41 mobile layout must not overflow horizontally'); log.push('BUILD_41_LAYOUT: '+JSON.stringify(build41Audit));

  const streakHeaderAudit = await page.evaluate(() => {
    const queue = document.querySelector('#hud-queue');
    const badge = document.querySelector('#ts-login-streak');
    const meta = document.querySelector('#hud-status-meta');
    const rect = el => { const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; };
    const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return {
      queueText:queue?.textContent.trim(), badgeText:badge?.innerText.replace(/\s+/g,' ').trim(),
      inMeta:!!meta && badge?.parentElement===meta,
      overlap:!!queue && !!badge && overlap(rect(queue),rect(badge)),
      width:document.documentElement.scrollWidth
    };
  });
  assert.equal(streakHeaderAudit.queueText,'Obras: 0/1','queue indicator must remain visible');
  assert.match(streakHeaderAudit.badgeText,/Dia 1.7/,'daily streak badge must remain visible');
  assert.match(streakHeaderAudit.badgeText,/100 ouro/,'daily streak reward must remain readable');
  assert.equal(streakHeaderAudit.inMeta,true,'streak badge must share the responsive status metadata row');
  assert.equal(streakHeaderAudit.overlap,false,'streak badge and queue indicator must not overlap');
  assert.equal(streakHeaderAudit.width,390,'streak header must not cause horizontal overflow');
  log.push('STREAK_HEADER_390x844: '+JSON.stringify(streakHeaderAudit));

  const alphaReport = await page.evaluate(async () => {
    const ids = ['fortaleza-real','bastilha-glacial','santuario-elfico','cidadela-solar','bastiao-obsidiana','palacio-celestial'];
    return await Promise.all(ids.map(id => window.TDS_CASTLE_SKINS.inspectAlpha(id)));
  });
  assert.equal(alphaReport.length, 6, 'as seis skins devem ser auditadas');
  assert(alphaReport.every(item => typeof item.opaque === 'boolean' && item.transparentPixels > 0 && item.opaquePixels > 0), 'cada PNG deve conter transparência real e corpo opaco');
  assert(alphaReport.every(item => item.cornerAlpha.every(a => a <= 1)), 'os quatro cantos das seis skins devem ser transparentes (alpha máximo 1)');
  log.push('CASTLE_SKIN_ALPHA_AUDIT: '+JSON.stringify(alphaReport));

  const skinChecks = await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('tds-castle-skin-changed',{detail:{skinId:'palacio-celestial'}}));
    return {layer:!!document.getElementById('citadel-castle-skin-layer'),background:document.querySelector('#citadel-map .map-bg')?.getAttribute('src')};
  });
  assert.equal(skinChecks.layer,false,'Cidadela deve permanecer sem adesivo flutuante de skin');
  assert.equal(skinChecks.background,'assets/cidadela-bg.webp?v=48','Cidadela deve manter o cenário-base limpo');
  log.push('CASTLE_SKIN_MOBILE: '+JSON.stringify(skinChecks));
  log.push('COLLECT_RELOAD_GUARD: seeded ready Citadel gold to exercise in-place dock collection');
  await page.waitForTimeout(2600);
  const collectActionAudit = await page.evaluate(() => {
    const button = document.getElementById('ts-collect-all');
    const badge = document.getElementById('ts-collect-all-badge');
    const status = document.getElementById('ts-collect-all-status');
    const rect = el => { const r = el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}; };
    const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const bar = document.querySelector('.citadel-collect-bar');
    const map = document.getElementById('citadel-map');
    const avatar = document.querySelector('.ts-prof-av-wrap');
    const sound = document.getElementById('btn-sound');
    const dock = document.getElementById('ts-citadel-quickdock');
    return {
      exists:!!button, disabled:button?.disabled, badgeHidden:badge?.hidden,
      badgeText:badge?.textContent, status:status?.textContent,
      width:document.documentElement.scrollWidth,
      overlaps:{avatar:overlap(rect(button),rect(avatar)),sound:overlap(rect(button),rect(sound)),
        map:overlap(rect(bar),rect(map)),dock:dock?overlap(rect(bar),rect(dock)):false}
    };
  });
  assert(collectActionAudit.exists,'Citadel collect-all button must mount');
  assert.equal(collectActionAudit.width,390,'collect-all action must not cause horizontal overflow');
  assert(Object.values(collectActionAudit.overlaps).every(v=>!v),'collect-all action must not cover avatar, sound, map labels or quick dock');
  assert(collectActionAudit.disabled ? collectActionAudit.badgeHidden : !collectActionAudit.badgeHidden,'collect-all button state and availability badge must stay synchronized');
  log.push('COLLECT_ALL_BUTTON_390x844: '+JSON.stringify(collectActionAudit));
  fs.mkdirSync(path.join(root,'artifacts'),{recursive:true});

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

  const geometry = async () => page.evaluate(() => {
    const box=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom}};
    const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const dock=box(document.querySelector('#ts-citadel-quickdock'));
    const toggle=box(document.querySelector('#ts-cqd-toggle'));
    const panel=box(document.querySelector('#ts-cqd-panel'));
    const row=box(document.querySelector('#ts-cqd-row'));
    const nav=box(document.querySelector('.hud-bottom'));
    const queue=box(document.querySelector('#tab-citadel .build-progress-card'));
    const ready=box(document.querySelector('#tab-citadel #progress-time'));
    const viewWidth=innerWidth;
    const clip={left:Math.max(row.left,panel.left,0),right:Math.min(row.right,panel.right,innerWidth),top:Math.max(row.top,panel.top,0),bottom:Math.min(row.bottom,panel.bottom,innerHeight)};
    const visible=clip.left<clip.right&&clip.top<clip.bottom?clip:null;
    return {dock,toggle,panel,row,clip:visible,nav,queue,ready,viewWidth,
      dockQueue:intersects(dock,queue),dockReady:intersects(dock,ready),dockNav:intersects(dock,nav),
      toggleQueue:intersects(toggle,queue),toggleReady:intersects(toggle,ready),toggleNav:intersects(toggle,nav),
      clipQueue:!!(visible&&intersects(visible,queue)),clipReady:!!(visible&&intersects(visible,ready)),clipNav:!!(visible&&intersects(visible,nav)),
      clipToggle:!!(visible&&intersects(visible,toggle))};
  });
  const collapsedGeometry=await geometry();
  log.push('DOCK_GEOMETRY_COLLAPSED: '+JSON.stringify(collapsedGeometry));
  for (const key of ['dockQueue','dockReady','dockNav','toggleQueue','toggleReady','toggleNav']) assert.equal(collapsedGeometry[key],false,'collapsed dock/toggle must not overlap queue, Pronto or bottom navigation: '+key);

  const dockExpandedBeforeToggle=await page.locator('#ts-cqd-toggle').getAttribute('aria-expanded');
  log.push('DOCK_INITIAL_ARIA_EXPANDED: '+JSON.stringify(dockExpandedBeforeToggle));
  assert.equal(dockExpandedBeforeToggle,'false','quick dock must be collapsed immediately before its single expansion click');
  await page.locator('#ts-cqd-toggle').click();
  await page.waitForTimeout(300);
  const dockLayout = await page.evaluate(() => {
    const panel=document.querySelector('#ts-cqd-panel'), row=document.querySelector('#ts-cqd-row');
    return {expanded:document.querySelector('#ts-cqd-toggle')?.getAttribute('aria-expanded'),panelVisible:panel && getComputedStyle(panel).opacity==='1',direction:row && getComputedStyle(row).flexDirection,overflowX:row && getComputedStyle(row).overflowX,actions:[...row.querySelectorAll('button')].map(b=>b.id||b.textContent.trim())};
  });
  log.push('DOCK_EXPANDED: '+JSON.stringify(dockLayout));
  const expandedGeometry=await geometry();
  log.push('DOCK_GEOMETRY_EXPANDED: '+JSON.stringify(expandedGeometry));
  for (const key of ['dockQueue','dockReady','dockNav','toggleQueue','toggleReady','toggleNav','clipQueue','clipReady','clipNav','clipToggle']) assert.equal(expandedGeometry[key],false,'expanded dock/toggle/visible scroll clip must not overlap queue, Pronto or bottom navigation: '+key);
  assert(expandedGeometry.clip,'expanded horizontal scroll container must have a visible clipped rectangle');
  assert(expandedGeometry.row.bottom<=expandedGeometry.nav.top,'expanded quick dock row must remain above bottom navigation');
  assert.equal(dockLayout.expanded,'true');
  assert.equal(dockLayout.panelVisible,true,'expanded quick dock panel should become visibly opaque after its transition');
  assert.equal(dockLayout.direction,'row');
  assert(['auto','scroll'].includes(dockLayout.overflowX),'dock row must be horizontally scrollable');
  assert(expandedGeometry.panel.left<=expandedGeometry.dock.left+8.5 && expandedGeometry.panel.right>=expandedGeometry.dock.right-8.5,'expanded shortcut panel should span the dock inner width');
  assert(expandedGeometry.panel.bottom<=expandedGeometry.toggle.top,'expanded shortcut panel must sit on its own line above the toggle');

  const patrolSnapshots=[];
  const patrolAudits=[];
  const patrolVisualAudit=async snapshot=>page.evaluate(snapshot=>{
    const map=document.querySelector('#citadel-map').getBoundingClientRect();
    const blockers=[...document.querySelectorAll('#citadel-map .map-pin,#ts-cs-layer button,#ts-cl-bubbles button,#floating-layer .float-pill')]
      .filter(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0&&r.width>0&&r.height>0;})
      .map(el=>{const r=el.getBoundingClientRect();return {name:el.id||el.getAttribute('data-building')||el.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom};});
    const actors=[{name:'hero',...snapshot.hero,height:snapshot.spriteHeightCssPx},...snapshot.guards.map((g,i)=>({name:'guard-'+(i+1),...g,height:g.spriteHeightCssPx}))];
    const audit=actors.map(actor=>{
      const cx=map.left+(actor.x/100)*map.width,baseY=map.top+(actor.y/100)*map.height,halfW=actor.height*0.55;
      const rect={left:cx-halfW,right:cx+halfW,top:baseY-actor.height,bottom:baseY+2};
      const overlaps=blockers.filter(b=>rect.left<b.right&&rect.right>b.left&&rect.top<b.bottom&&rect.bottom>b.top).map(b=>b.name);
      return {name:actor.name,x:actor.x,y:actor.y,rect,insideMap:rect.left>=map.left+1&&rect.right<=map.right-1&&rect.top>=map.top+1&&rect.bottom<=map.bottom-1,overlaps};
    });
    return {map:{left:map.left,top:map.top,width:map.width,height:map.height},actors:audit};
  },snapshot);
  for(const t of [0,2,4,6]){
    if(t>0) await page.waitForTimeout(2000);
    const snapshot=await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG());
    patrolSnapshots.push({t,...snapshot});
    patrolAudits.push(await patrolVisualAudit(snapshot));
    if(t===0) await page.screenshot({path:path.join(root,'artifacts','citadel-mobile-t0s-390x844.png'),fullPage:false});
    if(t===4) await page.screenshot({path:path.join(root,'artifacts','citadel-mobile-t4s-390x844.png'),fullPage:false});
  }
  const patrolAt4=patrolSnapshots[2];
  log.push('PATROL_PIXEL_DIMENSIONS: '+JSON.stringify({map:{width:patrolAt4.map.width,height:patrolAt4.map.height},hero:{height:patrolAt4.spriteHeightCssPx},guards:patrolAt4.guards.map(g=>({height:g.spriteHeightCssPx,x:g.x,y:g.y}))}));
  log.push('PATROL_COORDINATES_390x844_NO_PREFERENCE: '+JSON.stringify(patrolSnapshots));
  log.push('PATROL_VISUAL_AUDIT_NO_HIDDEN_OR_OFFMAP: '+JSON.stringify(patrolAudits));
  assert(patrolSnapshots.every(s=>s.guards.every(g=>g.surface==='dirt-road')),'every configured Citadel guard must patrol a dry road');
  assert(patrolSnapshots.every(s=>s.guards.every(g=>g.y+(g.spriteHeightCssPx/s.map.height*100)<82)),'guards must stay on the dry side of the riverbank');
  assert(patrolSnapshots.every(s=>{const relativeHeight=s.spriteHeightCssPx/s.map.height;return relativeHeight>=0.04&&relativeHeight<=0.06;}),'hero and guard sprites must remain at human scale relative to the mobile map');
  assert(patrolAudits.every(a=>a.actors.every(actor=>actor.insideMap&&actor.overlaps.length===0)),'hero and every guard must remain inside the map and clear of visible pins, seals and resource bubbles');
  assert.deepEqual(patrolSnapshots.map(s=>s.t),[0,2,4,6]);
  assert(patrolSnapshots.every(s=>!s.reducedMotion),'patrol sampling must use reducedMotion=no-preference');
  assert(new Set(patrolSnapshots.map(s=>s.hero.x+','+s.hero.y)).size>1,'hero 2D patrol must move over 0-4s');
  assert(patrolSnapshots.some(s=>s.guards.some((g,i)=>g.x!==patrolSnapshots[0].guards[i].x||g.y!==patrolSnapshots[0].guards[i].y)),'2D courtyard guards must move along road waypoints over 0-4s');
  assert(patrolSnapshots.every(s=>s.wagonSlot.enabled&&s.wagonSlot.pointerEvents==='none'),'supply wagon must be enabled and its canvas must not capture pointer input');
  assert(new Set(patrolSnapshots.map(s=>s.wagonSlot.x+','+s.wagonSlot.y)).size>1,'supply wagon must move continuously along its road loop');
  const wagonRoadAudit=await page.evaluate(()=>{const w=window.TDS_CITADEL_PATROL_DEBUG().wagonSlot;const points=w.route||[];return {points,layer:w.layer,travelDurationSec:w.travelDurationSec,waitDurationSec:w.waitDurationSec,behindCastleRoute:points.length===3&&points.every(p=>p.x>=30&&p.x<=70&&p.y>=18&&p.y<=24),curvedRoute:points[1].y<points[0].y&&points[1].y<points[2].y};});
  log.push('WAGON_BEHIND_CASTLE_ROUTE_AUDIT: '+JSON.stringify(wagonRoadAudit));
  assert.equal(wagonRoadAudit.layer,'behind-castle','wagon must use the rear castle travel layer');
  assert.equal(wagonRoadAudit.behindCastleRoute,true,'wagon waypoints must stay on the rear trail behind the castle silhouette');
  assert.equal(wagonRoadAudit.curvedRoute,true,'wagon rear route must be a gentle curve');
  assert.equal(wagonRoadAudit.travelDurationSec,12,'wagon crossing must last exactly 12 seconds');
  assert.equal(wagonRoadAudit.waitDurationSec,22,'wagon must remain out of view for exactly 22 seconds between crossings');
  await page.waitForTimeout(13000);
  const wagonWait=await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG().wagonSlot);
  assert.equal(wagonWait.phase,'wait','wagon must enter its off-screen interval after a 12-second crossing');
  assert.equal(wagonWait.visible,false,'wagon must be hidden during its 22-second interval');
  await page.waitForTimeout(22500);
  const wagonRepeat=await page.evaluate(()=>window.TDS_CITADEL_PATROL_DEBUG().wagonSlot);
  assert.equal(wagonRepeat.phase,'travel','wagon must restart its crossing after the off-screen interval');
  assert.equal(wagonRepeat.visible,true,'wagon must reappear for the next continuous loop');
  const spriteAudit=await page.evaluate(()=>({backgroundSrc:document.querySelector('#citadel-map .map-bg')?.getAttribute('src'),backgroundCurrentSrc:document.querySelector('#citadel-map .map-bg')?.currentSrc,backgroundLoaded:document.querySelector('#citadel-map .map-bg')?.naturalWidth>0,backgroundObjectFit:getComputedStyle(document.querySelector('#citadel-map .map-bg')).objectFit,fxCanvas:document.querySelector('#citadel-fx-canvas')?.tagName,fxPointerEvents:getComputedStyle(document.querySelector('#citadel-fx-canvas')).pointerEvents,heroSpriteSrc:window.TDS_CITADEL_PATROL_DEBUG().heroSpriteSrc,heroSpriteLoaded:window.TDS_CITADEL_PATROL_DEBUG().heroSpriteLoaded,threeScript:[...document.scripts].some(s=>/citadel-3d\\.js/.test(s.src))}));
  log.push('CITADEL_DOM_IMAGE_AND_CANVAS: '+JSON.stringify(spriteAudit));
  assert.equal(spriteAudit.backgroundSrc,'assets/cidadela-bg.webp?v=48','static Citadel background file must be confirmed');
  assert(spriteAudit.backgroundLoaded&&spriteAudit.backgroundObjectFit==='cover','background WebP must be loaded and used as the map image');
  assert(spriteAudit.heroSpriteSrc&&spriteAudit.heroSpriteSrc.includes('assets/hero_sheet.')&&spriteAudit.heroSpriteSrc.includes('?v=48'),'runtime hero is drawn from the hero sprite sheet');
  assert.equal(spriteAudit.heroSpriteLoaded,true,'hero sprite sheet must be decoded and ready');
  assert.equal(spriteAudit.fxPointerEvents,'none','2D animation canvas must not block map pointer input');
  const subtleFxAudit=await page.evaluate(()=>window.TDS_CITADEL_LIVE?.getFxState?.());
  assert(subtleFxAudit?.canvas,'subtle Citadel FX canvas must be mounted');
  assert.equal(subtleFxAudit.pointerEvents,'none','subtle FX canvas must remain non-interactive');
  assert(subtleFxAudit.readyGold>=0,'mint readiness must be derived from pending gold production');
  const visibilityPause=await page.evaluate(()=>{
    const original=Object.getOwnPropertyDescriptor(Document.prototype,'visibilityState');
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
    const paused=!window.TDS_CITADEL_LIVE.isRunning();
    if(original) Object.defineProperty(Document.prototype,'visibilityState',original);
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
    return paused;
  });
  assert.equal(visibilityPause,true,'Citadel canvas animation must pause while document.visibilityState is hidden');
  assert.equal(spriteAudit.threeScript,false,'mobile default HTML must not load citadel-3d.js');

  const hospitalGeometry=await page.evaluate(()=>{
    const map=document.querySelector('#citadel-map').getBoundingClientRect();
    const button=document.querySelector('[data-cs-anchor="hospital"] button');
    const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
    const overlaps=(a,b)=>!!(a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top);
    const h=rect(button),badge=rect(button?.querySelector('.ts-cs-badge'));
    const minePin=document.querySelector('#citadel-map .map-pin[data-building="mina"]');
    const mineBubble=document.querySelector('#ts-cl-bubbles [data-cl-building="mina"] button');
    const anchor=document.querySelector('[data-cs-anchor="hospital"]');
    const quarry=document.querySelector('#citadel-map .map-pin[data-building="pedreira"]');
    const scienceAnchor=document.querySelector('#ts-cs-layer [data-cs-anchor="science"]');
    const scienceButton=scienceAnchor?.querySelector('button');
    const academy=document.querySelector('#citadel-map .map-pin[data-building="academia"]');
    const mint=document.querySelector('#citadel-map .map-pin[data-building="moeda"]');
    const center=el=>{const r=el.getBoundingClientRect();return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2};};
    const mineBubbleDistanceToPin=mineBubble&&minePin?Math.hypot(center(mineBubble).x-center(minePin).x,center(mineBubble).y-center(minePin).y):null;
    const blockers={mine:rect(minePin),mineProduction:rect(mineBubble),quarry:rect(quarry),science:rect(scienceButton),academy:rect(academy),mint:rect(mint)};
    const badgeOverlaps=Object.fromEntries(Object.entries(blockers).map(([name,r])=>[name,overlaps(badge,r)]));
    const position=el=>el?{left:el.style.left,top:el.style.top}:null;
    return {anchor:{left:anchor.style.left,top:anchor.style.top},button:h,badge,insideMap:!!(h&&h.left>=map.left+4&&h.right<=map.right-6&&h.top>=map.top&&h.bottom<=map.bottom),badgeInsideButton:!!(h&&badge&&badge.left>=h.left&&badge.right<=h.right&&badge.top>=h.top&&badge.bottom<=h.bottom),rightClearance:h?map.right-h.right:null,badgeRightClearance:badge?map.right-badge.right:null,bubbleFound:!!mineBubble,mineBubbleText:mineBubble?.textContent.trim()||null,mineBubbleRect:rect(mineBubble),minePinRect:rect(minePin),mineBubbleDistanceToPin,injuredBadge:button?.querySelector('.ts-cs-badge')?.textContent||null,redAlert:button?.classList.contains('alert'),referencePositions:{quarry:position(quarry),science:position(scienceAnchor),academy:position(academy),mine:position(minePin)},overlaps:Object.fromEntries(Object.entries(blockers).map(([name,r])=>[name,overlaps(h,r)])),badgeOverlaps};
  });
  log.push('HOSPITAL_PIN_GEOMETRY: '+JSON.stringify(hospitalGeometry));
  assert.deepEqual(hospitalGeometry.anchor,{left:'90%',top:'43.5%'});
  assert(Math.abs(parseFloat(hospitalGeometry.anchor.top)-parseFloat(hospitalGeometry.referencePositions.science.top))<=1,'Hospital must stay on the same horizontal row as Science');
  assert.equal(hospitalGeometry.insideMap,true,'Hospital marker must stay fully inside the right map edge');
  assert(hospitalGeometry.rightClearance>=6,'Hospital marker must retain visible clearance from the right edge');
  assert(hospitalGeometry.badgeRightClearance>=6,'Injured badge must retain visible clearance from the right edge');
  assert.equal(hospitalGeometry.badgeInsideButton,true,'The injured badge must remain fully visible inside the Hospital marker');
  assert.equal(hospitalGeometry.bubbleFound,true,'Mine production bubble should be measured from the actual Mina bubble');
  assert(String(hospitalGeometry.mineBubbleText||'').startsWith('+') && Number.isFinite(Number(String(hospitalGeometry.mineBubbleText||'').slice(1))),'Mine production bubble must expose its live numeric amount (for example +42)');
  assert(hospitalGeometry.mineBubbleDistanceToPin!==null&&hospitalGeometry.mineBubbleDistanceToPin<80,'Mine production bubble should be selected relative to the Mine pin');
  assert.equal(hospitalGeometry.injuredBadge,'3','Hospital should show its real red injured-troop badge');
  assert.equal(hospitalGeometry.redAlert,true,'Hospital badge should use the injured alert style');
  assert(Object.values(hospitalGeometry.overlaps).every(value=>value===false),'Hospital marker must not overlap Mina, its production bubble, Pedreira, Ciência, Academia or Casa Moeda');
  assert(Object.values(hospitalGeometry.badgeOverlaps).every(value=>value===false),'Injured badge must not overlap Mina, its production bubble, Pedreira, Ciência, Academia or Casa Moeda');

  const mobileLabelGeometry=await page.evaluate(()=>{
    const map=document.querySelector('#citadel-map').getBoundingClientRect();
    const targets=[
      ['Ciência','#ts-cs-layer [data-cs-anchor="science"] button'],
      ['Arqueiros Nv.1','#ts-cs-layer [data-cs-anchor="archers"] .ts-cs-blabel'],
      ['Infantaria Nv.1','#ts-cs-layer [data-cs-anchor="infantry"] .ts-cs-blabel'],
      ['Cavalaria Nv.1','#ts-cs-layer [data-cs-anchor="cavalry"] .ts-cs-blabel'],
      ['Treinar Arqueiros','#ts-cs-layer [data-cs-anchor="archers"] .ts-cs-pin.mini'],
      ['Treinar Cavalaria','#ts-cs-layer [data-cs-anchor="cavalry"] .ts-cs-pin.mini']
    ];
    const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0&&r.width>0&&r.height>0;};
    const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
    const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const blockers=[...document.querySelectorAll('#citadel-map .map-pin,#ts-cs-layer button,#ts-cl-bubbles button,#floating-layer .float-pill')].filter(visible);
    return targets.map(([name,selector])=>{
      const el=document.querySelector(selector),r=el?rect(el):null;
      return {name,text:el?.textContent.trim(),rect:r,insideMap:!!(r&&r.left>=map.left+2&&r.right<=map.right-2&&r.top>=map.top+2&&r.bottom<=map.bottom-2),overlaps:r?blockers.filter(other=>other!==el&&overlaps(r,rect(other))).map(other=>other.textContent.trim()||other.getAttribute('data-building')):[]};
    });
  });
  log.push('CITADEL_LABEL_GEOMETRY: '+JSON.stringify(mobileLabelGeometry));
  assert(mobileLabelGeometry.every(label=>label.rect&&label.insideMap&&label.overlaps.length===0),'Science, troop-level and Train labels must remain visible and clear of buildings and resource bubbles');
  await page.locator('#ts-cs-hosp-btn').click();
  await page.waitForTimeout(80);
  const hospitalModal=await page.locator('#ts-cs-overlay').evaluate(el=>getComputedStyle(el).display==='flex');
  log.push('HOSPITAL_PIN: '+JSON.stringify({anchor:hospitalGeometry.anchor,opened:hospitalModal}));
  assert.equal(hospitalModal,true,'Hospital marker should open its real Hospital modal');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);

  let quickDockState=await page.locator('#ts-cqd-toggle').evaluate(toggle=>({expanded:toggle.getAttribute('aria-expanded'),visible:getComputedStyle(document.querySelector('#ts-cqd-panel')).opacity==='1'}));
  if(quickDockState.expanded==='true'&&!quickDockState.visible){
    await page.locator('#ts-cqd-toggle').click();
    await page.waitForTimeout(300);
  }
  if(quickDockState.expanded!=='true'||!quickDockState.visible){
    await page.locator('#ts-cqd-toggle').click();
    await page.waitForTimeout(300);
  }

  // Horizontal scrolling alone must not collect anything or alter the pending-count badge.
  const badgeBefore=await page.locator('#ts-cqd-badge').textContent();
  const scrollStates=[];
  for (const position of ['start','middle','end']) {
    await page.locator('#ts-cqd-row').evaluate((el,p)=>{el.scrollLeft=p==='start'?0:(p==='middle'?(el.scrollWidth-el.clientWidth)/2:el.scrollWidth);},position);
    await page.waitForTimeout(120);
    const badge=await page.locator('#ts-cqd-badge').textContent();
    scrollStates.push({position,badge,scrollLeft:await page.locator('#ts-cqd-row').evaluate(el=>el.scrollLeft)});
    assert.equal(badge,badgeBefore,'badge must remain unchanged while horizontally scrolling without collection: '+position);
  }
  log.push('DOCK_BADGE_SCROLL_STABILITY: '+JSON.stringify({before:badgeBefore,states:scrollStates,after:await page.locator('#ts-cqd-badge').textContent()}));

  // Every off-screen shortcut is scrolled into the clipped viewport, checked, and really clicked.
  await page.exposeFunction('__tdsDockTracePush', entry => {
    log.push('DOCK_TRACE_EVENT: ' + JSON.stringify(entry));
  });
  await page.evaluate(() => {
    window.__TDS_DOCK_TRACE__ = [];
    const pushTrace = (entry) => {
      if (window.__TDS_DOCK_TRACE__.length < 60) {
        window.__TDS_DOCK_TRACE__.push(entry);
        window.__tdsDockTracePush(entry).catch(error => {
          console.warn('DOCK_TRACE_PUSH_FAILED: ' + String(error));
        });
      }
    };
    const dock = document.getElementById('ts-citadel-quickdock');
    const toggle = document.getElementById('ts-cqd-toggle');
    document.addEventListener('pointerdown', (e) => {
      const el = e.target && e.target.nodeType === 1 ? e.target : null;
      pushTrace({
        kind: 'pointerdown',
        t: Math.round(performance.now()),
        scrollY: Math.round(window.scrollY),
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        insideDock: !!(dock && el && dock.contains(el)),
        tag: el ? el.tagName : null,
        id: el ? el.id : null,
        cls: el ? String(el.className || '').slice(0, 60) : null
      });
    }, true);
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        pushTrace({
          kind: 'mutation',
          t: Math.round(performance.now()),
          scrollY: Math.round(window.scrollY),
          target: m.target.id || m.target.tagName,
          attr: m.attributeName,
          oldVal: m.oldValue,
          newVal: m.target.getAttribute(m.attributeName),
          bodyActive: document.body.classList.contains('ts-citadel-quickdock-active')
        });
      }
    });
    if (dock) mo.observe(dock, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    if (toggle) mo.observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'], attributeOldValue: true });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  });

  shortcutDiagnosticsActive = true;
  page.on('framenavigated', f => { if (f === page.mainFrame()) log.push('NAVIGATED: ' + JSON.stringify({ t: Date.now(), url: f.url() })); });
  page.on('request', r => { if (r.isNavigationRequest()) log.push('NAV_REQUEST: ' + JSON.stringify({ t: Date.now(), url: r.url(), method: r.method(), resourceType: r.resourceType(), frameUrl: r.frame()?.url() })); });
  page.on('console', msg => { if (['error','warning'].includes(msg.type())) log.push('CONSOLE_' + msg.type().toUpperCase() + ': ' + msg.text()); });
  page.on('console', msg => { if (msg.type() === 'log') log.push('CONSOLE_LOG: ' + msg.text()); });
  page.on('pageerror', err => log.push('PAGEERROR: ' + String(err)));

  const shortcutClicks=[];
  const dockNavigationStart=log.length;
  const goldBeforeDockSweep=await page.evaluate(()=>Number(JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').resources?.gold)||0);
  for (const id of ['ts-cqd-collect','ts-cqd-queue','ts-cqd-speed','ts-cqd-recruit']) {
    const button=page.locator('#'+id);
    await page.locator('#ts-cqd-row').evaluate((row,buttonId)=>{
      const button=row.querySelector('#'+buttonId);
      if (!button) return;
      const target=button.offsetLeft-(row.clientWidth-button.offsetWidth)/2;
      row.scrollLeft=Math.max(0,Math.min(row.scrollWidth-row.clientWidth,target));
    },id);
    await page.waitForTimeout(120);
    const visible=await button.evaluate(el=>{
      const b=el.getBoundingClientRect(),r=document.querySelector('#ts-cqd-row').getBoundingClientRect(),p=document.querySelector('#ts-cqd-panel').getBoundingClientRect();
      const l=Math.max(b.left,r.left,p.left,0),rr=Math.min(b.right,r.right,p.right,innerWidth);
      const t=Math.max(b.top,r.top,p.top,0),bb=Math.min(b.bottom,r.bottom,p.bottom,innerHeight);
      return {visible:l<rr&&t<bb,fullyVisible:b.left>=l-0.5&&b.right<=rr+0.5&&b.top>=t-0.5&&b.bottom<=bb+0.5,rect:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},clip:{left:l,right:rr,top:t,bottom:bb}};
    });
    log.push('SHORTCUT_VISIBLE_BEFORE_CLICK: '+JSON.stringify({id,...visible}));
    assert.equal(visible.visible,true,'shortcut must be scrolled into visible clip before click: '+id);
    assert.equal(visible.fullyVisible,true,'shortcut label must not be clipped when scrolled into view: '+id);
    await button.click();
    shortcutClicks.push(id);
    await page.waitForTimeout(100);
    const scrollStability = await page.evaluate(async () => {
      const started = performance.now();
      let previous = window.scrollY;
      while (performance.now() - started < 800) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        await new Promise(resolve => setTimeout(resolve, 150));
        const current = window.scrollY;
        if (current === previous) return { stable: true, scrollY: Math.round(current), elapsedMs: Math.round(performance.now() - started) };
        previous = current;
      }
      return { stable: false, scrollY: Math.round(window.scrollY), elapsedMs: Math.round(performance.now() - started) };
    });
    log.push('DOCK_SCROLL_STABILITY: ' + JSON.stringify({id, ...scrollStability}));
    if(id==='ts-cqd-recruit') { await page.keyboard.press('Escape'); await page.waitForTimeout(100); }
  }
  log.push('DOCK_TRACE: ' + JSON.stringify(await page.evaluate(() => window.__TDS_DOCK_TRACE__ || [])));
  log.push('REAL_SHORTCUT_CLICKS: '+JSON.stringify(shortcutClicks));
  assert.deepEqual(shortcutClicks,['ts-cqd-collect','ts-cqd-queue','ts-cqd-speed','ts-cqd-recruit']);
  const dockSweepState=await page.evaluate(()=>({
    gold:Number(JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').resources?.gold)||0,
    collects:Number(JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').stats?.collects)||0,
    live:JSON.parse(localStorage.getItem('trono_citadel_live_v1')||'{}')
  }));
  const dockRootNavigations=log.slice(dockNavigationStart).filter(line=>
    (line.startsWith('NAV_REQUEST: ')||line.startsWith('NAVIGATED: '))&&line.includes(origin+'/')
  );
  log.push('DOCK_NAVIGATION_EVENTS: '+JSON.stringify(dockRootNavigations));
  log.push('DOCK_COLLECTION_RESULT: '+JSON.stringify({goldBefore:goldBeforeDockSweep,...dockSweepState}));
  assert.equal(dockRootNavigations.length,0,'dock shortcut loop must not navigate/reload the root page');
  assert(dockSweepState.gold>goldBeforeDockSweep,'ready gold collected from the dock should update the saved resource');
  assert(dockSweepState.collects>0,'ready gold collected from the dock should update collect stats');
  assert.equal(dockSweepState.live.seededGoldReady,0,'ready gold collection should clear the seeded pending amount');


  const tabClickResults = [];
  for (const tab of ['shop','castles','world','kingdom']) {
    await page.locator('.nav-btn[data-tab="'+tab+'"]').click();
    await page.waitForTimeout(180);
    tabClickResults.push({tab, active: await page.locator('#tab-'+tab).evaluate(el=>el.classList.contains('active'))});
  }
  log.push('REAL_NAV_CLICKS: '+JSON.stringify(tabClickResults));
  assert(tabClickResults.every(r=>r.active),'real taps on Loja, Castelos, Mundo, Reino must activate their tab');

  await page.locator('.nav-btn[data-tab="world"]').click();
  await page.waitForFunction(() => window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.getMarchSkinRenderInfo && document.getElementById('tab-world')?.classList.contains('active'), null, {timeout:10000});
  await page.evaluate(() => window.TDS_WORLD_EXP.open());
  await page.waitForFunction(() => {
    const info=window.TDS_WORLD_EXP.getWorldSpritesInfo();
    return info.ready.includes('castle_skin_fortaleza_real') && info.ready.includes('castle_skin_bastilha_glacial');
  }, null, {timeout:15000});
  const marchSkinAudit = await page.evaluate(() => {
    const exp=window.TDS_WORLD_EXP, spot=exp.getSpots().find(item=>item.kind==='resource');
    if(!spot) return {error:'resource spot unavailable'};
    const troops={infantry:1,archers:0,cavalry:0};
    const save=JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}');
    save.equippedMarch='marcha-real'; localStorage.setItem('trono_de_sangue_v2',JSON.stringify(save));
    const royal=exp.previewMarchStats(troops,[],spot);
    save.equippedMarch='marcha-glacial'; localStorage.setItem('trono_de_sangue_v2',JSON.stringify(save));
    window.dispatchEvent(new CustomEvent('tds-march-changed',{detail:{marchId:'marcha-glacial'}}));
    const glacial=exp.previewMarchStats(troops,[],spot);
    const state=exp.getState(); state.marches=[];
    const dispatched=exp.dispatchGather(spot.id,troops,[]);
    const march=state.marches.find(item=>item.spotId===spot.id);
    return {spotId:spot.id,royalSpeed:royal.speedMult,glacialSpeed:glacial.speedMult,royalTravelMs:royal.travelMs,glacialTravelMs:glacial.travelMs,dispatched,marchSkinId:march?.marchSkinId,marchSpeed:march?.speedMult,actualTravelMs:march?.arriveAt-march?.startedAt,info:exp.getMarchSkinRenderInfo(march?.id),width:document.documentElement.scrollWidth};
  });
  assert.equal(marchSkinAudit.error,undefined,'world map must expose a resource target for the march test');
  assert.equal(marchSkinAudit.dispatched,true,'real map dispatch must accept the selected march');
  assert.equal(marchSkinAudit.marchSkinId,'marcha-glacial','dispatched march must snapshot the equipped Glacial skin');
  assert(Math.abs(marchSkinAudit.glacialSpeed/marchSkinAudit.royalSpeed-(1.05/1.02))<0.0001,'Glacial skin must apply its +5% speed multiplier against the Real March +2% baseline');
  assert.equal(marchSkinAudit.marchSpeed,marchSkinAudit.glacialSpeed,'dispatched march must persist the boosted speed multiplier');
  assert.equal(marchSkinAudit.actualTravelMs,marchSkinAudit.glacialTravelMs,'dispatch arrival timestamp must use the boosted travel-time calculation');
  assert(marchSkinAudit.glacialTravelMs<=marchSkinAudit.royalTravelMs,'Glacial skin must not increase real travel time');
  assert.equal(marchSkinAudit.info.spriteKey,'castle_skin_bastilha_glacial','map march must resolve the Glacial visual sprite');
  assert.equal(marchSkinAudit.info.spriteReady,true,'Glacial visual sprite must be loaded');
  await page.waitForFunction(() => window.TDS_WORLD_EXP.getMarchSkinRenderInfo()?.lastDraw?.marchSkinId==='marcha-glacial' && window.TDS_WORLD_EXP.getMarchSkinRenderInfo()?.lastDraw?.spriteReady===true, null, {timeout:5000});
  assert.equal(marchSkinAudit.width,390,'equipped march rendering must preserve the 390px mobile layout');
  const embersMapAudit=await page.evaluate(()=>{const exp=window.TDS_WORLD_EXP,spot=exp.getSpots().find(item=>item.kind==='resource'),troops={infantry:1,archers:0,cavalry:0},key='trono_de_sangue_v2',save=JSON.parse(localStorage.getItem(key)||'{}');save.equippedMarch='marcha-real';localStorage.setItem(key,JSON.stringify(save));window.dispatchEvent(new CustomEvent('tds-march-changed',{detail:{marchId:'marcha-real'}}));const royal=exp.previewMarchStats(troops,[],spot);save.equippedMarch='marcha-brasas';localStorage.setItem(key,JSON.stringify(save));window.dispatchEvent(new CustomEvent('tds-march-changed',{detail:{marchId:'marcha-brasas'}}));const stats=exp.previewMarchStats(troops,[],spot);const state=exp.getState();state.marches=[];exp.dispatchGather(spot.id,troops,[]);const march=state.marches.find(item=>item.spotId===spot.id);const info=exp.getMarchSkinRenderInfo(march?.id);return {speedRatio:stats.speedMult/royal.speedMult,skinSpeedMult:info?.skinSpeedMult,spriteKey:info?.spriteKey,spriteReady:info?.spriteReady};});
  assert(Math.abs(embersMapAudit.speedRatio-(1.07/1.02))<0.0001,'Marcha das Brasas must apply its +7% speed multiplier relative to the +2% Real baseline');
  assert.equal(embersMapAudit.skinSpeedMult,1.07,'Marcha das Brasas map render diagnostics must report +7% speed');
  assert.equal(embersMapAudit.spriteKey,'castle_skin_marcha_brasas','Marcha das Brasas must resolve its ember/fire map visual');
  assert.equal(embersMapAudit.spriteReady,true,'Marcha das Brasas fire visual sprite must be loaded');
  // Restore the catalog's default equipped Marcha Real; this audit must not leak Glacial state into later UI checks.
  await page.evaluate(() => { const key='trono_de_sangue_v2',save=JSON.parse(localStorage.getItem(key)||'{}'); save.equippedMarch='marcha-real'; localStorage.setItem(key,JSON.stringify(save)); window.dispatchEvent(new CustomEvent('tds-march-changed',{detail:{marchId:'marcha-real'}})); });
  log.push('WORLD_MARCH_SKIN_390x844: '+JSON.stringify(marchSkinAudit));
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
  await page.locator('[data-ssr-open]').click();
  const ssrInitial = await page.evaluate(() => ({
    visible: !document.querySelector('#ts-ssr-overlay')?.hidden,
    rarity: document.querySelector('.ssr-rarity')?.innerText.replace(/\s+/g,' ').trim(),
    title: document.querySelector('#ssr-title')?.textContent,
    passive: document.querySelector('.ssr-passive')?.innerText.replace(/\s+/g,' ').trim(),
    rewards: [...document.querySelectorAll('.ssr-rewards small')].map(el=>el.textContent),
    limit: document.querySelector('[data-ssr-limit]')?.textContent,
    width: document.documentElement.scrollWidth,
    modalWidth: Math.round(document.querySelector('.ssr-modal')?.getBoundingClientRect().width || 0)
  }));
  log.push('SSR_PACKAGE_INITIAL_390x844: '+JSON.stringify(ssrInitial));
  assert.equal(ssrInitial.visible,true,'SSR package modal must open');
  assert.match(ssrInitial.rarity,/SSR.*LENDÁRIO/,'SSR/Lendário rarity must be visible');
  assert.match(ssrInitial.title,/Pacote SSR Celestial/,'SSR offer title must render');
  assert.match(ssrInitial.passive,/\+25% de produção global/,'SSR passive bonus must be explained');
  assert.deepEqual(ssrInitial.rewards,['Skin desbloqueada','Ouro bônus','Selo lendário'],'SSR reward strip must list all package contents');
  assert.match(ssrInitial.limit,/Limite Vitalício: 1/,'SSR package must display lifetime limit one');
  assert.equal(ssrInitial.width,390,'SSR modal must not cause horizontal overflow at 390px');
  assert(ssrInitial.modalWidth<=362,'SSR modal must fit within mobile viewport gutters');
  await page.locator('[data-ssr-buy]').click();
  assert.match(await page.locator('[data-ssr-feedback]').textContent(),/Ouro insuficiente/,'SSR purchase with insufficient Gold must show clear feedback');
  assert.equal(await page.locator('#ts-ssr-overlay').evaluate(el=>el.hidden),false,'insufficient Gold feedback must not close the modal');
  await page.evaluate(()=>window.TDS_GAME.addGold(1000));
  const ssrGoldBefore=await page.evaluate(()=>window.TDS_GAME.getGold());
  await page.locator('[data-ssr-buy]').click();
  const ssrPurchased=await page.evaluate(()=>({
    gold:window.TDS_GAME.getGold(),
    save:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}'),
    pack:JSON.parse(localStorage.getItem('trono_ssr_pack_v1')||'{}'),
    feedback:document.querySelector('[data-ssr-feedback]')?.textContent
  }));
  assert.equal(ssrPurchased.gold,ssrGoldBefore-400,'SSR purchase must charge 900 Gold and grant the included 500 Gold bonus');
  assert(ssrPurchased.save.unlockedCastles?.includes('palacio-celestial'),'SSR purchase must unlock the Celestial Palace skin');
  assert.equal(ssrPurchased.save.equippedCastle,'palacio-celestial','SSR purchase must equip the unlocked skin');
  assert.equal(ssrPurchased.save.ssrPackRedeemed,true,'SSR lifetime redemption must persist in the game save');
  assert.equal(ssrPurchased.pack.redeemed,true,'SSR lifetime redemption marker must persist independently');
  assert.match(ssrPurchased.feedback,/Pacote SSR resgatado/,'successful SSR purchase must confirm redemption');
  assert.equal(await page.locator('[data-ssr-buy]').isDisabled(),false,'redeemed SSR pack must remain available for equipping without repurchase');
  assert.match(await page.locator('[data-ssr-buy]').textContent(),/EQUIPAR.*RESGATADO/,'redeemed SSR pack must expose Equipar instead of a second purchase');
  assert.match(await page.locator('[data-ssr-limit]').textContent(),/1\/1/,'redeemed SSR pack must show lifetime limit consumed');
  await page.locator('[data-ssr-close]').click();
  assert.equal(await page.locator('#ts-ssr-overlay').evaluate(el=>el.hidden),true,'closing SSR modal must hide its overlay');
  assert.equal(await page.locator('#ts-ssr-overlay').evaluate(el=>getComputedStyle(el).pointerEvents==='none'||el.hidden),true,'closed SSR overlay must not intercept pointer events');
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(250);
  await page.locator('.nav-btn[data-tab="castles"]').click();
  await page.locator('[data-ssr-open]').click();
  assert.equal(await page.locator('[data-ssr-buy]').isDisabled(),false,'a redeemed SSR offer must remain available as Equipar after reload');
  assert.match(await page.locator('[data-ssr-buy]').textContent(),/EQUIPAR.*RESGATADO/,'redeemed SSR offer must expose its lifetime reward as Equipar');
  assert.equal(await page.locator('#ts-ssr-overlay').evaluate(el=>el.hidden),false,'SSR offer can be reopened after reload without a stuck overlay');
  const ssrCountdown=await page.locator('[data-ssr-countdown]').textContent();
  assert.match(ssrCountdown,/^Termina em \d{2}:\d{2}:\d{2}$/,'SSR modal must show a live countdown at 390x844');
  await page.evaluate(()=>{document.querySelector('[data-ssr-feedback]').textContent='Aviso de compra anterior';const state=JSON.parse(localStorage.getItem('trono_ssr_rotation_v1')||'{}');state.expiresAt=Date.now()-1000;localStorage.setItem('trono_ssr_rotation_v1',JSON.stringify(state));window.TDS_SSR_PACK.render();});
  const ssrRotated=await page.evaluate(()=>({id:document.querySelector('#ts-ssr-overlay')?.dataset.ssrPackId,title:document.querySelector('#ssr-title')?.textContent,limit:document.querySelector('[data-ssr-limit]')?.textContent,countdown:document.querySelector('[data-ssr-countdown]')?.textContent,feedback:document.querySelector('[data-ssr-feedback]')?.textContent,rotation:JSON.parse(localStorage.getItem('trono_ssr_rotation_v1')||'{}')}));
  assert.equal(ssrRotated.id,'brasas','expired SSR offer must rotate to the next package');
  assert.match(ssrRotated.title,/Brasas/,'next SSR package title must update after rotation');
  assert.match(ssrRotated.countdown,/^Termina em \d{2}:\d{2}:\d{2}$/,'rotated SSR package must restart its countdown');
  assert.equal(ssrRotated.feedback,'','offer rotation must clear the previous purchase feedback');
  assert(ssrRotated.rotation.expiresAt>Date.now(),'new SSR expiration timestamp must persist in localStorage');
  assert.match(ssrRotated.limit,/Limite Vitalício: 1/,'a different package must retain its own lifetime limit');
  await page.evaluate(()=>window.TDS_GAME.addGold(1000));
  await page.locator('[data-ssr-buy]').click();
  const brasasRedeemed=await page.evaluate(()=>JSON.parse(localStorage.getItem('trono_ssr_pack_v1')||'{}').redeemedPacks?.brasas===true);
  assert.equal(brasasRedeemed,true,'Brasas package redemption must persist independently');
  assert.match(await page.locator('[data-ssr-buy]').textContent(),/EQUIPAR.*RESGATADO/,'purchased Brasas package must switch to Equipar');
  await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('trono_ssr_rotation_v1')||'{}');state.expiresAt=Date.now()-1000;localStorage.setItem('trono_ssr_rotation_v1',JSON.stringify(state));window.TDS_SSR_PACK.render();});
  assert.equal(await page.locator('#ts-ssr-overlay').getAttribute('data-ssr-pack-id'),'glacial','rotation must advance from Brasas to Glacial');
  await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('trono_ssr_rotation_v1')||'{}');state.expiresAt=Date.now()-1000;localStorage.setItem('trono_ssr_rotation_v1',JSON.stringify(state));window.TDS_SSR_PACK.render();});
  assert.equal(await page.locator('#ts-ssr-overlay').getAttribute('data-ssr-pack-id'),'celestial','rotation must wrap back to Celestial');
  assert.match(await page.locator('[data-ssr-buy]').textContent(),/EQUIPAR.*RESGATADO/,'returning to a redeemed package must preserve its lifetime ownership');
  await page.evaluate(()=>{document.querySelector('[data-ssr-feedback]').textContent='Aviso para limpar ao trocar de aba';});
  await page.locator('.nav-btn[data-tab="citadel"]').click();
  assert.equal(await page.locator('[data-ssr-feedback]').textContent(),'','switching tabs must clear SSR purchase feedback');
  assert.equal(await page.locator('#ts-ssr-overlay').evaluate(el=>el.hidden),true,'switching tabs must close the SSR overlay');
  log.push('SSR_PACKAGE_PURCHASE_PERSISTENCE_OVERLAY: PASS');

  await page.locator('.nav-btn[data-tab="castles"]').click();
  await page.waitForTimeout(180);
  const otherTab = await page.evaluate(()=>({quickDock:getComputedStyle(document.querySelector('#ts-citadel-quickdock')).display,globalDock:getComputedStyle(document.querySelector('#ts-bottom-dock')).display,crParent:document.getElementById('ts-cr-btn')?.parentElement?.id,tabActive:document.getElementById('tab-castles')?.classList.contains('active'),citadelActive:document.getElementById('tab-citadel')?.classList.contains('active'),bodyQuickDockClass:document.body.classList.contains('ts-citadel-quickdock-active'),activeNavTabs:[...document.querySelectorAll('.nav-btn.active')].map(b=>b.getAttribute('data-tab'))}));
  log.push('OTHER_TAB: '+JSON.stringify(otherTab));
  assert.equal(otherTab.quickDock,'none','quick dock should be hidden outside Citadel');
  assert.notEqual(otherTab.globalDock,'none','global shortcuts dock should return outside Citadel');
  assert.equal(otherTab.tabActive,true);
  if(await page.locator('#tdso-overlay').evaluate(el=>el.classList.contains('open'))) { await page.locator('#tdso-close').click(); await page.waitForFunction(()=>!document.querySelector('#tdso-overlay')?.classList.contains('open'),{timeout:3000}); }
  await page.locator('[data-skin-tab="marches"]').click();
  await page.waitForTimeout(120);
  const marchesInitial=await page.evaluate(()=>{const grid=document.querySelector('#skin-grid'),tiles=[...grid.querySelectorAll('[data-march-select]')],showcase=document.querySelector('.skin-showcase'),names=tiles.map(tile=>tile.innerText.replace(/[✓🔒]/g,'').replace(/\s+/g,' ').trim()),rects=tiles.map(tile=>{const r=tile.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};});return {names,rects,gridScrollWidth:grid.scrollWidth,gridClientWidth:grid.clientWidth,showcaseScrollWidth:showcase.scrollWidth,showcaseClientWidth:showcase.clientWidth,obtainHidden:document.querySelector('[data-skin-obtain]').hidden,equipText:document.querySelector('[data-skin-equip]').textContent};});
  log.push('MARCHES_CATALOG_390x844: '+JSON.stringify(marchesInitial));
  assert.deepEqual(marchesInitial.names,['Marcha Real Permanente','Marcha Glacial 110 Ouro','Marcha das Brasas 150 Ouro'],'Marchas must render all three catalog cards');
  assert(marchesInitial.rects.every(r=>r.left>=0&&r.right<=390&&r.bottom>r.top),'Marchas cards must stay inside the 390px mobile viewport');
  assert(marchesInitial.gridScrollWidth<=marchesInitial.gridClientWidth+1&&marchesInitial.showcaseScrollWidth<=marchesInitial.showcaseClientWidth+1,'Marchas catalog must not create horizontal layout overflow');
  assert.equal(marchesInitial.obtainHidden,true,'owned default Marcha Real must not show Obtain');
  assert.equal(marchesInitial.equipText,'Equipado','equipped Marcha Real must use the Equipado state');
  await page.locator('[data-march-select="marcha-glacial"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').textContent(),'Comprar por 110 Ouro','Marcha Glacial must display its Gold purchase price');
  await page.evaluate(()=>{const key='trono_de_sangue_v2',save=JSON.parse(localStorage.getItem(key)||'{}');save.resources.gold=50;localStorage.setItem(key,JSON.stringify(save));window.TDS_GAME.syncFromSave();});
  await page.locator('[data-skin-obtain]').click();
  const marchInsufficient=await page.evaluate(()=>({gold:window.TDS_GAME.getGold(),owned:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').unlockedMarches||['marcha-real'],feedback:document.querySelector('[data-skin-purchase-feedback]')?.textContent.replace(/\s+/g,' ').trim(),width:document.documentElement.scrollWidth}));
  assert.equal(marchInsufficient.gold,50,'insufficient Marcha Glacial purchase must not spend Gold');
  assert.deepEqual(marchInsufficient.owned,['marcha-real'],'insufficient Gold must not unlock Marcha Glacial');
  assert.match(marchInsufficient.feedback,/Ouro insuficiente/,'insufficient Gold must show clear feedback');
  assert.equal(marchInsufficient.width,390,'purchase feedback must not cause mobile horizontal overflow');
  await page.evaluate(()=>window.TDS_GAME.addGold(172));
  const marchGoldBefore=await page.evaluate(()=>window.TDS_GAME.getGold());
  await page.locator('[data-skin-obtain]').click();
  const marchPurchased=await page.evaluate(()=>({gold:window.TDS_GAME.getGold(),owned:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').unlockedMarches,feedback:document.querySelector('[data-skin-purchase-feedback]')?.textContent.replace(/\s+/g,' ').trim()}));
  assert.equal(marchPurchased.gold,marchGoldBefore-110,'Marcha Glacial purchase must deduct exactly 110 Gold');
  assert(marchPurchased.owned.includes('marcha-glacial'),'Marcha Glacial purchase must persist ownership');
  assert.match(marchPurchased.feedback,/Compra concluída/,'successful Marcha Glacial purchase must confirm unlock');
  const glacialActions=await page.evaluate(()=>({obtainHidden:document.querySelector('[data-skin-obtain]').hidden,equipHidden:document.querySelector('[data-skin-equip]').hidden,bonus:document.querySelector('#skin-bonus-text').textContent}));
  assert.deepEqual(glacialActions,{obtainHidden:true,equipHidden:false,bonus:'+5% velocidade de marcha'},'purchased Marcha Glacial should hide purchase and expose Equipar with its march bonus');
  await page.locator('[data-skin-owned]').check();
  const ownedFilter=await page.locator('#skin-grid [data-march-select]').evaluateAll(tiles=>tiles.map(tile=>tile.dataset.marchSelect));
  assert.deepEqual(ownedFilter,['marcha-real','marcha-glacial'],'Mostrar Possuídos Apenas must include both owned Marchas after purchase');
  await page.locator('[data-skin-owned]').uncheck();
  await page.evaluate(()=>window.TDS_GAME.addGold(150));
  await page.locator('[data-march-select="marcha-brasas"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').textContent(),'Comprar por 150 Ouro','Marcha das Brasas must display its Gold purchase price');
  const embersGoldBefore=await page.evaluate(()=>window.TDS_GAME.getGold());
  await page.locator('[data-skin-obtain]').click();
  const embersPurchased=await page.evaluate(()=>({gold:window.TDS_GAME.getGold(),owned:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').unlockedMarches,feedback:document.querySelector('[data-skin-purchase-feedback]')?.textContent.replace(/\s+/g,' ').trim()}));
  assert.equal(embersPurchased.gold,embersGoldBefore-150,'Marcha das Brasas purchase must deduct exactly 150 Gold');
  assert(embersPurchased.owned.includes('marcha-brasas'),'Marcha das Brasas purchase must persist ownership');
  assert.match(embersPurchased.feedback,/Compra concluída/,'Marcha das Brasas purchase must confirm unlock');
  assert.equal(await page.locator('[data-skin-equip]').textContent(),'Equipar','purchased Marcha das Brasas must expose Equipar');
  await page.locator('[data-skin-equip]').click();
  const equippedEmbers=await page.evaluate(()=>JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').equippedMarch);
  assert.equal(equippedEmbers,'marcha-brasas','Marcha das Brasas Equipar must persist equippedMarch');
  await page.locator('[data-skin-owned]').check();
  const ownedMarchesAfterEmbers=await page.locator('#skin-grid [data-march-select]').evaluateAll(tiles=>tiles.map(tile=>tile.dataset.marchSelect));
  assert(ownedMarchesAfterEmbers.includes('marcha-brasas'),'Mostrar Possuídos Apenas must include purchased Marcha das Brasas');
  await page.locator('[data-skin-owned]').uncheck();

  await page.evaluate(()=>document.querySelector('#tdso-fab')?.click());
  await page.waitForSelector('#tdso-chat-box',{timeout:5000});
  assert.equal(await page.locator('#tdso-overlay').evaluate(el=>el.classList.contains('open')),true,'opening chat should show its overlay');
  await page.locator('#tdso-close').click();
  await page.waitForFunction(()=>!document.querySelector('#tdso-overlay')?.classList.contains('open'),{timeout:3000});
  await page.locator('[data-skin-tab="chat"]').click();
  await page.waitForTimeout(80);
  const chatInitial=await page.evaluate(()=>{const grid=document.querySelector('#skin-grid'),tiles=[...grid.querySelectorAll('[data-chat-select]')],showcase=document.querySelector('.skin-showcase'),names=tiles.map(tile=>tile.innerText.replace(/[✓🔒]/g,'').replace(/\s+/g,' ').trim()),rects=tiles.map(tile=>{const r=tile.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};});return {names,rects,gridScrollWidth:grid.scrollWidth,gridClientWidth:grid.clientWidth,showcaseScrollWidth:showcase.scrollWidth,showcaseClientWidth:showcase.clientWidth,obtainHidden:document.querySelector('[data-skin-obtain]').hidden,equipText:document.querySelector('[data-skin-equip]').textContent};});
  log.push('CHAT_BACKGROUNDS_390x844: '+JSON.stringify(chatInitial));
  assert.deepEqual(chatInitial.names,['Pergaminho Real Permanente','Salão Glacial 110 Ouro','Forja Carmesim 150 Ouro'],'Fundo do Chat must render all three catalog cards');
  assert(chatInitial.rects.every(r=>r.left>=0&&r.right<=390&&r.bottom>r.top),'Fundo do Chat cards must stay inside the 390px mobile viewport');
  assert(chatInitial.gridScrollWidth<=chatInitial.gridClientWidth+1&&chatInitial.showcaseScrollWidth<=chatInitial.showcaseClientWidth+1,'Fundo do Chat catalog must not create horizontal layout overflow');
  assert.equal(chatInitial.obtainHidden,true,'owned Pergaminho Real must not show Obtain');
  assert.equal(chatInitial.equipText,'Equipado','equipped Pergaminho Real must use the Equipado state');
  await page.locator('[data-chat-select="salao-glacial"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').textContent(),'Comprar por 110 Ouro','Salão Glacial must display its Gold purchase price');
  const chatGoldBefore=await page.evaluate(()=>window.TDS_GAME.getGold());
  await page.locator('[data-skin-obtain]').click();
  const chatPurchased=await page.evaluate(()=>({gold:window.TDS_GAME.getGold(),owned:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').unlockedChatBackgrounds,feedback:document.querySelector('[data-skin-purchase-feedback]')?.textContent.replace(/\s+/g,' ').trim()}));
  assert.equal(chatPurchased.gold,chatGoldBefore-110,'Salão Glacial purchase must deduct exactly 110 Gold');
  assert(chatPurchased.owned.includes('salao-glacial'),'Salão Glacial purchase must persist ownership');
  assert.match(chatPurchased.feedback,/Compra concluída/,'successful Salão Glacial purchase must confirm unlock');
  await page.evaluate(()=>window.TDS_GAME.addGold(150));
  await page.locator('[data-chat-select="forja-carmesim"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').textContent(),'Comprar por 150 Ouro','Forja Carmesim must display its Gold purchase price');
  const forjaGoldBefore=await page.evaluate(()=>window.TDS_GAME.getGold());
  await page.locator('[data-skin-obtain]').click();
  const forjaPurchased=await page.evaluate(()=>({gold:window.TDS_GAME.getGold(),owned:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').unlockedChatBackgrounds,feedback:document.querySelector('[data-skin-purchase-feedback]')?.textContent.replace(/\s+/g,' ').trim()}));
  assert.equal(forjaPurchased.gold,forjaGoldBefore-150,'Forja Carmesim purchase must deduct exactly 150 Gold');
  assert(forjaPurchased.owned.includes('forja-carmesim'),'Forja Carmesim purchase must persist ownership');
  assert.match(forjaPurchased.feedback,/Compra concluída/,'Forja Carmesim purchase must confirm unlock');
  assert.equal(await page.locator('[data-skin-equip]').textContent(),'Equipar','purchased Forja Carmesim must expose Equipar');
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(250);
  await page.locator('.nav-btn[data-tab="castles"]').click();
  await page.locator('[data-skin-tab="marches"]').click();
  await page.locator('[data-march-select="marcha-glacial"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').isHidden(),true,'persisted Marcha Glacial ownership must hide purchase after reload');
  assert.equal(await page.locator('[data-skin-equip]').textContent(),'Equipar','persisted Marcha Glacial ownership must expose Equipar after reload');
  await page.locator('[data-skin-tab="chat"]').click();
  await page.locator('[data-chat-select="salao-glacial"]').click();
  assert.equal(await page.locator('[data-skin-obtain]').isHidden(),true,'persisted Salão Glacial ownership must hide purchase after reload');
  assert.equal(await page.locator('[data-skin-equip]').textContent(),'Equipar','persisted Salão Glacial ownership must expose Equipar after reload');
  assert.equal(await page.locator('[data-skin-obtain]').isHidden(),true,'unlocked Salão Glacial must hide Obtain');
  assert.equal(await page.locator('[data-skin-equip]').isVisible(),true,'unlocked Salão Glacial must expose Equipar');
  assert.equal(await page.locator('[data-skin-equip]').textContent(),'Equipar','unlocked Salão Glacial must show the Equipar action');
  await page.locator('[data-skin-equip]').click();
  const savedGlacial=await page.evaluate(()=>JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').equippedChatBackground);
  assert.equal(savedGlacial,'salao-glacial','Equipar must immediately persist equippedChatBackground');
  await page.locator('#tdso-fab').click();
  await page.waitForSelector('#tdso-chat-box',{timeout:5000});
  await page.waitForFunction(()=>document.querySelector('#tdso-chat-box')?.dataset.chatBackground==='salao-glacial'&&document.querySelector('#tdso-chat-box')?.classList.contains('tdso-chat-theme-salao-glacial'),{timeout:3000});
  const glacialChat=await page.evaluate(()=>({saved:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').equippedChatBackground,theme:document.querySelector('#tdso-chat-box')?.dataset.chatBackground,chatClass:document.querySelector('#tdso-chat-box')?.classList.contains('tdso-chat-theme-salao-glacial')}));
  assert.deepEqual(glacialChat,{saved:'salao-glacial',theme:'salao-glacial',chatClass:true},'equipping Salão Glacial must persist and apply the icy chat panel background');
  await page.locator('#tdso-close').click();
  await page.waitForFunction(()=>!document.querySelector('#tdso-overlay')?.classList.contains('open'),{timeout:3000});
  await page.locator('[data-chat-select="forja-carmesim"]').click();
  await page.locator('[data-skin-equip]').click();
  await page.locator('#tdso-fab').click();
  await page.waitForSelector('#tdso-chat-box',{timeout:5000});
  await page.waitForFunction(()=>document.querySelector('#tdso-chat-box')?.dataset.chatBackground==='forja-carmesim'&&document.querySelector('#tdso-chat-box')?.classList.contains('tdso-chat-theme-forja-carmesim'),{timeout:3000});
  const forjaTheme=await page.evaluate(()=>({saved:JSON.parse(localStorage.getItem('trono_de_sangue_v2')||'{}').equippedChatBackground,theme:document.querySelector('#tdso-chat-box')?.dataset.chatBackground,chatClass:document.querySelector('#tdso-chat-box')?.classList.contains('tdso-chat-theme-forja-carmesim')}));
  assert.deepEqual(forjaTheme,{saved:'forja-carmesim',theme:'forja-carmesim',chatClass:true},'equipping Forja Carmesim must persist and apply the dark ember-red chat theme');
  // Fecha explicitamente pelo botão do próprio overlay e aguarda o fim da interceptação de pointer events.
  await page.locator('#tdso-close').click();
  await page.waitForFunction(()=>!document.querySelector('#tdso-overlay')?.classList.contains('open'),{timeout:3000});
  await page.locator('[data-skin-owned]').check();
  const ownedChat=await page.locator('#skin-grid [data-chat-select]').evaluateAll(tiles=>tiles.map(tile=>tile.dataset.chatSelect));
  assert.deepEqual(ownedChat,['pergaminho-real','salao-glacial','forja-carmesim'],'Mostrar Possuídos Apenas must filter chat backgrounds to all owned items');
  await page.locator('[data-skin-owned]').uncheck();
  assert.equal(await page.locator('#tdso-overlay').evaluate(el=>el.classList.contains('open')),false,'chat overlay must be closed before continuing mobile clicks');

  await page.locator('.nav-btn[data-tab="citadel"]').click();
  await page.waitForTimeout(100);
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
  const foodBeforeReload=Number((await page.locator('#res-food').textContent()).replace(/\./g,''));
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(2300);
  const cachedReload = await page.evaluate(()=>({dock:!!document.querySelector('#ts-cqd-toggle'),top:!!document.querySelector('#ts-hud-top-bar #tdso-fab'),resources:document.querySelector('#res-food')?.textContent,sw:!!navigator.serviceWorker.controller}));
  log.push('SERVICE_WORKER_RELOAD: '+JSON.stringify({...cachedReload,foodBeforeReload}));
  assert(cachedReload.dock && cachedReload.top,'HUD/dock should survive a service-worker-controlled reload');
  const reloadFood=Number((cachedReload.resources||'').replace(/\./g,''));
  assert(reloadFood>=foodBeforeReload && reloadFood<1400,'save remains loaded after reload and normal production continues');

  log.push('CONSOLE_ERROR_COUNT: '+log.filter(s=>s.startsWith('CONSOLE_ERROR:')||s.startsWith('PAGE_ERROR:')||s.startsWith('PAGEERROR:')||s.startsWith('HTTP_')||s.startsWith('REQUEST_FAILED:')).length);
  assert.equal(log.filter(s=>s.startsWith('CONSOLE_ERROR:')||s.startsWith('PAGE_ERROR:')||s.startsWith('PAGEERROR:')||s.startsWith('HTTP_')||s.startsWith('REQUEST_FAILED:')).length,0,'browser console/page/network errors must be zero');
  log.push('RESULT: PASS — mobile 390x844 startup, save hydration, HUD bars, quick dock interaction, other-tab behavior, service worker reload, zero console/network errors.');
} catch (err) {
  if (page) {
    try { log.push('DOCK_TRACE: ' + JSON.stringify(await page.evaluate(() => window.__TDS_DOCK_TRACE__ || []))); }
    catch (traceErr) { log.push('DOCK_TRACE_UNAVAILABLE: ' + traceErr.message); }
  }
  log.push('RESULT: FAIL — '+(err.stack||err.message));
  throw err;
} finally {
  fs.writeFileSync(path.join(root,'tests','citadel-mobile-console.log'),log.join('\n')+'\n');
  if(browser) await browser.close();
  server.close();
  console.log(log.join('\n'));
}
