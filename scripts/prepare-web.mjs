import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'www');

const entries = [
  'index.html',
  'style.css',
  'game.js',
  'extras.js',
  'loja-extra.js',
  'reino-expansao.js',
  'cronicas-pack.js',
  'salvage-system.js',
  'salvage-combat.js',
  'liveops-events.js',
  'realtime-alliance.js',
  'ranking-global.js',
  'visual-juice.js',
  'world-rpg-systems.js',
  'daily-missions.js',
  'addictive-trio.js',
  'heroes-gacha.js',
  'world-map-data.js',
  'world-expeditions.js',
  'online-client.js',
  'ui-hud-layout.js',
  'player-profile.js',
  'citadel-live.js',
  'citadel-systems.js',
  'speedups.js',
  'manifest.json',
  'sw.js',
  'privacidade.html',
  'termos.html',
  '1798563308190.jpg',
  'mundo-bg.jpg',
  'assets'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const entry of entries) {
  const src = path.join(rootDir, entry);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(outDir, entry), { recursive: true });
}

const worldSpritesSrc = path.join(rootDir, 'assets', 'world');
const worldSpritesDst = path.join(outDir, 'assets', 'world');
if (fs.existsSync(worldSpritesSrc)) {
  fs.mkdirSync(worldSpritesDst, { recursive: true });
  fs.cpSync(worldSpritesSrc, worldSpritesDst, { recursive: true });
  const spriteCount = fs.readdirSync(worldSpritesDst).filter((f) => f.endsWith('.png')).length;
  console.log(`www/assets/world/ preparado com ${spriteCount} sprites PNG.`);
}

console.log('www/ preparado com os arquivos do jogo.');
