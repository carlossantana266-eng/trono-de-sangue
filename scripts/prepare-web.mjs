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
  'world-expeditions.js',
  'lib',
'ui-hud-layout.js',
'citadel-3d.js',
  'online-client.js',
  'manifest.json',
  'sw.js',
  'privacidade.html',
  'termos.html',
  'assets'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const entry of entries) {
  const src = path.join(rootDir, entry);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(outDir, entry), { recursive: true });
}

console.log('www/ preparado com os arquivos do jogo.');
