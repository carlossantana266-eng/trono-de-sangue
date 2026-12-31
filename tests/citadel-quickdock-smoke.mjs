import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');
const game = fs.readFileSync('game.js', 'utf8');
const extras = fs.readFileSync('extras.js', 'utf8');
const guards = fs.readFileSync('citadel-3d.js', 'utf8');
const hud = fs.readFileSync('ui-hud-layout.js', 'utf8');
const dock = fs.readFileSync('citadel-quick-dock.js', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const heroes = fs.readFileSync('heroes-gacha.js', 'utf8');

assert.match(html, /citadel-quick-dock\.js\?v=45/);
assert.match(html, /extras\.js\?v=45/);
assert.match(html, /style\.css\?v=45/);
assert.match(html, /game\.js\?v=45/);
assert.match(html, /citadel-systems\.js\?v=45/);
assert.match(html, /heroes-gacha\.js\?v=45/);
assert.match(html, /world-expeditions\.js\?v=45/);
assert.match(html, /castle-skins\.js\?v=45/);
assert.doesNotMatch(html, /class="quick-actions"[\s\S]*?data-collect="(?:food|wood|stone|iron)"/);
assert.match(dock, /🌾 Colher tudo[\s\S]*?Fila ativa|🌾 Colher tudo/);
assert.match(dock, /ts-cqd-queue/);
assert.match(dock, /openBuildSpeedups/);
assert.match(dock, /openRecruitment/);
assert.ok(dock.includes('data-cl-building="fazenda"'));
assert.ok(dock.includes('data-cl-building="moeda"'));
assert.ok(!dock.includes('data-cl-building="quartel"'));
assert.deepEqual(
  ['ts-cr-btn', 'ts-rx-btn', 'ts-extras-dock', 'ts-sv-btn'].filter((id) => dock.includes(id)).length,
  4
);

assert.match(css, /#ts-cqd-row\s*\{[\s\S]*?display:\s*flex/);
assert.match(css, /#ts-citadel-quickdock\s*\{[\s\S]*?flex-direction:\s*row/);
assert.match(css, /#ts-cqd-panel\s*\{\s*flex:\s*0 1 0/);
assert.ok(css.includes('#ts-citadel-quickdock { display: none; }'));
assert.match(css, /#ts-citadel-quickdock\s*\{[\s\S]*?display:\s*none;/);
assert.ok(css.includes('body.ts-citadel-quickdock-active #ts-citadel-quickdock { display: flex !important; }'));
assert.match(css, /flex-direction:\s*row/);
assert.match(css, /overflow-x:\s*auto/);
assert.match(css, /white-space:\s*nowrap/);
assert.match(css, /-webkit-overflow-scrolling:\s*touch/);
assert.match(css, /#ts-cqd-panel\s*\{[\s\S]*?max-height:\s*0/);
assert.match(css, /position:\s*relative/);
assert.match(css, /@media\s*\(max-width:\s*480px\)[\s\S]*?#ts-citadel-quickdock\s*\{\s*flex-direction:\s*column/);
assert.match(css, /#ts-citadel-quickdock\.is-expanded #ts-cqd-panel\s*\{[\s\S]*?width:\s*100%/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);

assert.match(extras, /function adoptDockButtons\(\)[\s\S]*?if \(document\.body && document\.body\.classList\.contains\('ts-citadel-quickdock-active'\)\) return;/);
assert.match(game, /function cloneDefaultState\(\)[\s\S]*?JSON\.parse\(JSON\.stringify\(DEFAULT_STATE\)\)/);
assert.ok(game.includes('...cloneDefaultState(),'));
assert.match(game, /Math\.max\(18, Math\.min\(25, Math\.round\(fx\.h \* 0\.047\)\)\)/);
assert.match(game, /Patrulhas percorrem waypoints no centro dos corredores do pátio/);
assert.doesNotMatch(game, /drawCitadelGuard2D\s*\(/);
assert.match(game, /drawHeroEntity\(ctx, guard\.heroId \|\| 'aldric', 'walk'/);
assert.match(game, /surface: 'dirt-road'/);
assert.match(game, /const flip = \(dir < 0 \? -1 : 1\)/);
assert.match(game, /ctx\.scale\(-1, 1\)/);
assert.match(game, /guards:\s*\[/);
assert.match(game, /TDS_CITADEL_PATROL_DEBUG/);
assert.match(game, /if \(document\.visibilityState === 'hidden'\)/);
assert.match(game, /prefers-reduced-motion/);
assert.match(game, /p\.dir = dx >= 0 \? 1 : -1/);

assert.match(guards, /soldier\.scale\.setScalar\(0\.84\)/);
assert.ok(guards.includes('function buildHeroPatrol'));
assert.ok(guards.includes('isDecorativeHero = true'));
assert.ok(guards.includes('animated.hero ='));
assert.ok(guards.includes('waypoints:'));
assert.match(guards, /isDecorativeGuard = true/);
assert.match(guards, /if \(decorativeGuard\) continue/);
assert.match(guards, /targetX: x1/);
assert.match(guards, /speed: 0\.34 \+ Math\.random\(\) \* 0\.08/);
assert.match(guards, /gr\.pause = 0\.8 \+ Math\.random\(\) \* 1\.2/);
assert.match(guards, /prefers-reduced-motion/);
assert.match(guards, /!document\.hidden/);

assert.match(hud, /if \(!document\.body\.classList\.contains\('ts-citadel-quickdock-active'\)\)/);
assert.match(sw, /trono-de-sangue-v45/);
assert.ok(sw.includes("'./castle-skins.js'"));
assert.ok(sw.includes("'./citadel-quick-dock.js'"));
assert.ok(sw.includes("'./citadel-3d.js'"));
assert.match(sw, /req\.mode === 'navigate' \? caches\.match\('\.\/index\.html'\) : Response\.error\(\)/);
assert.match(dock, /observer\.observe\(globalDock, \{ childList: true \}\)/);
assert.match(dock, /refNode\.parentNode === parent/);
assert.match(dock, /parent\.insertBefore\(dock, refNode\)/);
assert.match(dock, /liveParent\.insertBefore\(dock, dashboard\)/);
assert.doesNotMatch(heroes, /Simular Entrega \(Demo\)|Modo Teste \/ Demo|Sem cobrança real|Pix \/ Google Play Billing/i);
assert.doesNotMatch(heroes, /DEMO_MODAL_ID|ts-hg-demo-card/);
assert.match(heroes, /isNativeConsumptionOnly/);
assert.match(heroes, /if \(typeof externalProvider !== 'function'\)/);
assert.match(heroes, /Recompensa bloqueada: pagamento sem confirmação válida/);
assert.match(heroes, /res\.ok && res\.txId/);
assert.match(heroes, /nativeConsumptionOnly \? '' : '<button/);
assert.doesNotMatch(dock, /observer\.observe\(document\.body, \{ childList: true, subtree: true, attributes: true/);
console.log('ALL_CITADEL_QUICKDOCK_SMOKE_TESTS_PASSED');
