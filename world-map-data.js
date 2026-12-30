/* Trono de Sangue — Mapa Mundial Contínuo 100x100, Biomas, Catálogo WORLD_CREATURES e WorldMapProvider
 * Módulo isolado para suportar mundo 100x100 (0..99, 0..99), viewport culling, 3 LODs e futura sincronização Supabase.
 * Não altera server/server.js, server/package.json nem chaves legadas de localStorage.
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_DATA && window.TDS_WORLD_DATA.__v1) return;

  const MAP_STATE_KEY = 'trono_world_map_v1';
  const PROFILE_KEY = 'trono_perfil_v1';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const ALLIANCE_KEY = 'trono_alianca_v1';

  const GRID_SIZE = 100;
  const TILE_PX = 96;
  const WORLD_W = GRID_SIZE * TILE_PX; // 9600
  const WORLD_H = GRID_SIZE * TILE_PX; // 9600
  const DEFAULT_PLAYER_COORD = { gx: 42, gy: 58 };
  const WORLD_SEED = 20261229;

  const GAME_CLAN_TAGS = {
    'guarda-dourada': '[OGD]',
    'lobos-sangue': '[LDS]',
    'coroa-ferro': '[FER]'
  };

  function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }
  function safeInt(v, fb, mn, mx) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (mn !== undefined) out = Math.max(mn, out);
    if (mx !== undefined) out = Math.min(mx, out);
    return out;
  }

  function gridToWorld(gx, gy) {
    const cx = clamp(Math.floor(Number(gx) || 0), 0, GRID_SIZE - 1);
    const cy = clamp(Math.floor(Number(gy) || 0), 0, GRID_SIZE - 1);
    return {
      gx: cx,
      gy: cy,
      x: (cx + 0.5) * TILE_PX,
      y: (cy + 0.5) * TILE_PX
    };
  }

  function worldToGrid(wx, wy) {
    return {
      gx: clamp(Math.floor((Number(wx) || 0) / TILE_PX), 0, GRID_SIZE - 1),
      gy: clamp(Math.floor((Number(wy) || 0) / TILE_PX), 0, GRID_SIZE - 1)
    };
  }

  // ===== Hashing & Noise Determinístico por Seed Fixa =====
  function hash2d(ix, iy, salt) {
    let h = (ix * 374761393 + iy * 668265263 + (salt || 0) * 1442695041 + WORLD_SEED) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smoothNoise(x, y, salt) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2d(ix, iy, salt);
    const b = hash2d(ix + 1, iy, salt);
    const c = hash2d(ix, iy + 1, salt);
    const d = hash2d(ix + 1, iy + 1, salt);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
  }

  function fbm(x, y, salt) {
    let v = 0;
    let amp = 0.56;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < 3; o++) {
      v += smoothNoise(x * freq, y * freq, (salt || 1) + o * 31) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.05;
    }
    return v / norm;
  }

  // Rio principal sinuoso cruzando o reino (atravessável por pontes de pedra alinhadas ao leito)
  function riverXAtGridY(gy) {
    return 44.8 + Math.sin((gy - 57) * 0.12) * 3.2 + Math.sin((gy - 57) * 0.28) * 1.1;
  }

  const BRIDGE_CELLS = [
    { gx: Math.round(riverXAtGridY(57)), gy: 57 },
    { gx: Math.round(riverXAtGridY(48)), gy: 48 },
    { gx: Math.round(riverXAtGridY(32)), gy: 32 },
    { gx: Math.round(riverXAtGridY(75)), gy: 75 },
    { gx: Math.round(riverXAtGridY(18)), gy: 18 },
    { gx: Math.round(riverXAtGridY(89)), gy: 89 }
  ];

  function isBridgeCell(gx, gy) {
    for (let i = 0; i < BRIDGE_CELLS.length; i++) {
      if (Math.abs(BRIDGE_CELLS[i].gx - gx) <= 1 && Math.abs(BRIDGE_CELLS[i].gy - gy) <= 1) return true;
    }
    return false;
  }

  function isRiverTile(gx, gy) {
    if (isBridgeCell(gx, gy)) return false;
    const rx = riverXAtGridY(gy);
    return Math.abs(gx - rx) < 0.72;
  }

  const BIOMES = {
    plains:   { id: 'plains',   name: 'Planície', label: 'Planície / Campo',   groundA: '#3d5a2b', groundB: '#4a6b34', roadTint: '#8d6e42', accent: '#84cc16', badgeCol: '#4ade80' },
    forest:   { id: 'forest',   name: 'Floresta', label: 'Floresta Antiga',    groundA: '#244228', groundB: '#2d5232', roadTint: '#6c5334', accent: '#22c55e', badgeCol: '#22c55e' },
    desert:   { id: 'desert',   name: 'Deserto',  label: 'Deserto / Areia',    groundA: '#8b6836', groundB: '#a17a42', roadTint: '#b48a4f', accent: '#f59e0b', badgeCol: '#fbbf24' },
    swamp:    { id: 'swamp',    name: 'Pântano',  label: 'Pântano / Rio',      groundA: '#24403f', groundB: '#2d4e4b', roadTint: '#595843', accent: '#14b8a6', badgeCol: '#2dd4bf' },
    mountain: { id: 'mountain', name: 'Montanha', label: 'Montanha / Vulcão',  groundA: '#43383c', groundB: '#574144', roadTint: '#6e5c53', accent: '#f97316', badgeCol: '#fb923c' }
  };

  function centerDistance(gx, gy) {
    return Math.hypot(gx - 50, gy - 50);
  }

  function isCenterDangerZone(gx, gy) {
    return gx >= 45 && gx <= 55 && gy >= 45 && gy <= 55;
  }

  function dangerTierAt(gx, gy) {
    const d = centerDistance(gx, gy);
    if (d <= 7.5 || isCenterDangerZone(gx, gy)) return 4; // Centro 45..55 (mais raro e perigoso)
    if (d <= 16) return 3;
    if (d <= 28) return 2;
    return 1; // Faixas intermediárias/externas mais seguras
  }

  function biomeAt(gx, gy) {
    const x = clamp(Math.floor(gx), 0, GRID_SIZE - 1);
    const y = clamp(Math.floor(gy), 0, GRID_SIZE - 1);

    // Clareiras calibradas da região inicial do jogador (garante todos os biomas acessíveis ao redor)
    if (x >= 40 && x <= 44 && y >= 56 && y <= 62) return 'plains';
    if (x >= 36 && x <= 40 && y >= 51 && y <= 58) return 'forest';
    if (x >= 46 && x <= 51 && y >= 58 && y <= 63) return 'desert';
    if (x >= 43 && x <= 49 && y >= 51 && y <= 54) return 'mountain';
    if ((x >= 35 && x <= 40 && y >= 48 && y <= 50) || Math.abs(x - riverXAtGridY(y)) <= 1.7) return 'swamp';

    // Zona central (45..55, 45..55): vulcão/montanha sombria com pântano na margem do rio
    const cd = centerDistance(x, y);
    if (cd <= 6.8) {
      if (Math.abs(x - riverXAtGridY(y)) <= 2.3) return 'swamp';
      return 'mountain';
    }

    const elev = fbm(x / 16, y / 16, 11);
    const moist = fbm(x / 19 + 4.3, y / 19 - 2.1, 29);
    const heat = fbm(x / 23 - 1.7, y / 23 + 6.4, 53);

    if (Math.abs(x - riverXAtGridY(y)) <= 2.4) return 'swamp';
    if (elev > 0.64 || (cd <= 12 && elev > 0.52)) return 'mountain';
    if (moist > 0.66 && elev < 0.44) return 'swamp';
    if (heat > 0.57 && moist < 0.46) return 'desert';
    if (moist > 0.48) return 'forest';
    return 'plains';
  }

  // ===== Catálogo Extensível WORLD_CREATURES =====
  // Inclui as 6 novas feras recortadas da grade 3x2 + todas as criaturas/chefes existentes
  const WORLD_CREATURES = {
    javali_selvagem: {
      id: 'javali_selvagem',
      name: 'Javali Selvagem',
      short: 'Javali',
      category: 'beast',
      biomes: ['plains', 'forest'],
      minLv: 1,
      maxLv: 3,
      sprite: 'javali-selvagem.png',
      spriteKey: 'beast_javali',
      icon: '🐗',
      basePower: 145,
      baseGold: 62,
      bonusRes: 'food',
      baseBonusAmt: 95,
      energyCost: 12,
      respawnSec: 18,
      combatMs: 4800,
      weight: 28,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    urso_cavernas: {
      id: 'urso_cavernas',
      name: 'Urso das Cavernas',
      short: 'Urso',
      category: 'beast',
      biomes: ['forest', 'mountain'],
      minLv: 3,
      maxLv: 5,
      sprite: 'urso-das-cavernas.png',
      spriteKey: 'beast_urso',
      icon: '🐻',
      basePower: 430,
      baseGold: 175,
      bonusRes: 'food',
      baseBonusAmt: 165,
      energyCost: 18,
      respawnSec: 22,
      combatMs: 5900,
      weight: 20,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    serpente_gigante: {
      id: 'serpente_gigante',
      name: 'Serpente Gigante',
      short: 'Serpente',
      category: 'beast',
      biomes: ['desert', 'swamp'],
      minLv: 3,
      maxLv: 6,
      sprite: 'serpente-gigante.png',
      spriteKey: 'beast_serpente',
      icon: '🐍',
      basePower: 485,
      baseGold: 205,
      bonusRes: 'wood',
      baseBonusAmt: 180,
      energyCost: 20,
      respawnSec: 22,
      combatMs: 6100,
      weight: 18,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    aguia_gigante: {
      id: 'aguia_gigante',
      name: 'Águia Gigante',
      short: 'Águia',
      category: 'beast',
      biomes: ['plains', 'mountain'],
      minLv: 2,
      maxLv: 5,
      sprite: 'aguia-gigante.png',
      spriteKey: 'beast_aguia',
      icon: '🦅',
      basePower: 295,
      baseGold: 132,
      bonusRes: 'stone',
      baseBonusAmt: 140,
      energyCost: 16,
      respawnSec: 20,
      combatMs: 5400,
      weight: 22,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    grifo_montanhas: {
      id: 'grifo_montanhas',
      name: 'Grifo das Montanhas',
      short: 'Grifo',
      category: 'beast',
      biomes: ['mountain'],
      minLv: 6,
      maxLv: 10,
      sprite: 'grifo-das-montanhas.png',
      spriteKey: 'beast_grifo',
      icon: '🦅',
      basePower: 1120,
      baseGold: 520,
      bonusRes: 'stone',
      baseBonusAmt: 260,
      energyCost: 28,
      respawnSec: 28,
      combatMs: 7300,
      weight: 12,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    hidra_pantano: {
      id: 'hidra_pantano',
      name: 'Hidra do Pântano (Chefe)',
      short: 'Hidra',
      category: 'boss',
      biomes: ['swamp'],
      minLv: 8,
      maxLv: 12,
      sprite: 'hidra-do-pantano.png',
      spriteKey: 'beast_hidra',
      icon: '🐲',
      basePower: 1580,
      baseGold: 760,
      bonusRes: 'iron',
      baseBonusAmt: 340,
      energyCost: 34,
      respawnSec: 34,
      combatMs: 8000,
      weight: 7,
      isBeast: true,
      isBoss: true,
      isRaider: false
    },
    beast_wolf: {
      id: 'beast_wolf',
      name: 'Lobo Alfa (Fera)',
      short: 'Lobo Alfa',
      category: 'beast',
      biomes: ['forest', 'plains'],
      minLv: 1,
      maxLv: 3,
      sprite: 'fera-lobo.png',
      spriteKey: 'beast_wolf',
      icon: '🐺',
      basePower: 185,
      baseGold: 78,
      bonusRes: 'food',
      baseBonusAmt: 105,
      energyCost: 14,
      respawnSec: 18,
      combatMs: 5200,
      weight: 22,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    beast_scorpion: {
      id: 'beast_scorpion',
      name: 'Escorpião Gigante (Fera)',
      short: 'Escorpião',
      category: 'beast',
      biomes: ['desert'],
      minLv: 3,
      maxLv: 6,
      sprite: 'fera-escorpiao.png',
      spriteKey: 'beast_scorpion',
      icon: '🦂',
      basePower: 490,
      baseGold: 205,
      bonusRes: 'stone',
      baseBonusAmt: 175,
      energyCost: 20,
      respawnSec: 22,
      combatMs: 6200,
      weight: 18,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    beast_lion: {
      id: 'beast_lion',
      name: 'Leão de Sangue (Fera)',
      short: 'Leão Sangue',
      category: 'beast',
      biomes: ['desert', 'plains'],
      minLv: 5,
      maxLv: 8,
      sprite: 'fera-leao.png',
      spriteKey: 'beast_lion',
      icon: '🦁',
      basePower: 880,
      baseGold: 430,
      bonusRes: 'iron',
      baseBonusAmt: 240,
      energyCost: 28,
      respawnSec: 26,
      combatMs: 7200,
      weight: 13,
      isBeast: true,
      isBoss: false,
      isRaider: false
    },
    mob_dragon: {
      id: 'mob_dragon',
      name: 'Covil do Dragão (Chefe)',
      short: 'Dragão',
      category: 'boss',
      biomes: ['mountain'],
      minLv: 6,
      maxLv: 11,
      sprite: 'fera-dragao.png',
      spriteKey: 'beast_dragon',
      icon: '🐉',
      basePower: 980,
      baseGold: 480,
      bonusRes: 'stone',
      baseBonusAmt: 220,
      energyCost: 30,
      respawnSec: 28,
      combatMs: 7600,
      weight: 8,
      isBeast: true,
      isBoss: true,
      isRaider: false
    },
    mob_west: {
      id: 'mob_west',
      name: 'Acampamento Bandido',
      short: 'Bandidos',
      category: 'raider',
      biomes: ['plains', 'forest'],
      minLv: 1,
      maxLv: 3,
      sprite: 'acampamento.png',
      spriteKey: 'camp',
      icon: '⚔️',
      basePower: 210,
      baseGold: 85,
      bonusRes: 'wood',
      baseBonusAmt: 110,
      energyCost: 15,
      respawnSec: 18,
      combatMs: 5600,
      weight: 22,
      isBeast: false,
      isBoss: false,
      isRaider: true
    },
    raider_camp: {
      id: 'raider_camp',
      name: 'Saqueadores',
      short: 'Saqueadores',
      category: 'raider',
      biomes: ['forest', 'desert', 'swamp'],
      minLv: 2,
      maxLv: 5,
      sprite: 'acampamento.png',
      spriteKey: 'camp',
      icon: '🪓',
      basePower: 320,
      baseGold: 140,
      bonusRes: 'wood',
      baseBonusAmt: 145,
      energyCost: 16,
      respawnSec: 20,
      combatMs: 5800,
      weight: 18,
      isBeast: false,
      isBoss: false,
      isRaider: true
    },
    mob_east: {
      id: 'mob_east',
      name: 'Forte Renegado',
      short: 'Renegados',
      category: 'raider',
      biomes: ['mountain', 'desert'],
      minLv: 4,
      maxLv: 7,
      sprite: 'acampamento.png',
      spriteKey: 'camp',
      icon: '🛡️',
      basePower: 560,
      baseGold: 210,
      bonusRes: 'iron',
      baseBonusAmt: 160,
      energyCost: 20,
      respawnSec: 22,
      combatMs: 6500,
      weight: 14,
      isBeast: false,
      isBoss: false,
      isRaider: true
    },
    raider_horde: {
      id: 'raider_horde',
      name: 'Horda de Saqueadores (Chefe)',
      short: 'Horda',
      category: 'boss',
      biomes: ['mountain', 'swamp', 'plains'],
      minLv: 5,
      maxLv: 9,
      sprite: 'acampamento.png',
      spriteKey: 'camp',
      icon: '🏴',
      basePower: 720,
      baseGold: 320,
      bonusRes: 'iron',
      baseBonusAmt: 210,
      energyCost: 24,
      respawnSec: 24,
      combatMs: 6800,
      weight: 9,
      isBeast: false,
      isBoss: true,
      isRaider: true
    }
  };

  const RESOURCE_DEFS = {
    wood:  { res: 'wood',  icon: '🌲', short: 'Floresta', name: 'Floresta (Madeira)', baseStock: 180, durationSec: 32, spriteKey: 'res_wood' },
    food:  { res: 'food',  icon: '🌾', short: 'Campo',    name: 'Campo (Comida)',     baseStock: 210, durationSec: 28, spriteKey: 'res_food' },
    stone: { res: 'stone', icon: '🪨', short: 'Montanha', name: 'Montanha (Pedra)',   baseStock: 240, durationSec: 45, spriteKey: 'res_stone' },
    iron:  { res: 'iron',  icon: '⛏️', short: 'Mina',     name: 'Mina (Ferro)',       baseStock: 220, durationSec: 60, spriteKey: 'res_iron' }
  };

  // ===== Construção das Entidades Estáticas (Starter Ring + Mundo 100x100) =====
  function makeSpotFromCoords(id, gx, gy, cfg) {
    const pos = gridToWorld(gx, gy);
    return Object.assign({ id, gx: pos.gx, gy: pos.gy, x: pos.x, y: pos.y }, cfg);
  }

  function makeCreatureSpot(id, creatureId, gx, gy, lvOverride, hitR) {
    const c = WORLD_CREATURES[creatureId];
    if (!c) return null;
    const lv = clamp(safeInt(lvOverride, c.minLv, c.minLv, c.maxLv), 1, 15);
    const scale = 1 + (lv - c.minLv) * 0.24;
    return makeSpotFromCoords(id, gx, gy, {
      kind: 'monster',
      creatureId: c.id,
      archetype: c.id,
      spriteKey: c.spriteKey,
      spriteFile: c.sprite,
      icon: c.icon,
      short: c.short,
      name: c.name,
      level: lv,
      power: Math.round(c.basePower * scale),
      gold: Math.round(c.baseGold * scale),
      bonusRes: c.bonusRes,
      bonusAmt: Math.round(c.baseBonusAmt * scale),
      respawnSec: c.respawnSec,
      combatMs: c.combatMs,
      energyCost: c.energyCost,
      isBoss: !!c.isBoss,
      isBeast: !!c.isBeast,
      isRaider: !!c.isRaider,
      biome: biomeAt(gx, gy),
      hitR: hitR || (c.isBoss ? 78 : 66)
    });
  }

  function makeResourceSpot(id, resKey, gx, gy, lv, hitR) {
    const d = RESOURCE_DEFS[resKey] || RESOURCE_DEFS.wood;
    const clv = clamp(safeInt(lv, 1, 1, 6), 1, 6);
    return makeSpotFromCoords(id, gx, gy, {
      kind: 'resource',
      spriteKey: d.spriteKey,
      icon: d.icon,
      short: d.short,
      name: d.name,
      res: d.res,
      level: clv,
      baseStock: Math.round(d.baseStock * (1 + (clv - 1) * 0.35)),
      durationSec: d.durationSec + (clv - 1) * 8,
      biome: biomeAt(gx, gy),
      hitR: hitR || 66
    });
  }

  function generateWorldCatalog() {
    const list = [];
    const occupied = new Set();
    const mark = (gx, gy) => { occupied.add(gx + ',' + gy); };
    const isNearOccupied = (gx, gy, minDist) => {
      const r = minDist || 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (occupied.has((gx + dx) + ',' + (gy + dy))) return true;
        }
      }
      return false;
    };
    const pushSpot = (sp) => {
      if (!sp) return;
      list.push(sp);
      mark(sp.gx, sp.gy);
    };

    // Reserva casa inicial do jogador
    mark(DEFAULT_PLAYER_COORD.gx, DEFAULT_PLAYER_COORD.gy);

    // 1) Anel Inicial / IDs históricos compatíveis com world-rpg-systems, addictive-trio, daily-missions & ranking-global
    pushSpot(makeResourceSpot('res_wood',  'wood',  38, 56, 1, 66));
    pushSpot(makeResourceSpot('res_food',  'food',  40, 54, 1, 68));
    pushSpot(makeResourceSpot('res_stone', 'stone', 46, 53, 2, 66));
    pushSpot(makeResourceSpot('res_iron',  'iron',  49, 59, 3, 66));

    pushSpot(makeCreatureSpot('mob_west',       'mob_west',         40, 56, 2, 66));
    pushSpot(makeCreatureSpot('mob_east',       'mob_east',         48, 54, 4, 70));
    pushSpot(makeCreatureSpot('mob_dragon',     'mob_dragon',       49, 51, 6, 80));
    pushSpot(makeCreatureSpot('beast_wolf',     'beast_wolf',       39, 60, 2, 66));
    pushSpot(makeCreatureSpot('raider_camp',    'raider_camp',      36, 53, 3, 68));
    pushSpot(makeCreatureSpot('beast_scorpion', 'beast_scorpion',   51, 62, 4, 68));
    pushSpot(makeCreatureSpot('raider_horde',   'raider_horde',     38, 50, 5, 72));
    pushSpot(makeCreatureSpot('beast_lion',     'beast_lion',       52, 64, 6, 74));

    // Garante as 6 novas feras visíveis/acessíveis no mapa (incluindo arredores e zona central)
    pushSpot(makeCreatureSpot('sp_javali_start',   'javali_selvagem',  39, 58, 2, 66));
    pushSpot(makeCreatureSpot('sp_aguia_start',    'aguia_gigante',    42, 59, 3, 66));
    pushSpot(makeCreatureSpot('sp_urso_start',     'urso_cavernas',    36, 55, 4, 68));
    pushSpot(makeCreatureSpot('sp_serpente_start', 'serpente_gigante', 49, 57, 4, 68));
    pushSpot(makeCreatureSpot('sp_grifo_center',   'grifo_montanhas',  51, 49, 7, 74));
    pushSpot(makeCreatureSpot('sp_hidra_center',   'hidra_pantano',    36, 49, 9, 80));

    // 5 Bots principais (IDs originais mantidos para Ranking Global e Rallies)
    pushSpot(makeSpotFromCoords('bot_lyra', 36, 51, {
      kind: 'bot', relation: 'ally', tag: 'LUA', icon: '🏰', short: 'Lady Lyra', name: '[LUA] Lady Lyra',
      level: 2, power: 240, helpGold: 50, helpCooldownMs: 120000, energyCost: 10,
      bannerCol: '#2563eb', trimCol: '#fde047', patrolTarget: 'raider_camp', heroId: 'lyra', hitR: 72
    }));
    pushSpot(makeSpotFromCoords('bot_kael', 42, 62, {
      kind: 'bot', relation: 'ally', tag: 'SOL', icon: '🏰', short: 'Lorde Kael', name: '[SOL] Lorde Kael',
      level: 3, power: 390, helpGold: 70, helpCooldownMs: 120000, energyCost: 10,
      bannerCol: '#0284c7', trimCol: '#facc15', patrolTarget: 'beast_wolf', heroId: 'kael', hitR: 72
    }));
    pushSpot(makeSpotFromCoords('bot_morv', 39, 52, {
      kind: 'bot', relation: 'rival', tag: 'UMBR', icon: '🏯', short: 'Duque Morvath', name: '[UMBR] Duque Morvath',
      level: 4, power: 510, gold: 195, bonusRes: 'stone', bonusAmt: 165, respawnSec: 40, combatMs: 6400, energyCost: 22,
      bannerCol: '#7e22ce', trimCol: '#e879f9', patrolTarget: 'mob_west', heroId: 'nyx', hitR: 72
    }));
    pushSpot(makeSpotFromCoords('bot_draco', 45, 51, {
      kind: 'bot', relation: 'rival', tag: 'FER', icon: '🏯', short: 'Barão Draco', name: '[FER] Barão Draco',
      level: 5, power: 680, gold: 295, bonusRes: 'iron', bonusAmt: 195, respawnSec: 45, combatMs: 6800, energyCost: 25,
      bannerCol: '#b91c1c', trimCol: '#fb923c', patrolTarget: 'mob_dragon', heroId: 'thrain', hitR: 74
    }));
    pushSpot(makeSpotFromCoords('bot_vex', 52, 60, {
      kind: 'bot', relation: 'rival', tag: 'SANG', icon: '🏯', short: 'General Vex', name: '[SANG] General Vex',
      level: 7, power: 1080, gold: 540, bonusRes: 'iron', bonusAmt: 260, respawnSec: 50, combatMs: 7400, energyCost: 30,
      bannerCol: '#9f1239', trimCol: '#f43f5e', patrolTarget: 'beast_scorpion', heroId: 'valerius', hitR: 76
    }));

    // 2) Castelos Regionais distribuídos pelos 4 cantos e zonas intermediárias (offline + futuro multiplayer)
    const EXTRA_BOTS = [
      { id: 'bot_cedric', gx: 18, gy: 24, rel: 'ally',  tag: 'AUR', short: 'Ser Cedric',    lv: 4, pow: 480,  heroId: 'cedric',   col: '#2563eb', trim: '#fde047' },
      { id: 'bot_helena', gx: 22, gy: 76, rel: 'ally',  tag: 'VAL', short: 'Lady Helena',   lv: 3, pow: 360,  heroId: 'helena',   col: '#0284c7', trim: '#93c5fd' },
      { id: 'bot_tariq',  gx: 78, gy: 72, rel: 'rival', tag: 'DUNA',short: 'Emir Tariq',    lv: 6, pow: 840,  heroId: 'bram',     col: '#b45309', trim: '#fbbf24' },
      { id: 'bot_vespera',gx: 28, gy: 72, rel: 'rival', tag: 'NEV', short: 'Duquesa Névora',lv: 5, pow: 690,  heroId: 'isolde',   col: '#6d28d9', trim: '#c084fc' },
      { id: 'bot_ignis',  gx: 53, gy: 48, rel: 'rival', tag: 'IGN', short: 'Lorde Ignis',   lv: 8, pow: 1290, heroId: 'aurelion', col: '#991b1b', trim: '#fde047' },
      { id: 'bot_nord',   gx: 72, gy: 22, rel: 'rival', tag: 'GEL', short: 'Jarl Torvald',  lv: 5, pow: 650,  heroId: 'alaric',   col: '#be123c', trim: '#fda4af' },
      { id: 'bot_sylva',  gx: 16, gy: 52, rel: 'ally',  tag: 'SILV',short: 'Guardiã Sylva', lv: 4, pow: 440,  heroId: 'lyra',     col: '#1d4ed8', trim: '#60a5fa' },
      { id: 'bot_malakor',gx: 82, gy: 46, rel: 'rival', tag: 'CAOS',short: 'Conde Malakor', lv: 7, pow: 1040, heroId: 'valerius', col: '#881337', trim: '#fb7185' }
    ];
    EXTRA_BOTS.forEach((b) => {
      pushSpot(makeSpotFromCoords(b.id, b.gx, b.gy, {
        kind: 'bot',
        relation: b.rel,
        tag: b.tag,
        icon: b.rel === 'ally' ? '🏰' : '🏯',
        short: b.short,
        name: '[' + b.tag + '] ' + b.short,
        level: b.lv,
        power: b.pow,
        helpGold: b.rel === 'ally' ? 55 + b.lv * 10 : 0,
        helpCooldownMs: 120000,
        gold: b.rel === 'rival' ? 210 + b.lv * 48 : 0,
        bonusRes: b.lv >= 6 ? 'iron' : 'stone',
        bonusAmt: 140 + b.lv * 22,
        respawnSec: 45,
        combatMs: 6800,
        energyCost: b.rel === 'ally' ? 10 : (20 + Math.floor(b.lv / 2)),
        bannerCol: b.col,
        trimCol: b.trim,
        heroId: b.heroId,
        hitR: 72
      }));
    });

    // 3) População determinística por setores (10x10 blocos de 10x10 tiles) ao longo de TODO o mapa 100x100
    const allCreatures = Object.keys(WORLD_CREATURES).map((k) => WORLD_CREATURES[k]);
    let seqId = 1;
    for (let sy = 0; sy < 10; sy++) {
      for (let sx = 0; sx < 10; sx++) {
        // Evita congestionar o setor central-inicial imediato onde já existem os alvos calibrados
        const isStarterSector = (sx === 4 && sy === 5) || (sx === 4 && sy === 6) || (sx === 3 && sy === 5);
        const spawnsPerSector = isStarterSector ? 1 : ((sx >= 4 && sx <= 5 && sy >= 4 && sy <= 5) ? 3 : 2);

        for (let k = 0; k < spawnsPerSector; k++) {
          const rx = Math.floor(hash2d(sx * 7 + k, sy * 11 + k, 71) * 8) + 1;
          const ry = Math.floor(hash2d(sx * 13 + k, sy * 5 + k, 97) * 8) + 1;
          const gx = clamp(sx * 10 + rx, 1, GRID_SIZE - 2);
          const gy = clamp(sy * 10 + ry, 1, GRID_SIZE - 2);
          if (isRiverTile(gx, gy) || isNearOccupied(gx, gy, 2)) continue;

          const bm = biomeAt(gx, gy);
          const tier = dangerTierAt(gx, gy);
          const isRes = hash2d(gx, gy, 131) < 0.36;

          if (isRes) {
            const resPool = bm === 'forest' ? ['wood', 'food']
              : (bm === 'desert' ? ['stone', 'iron', 'food']
                : (bm === 'mountain' ? ['iron', 'stone']
                  : (bm === 'swamp' ? ['wood', 'iron'] : ['food', 'wood', 'stone'])));
            const rKey = resPool[Math.floor(hash2d(gx, gy, 149) * resPool.length) % resPool.length];
            const resLv = clamp(tier + Math.floor(hash2d(gx, gy, 163) * 2), 1, 5);
            pushSpot(makeResourceSpot('w_res_' + (seqId++), rKey, gx, gy, resLv, 64));
          } else {
            // Filtra criaturas permitidas neste bioma & faixa próxima
            const eligible = allCreatures.filter((c) => c.biomes.indexOf(bm) !== -1 && (tier >= 3 || !c.isBoss));
            const pool = eligible.length ? eligible : allCreatures;
            let totalW = 0;
            for (let i = 0; i < pool.length; i++) totalW += pool[i].weight || 10;
            let pickR = hash2d(gx, gy, 179) * totalW;
            let chosen = pool[0];
            for (let i = 0; i < pool.length; i++) {
              pickR -= (pool[i].weight || 10);
              if (pickR <= 0) { chosen = pool[i]; break; }
            }
            const span = Math.max(0, chosen.maxLv - chosen.minLv);
            const lvRatio = tier === 4 ? 0.85 : (tier === 3 ? 0.6 : (tier === 2 ? 0.35 : 0.1));
            const lv = clamp(Math.round(chosen.minLv + span * lvRatio + (hash2d(gx, gy, 193) - 0.5)), chosen.minLv, chosen.maxLv);
            pushSpot(makeCreatureSpot('w_mob_' + (seqId++), chosen.id, gx, gy, lv, chosen.isBoss ? 76 : 64));
          }
        }
      }
    }

    return list;
  }

  const WORLD_SPOTS = generateWorldCatalog();
  const SPOT_BY_ID = Object.create(null);
  WORLD_SPOTS.forEach((s) => { SPOT_BY_ID[s.id] = s; });

  // Indexação espacial em blocos de 10x10 células para viewport culling O(visível)
  const CHUNK_DIM = 10;
  const CHUNKS = Object.create(null);
  WORLD_SPOTS.forEach((sp) => {
    const cx = Math.floor(sp.gx / CHUNK_DIM);
    const cy = Math.floor(sp.gy / CHUNK_DIM);
    const key = cx + ',' + cy;
    if (!CHUNKS[key]) CHUNKS[key] = [];
    CHUNKS[key].push(sp);
  });

  // ===== Persistência do Castelo do Jogador & Realocação =====
  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function loadMapState() {
    const fallback = { version: 1, playerGx: DEFAULT_PLAYER_COORD.gx, playerGy: DEFAULT_PLAYER_COORD.gy, updatedAt: Date.now() };
    const saved = readJson(MAP_STATE_KEY);
    if (!saved || typeof saved !== 'object') return fallback;
    return {
      version: 1,
      playerGx: clamp(safeInt(saved.playerGx, DEFAULT_PLAYER_COORD.gx, 0, GRID_SIZE - 1), 0, GRID_SIZE - 1),
      playerGy: clamp(safeInt(saved.playerGy, DEFAULT_PLAYER_COORD.gy, 0, GRID_SIZE - 1), 0, GRID_SIZE - 1),
      updatedAt: safeInt(saved.updatedAt, Date.now(), 0)
    };
  }

  let mapState = loadMapState();
  function saveMapState() {
    try { localStorage.setItem(MAP_STATE_KEY, JSON.stringify(mapState)); } catch (_) {}
  }

  function getPlayerCastleCoord() {
    return {
      gx: mapState.playerGx,
      gy: mapState.playerGy,
      x: (mapState.playerGx + 0.5) * TILE_PX,
      y: (mapState.playerGy + 0.5) * TILE_PX,
      biome: biomeAt(mapState.playerGx, mapState.playerGy)
    };
  }

  function canRelocateTo(gx, gy) {
    const tx = Math.floor(Number(gx));
    const ty = Math.floor(Number(gy));
    if (!Number.isFinite(tx) || !Number.isFinite(ty) || tx < 0 || tx >= GRID_SIZE || ty < 0 || ty >= GRID_SIZE) {
      return { ok: false, reason: 'Coordenada fora do mapa (use X e Y entre 0 e 99).' };
    }
    if (isRiverTile(tx, ty)) {
      return { ok: false, reason: 'Não é possível construir o castelo dentro do rio!' };
    }
    for (let i = 0; i < WORLD_SPOTS.length; i++) {
      const sp = WORLD_SPOTS[i];
      if (sp.kind === 'bot') {
        if (Math.hypot(sp.gx - tx, sp.gy - ty) < 2.2) {
          return { ok: false, reason: 'Muito próximo de ' + sp.name + ' (distância mínima: 3 células).' };
        }
      } else if (sp.gx === tx && sp.gy === ty) {
        return { ok: false, reason: 'Célula já ocupada por ' + sp.short + '.' };
      }
    }
    return { ok: true, gx: tx, gy: ty, biome: biomeAt(tx, ty) };
  }

  function relocatePlayerCastle(gx, gy) {
    const chk = canRelocateTo(gx, gy);
    if (!chk.ok) return chk;
    mapState.playerGx = chk.gx;
    mapState.playerGy = chk.gy;
    mapState.updatedAt = Date.now();
    saveMapState();
    const coord = getPlayerCastleCoord();
    try {
      if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('tds-castle-relocated', { detail: coord }));
      }
    } catch (_) {}
    return { ok: true, coord };
  }

  function findSafeRelocateCoord(prefGx, prefGy) {
    const px = Number.isFinite(Number(prefGx)) ? Math.floor(Number(prefGx)) : Math.floor(Math.random() * 80 + 10);
    const py = Number.isFinite(Number(prefGy)) ? Math.floor(Number(prefGy)) : Math.floor(Math.random() * 80 + 10);
    for (let r = 0; r <= 8; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const cx = clamp(px + dx, 1, GRID_SIZE - 2);
          const cy = clamp(py + dy, 1, GRID_SIZE - 2);
          if (canRelocateTo(cx, cy).ok) return { gx: cx, gy: cy };
        }
      }
    }
    return { gx: DEFAULT_PLAYER_COORD.gx, gy: DEFAULT_PLAYER_COORD.gy };
  }

  // ===== Identidade Real do Jogador (integração player-profile.js + fonte única TDS_GAME) =====
  function getPlayerIdentity() {
    let name = 'Cavaleiro';
    let tag = '';
    let fortLv = 1;
    let power = 0;
    let powerBreakdown = null;
    let avatarSrc = 'assets/heroes/alaric.png';
    let heroId = 'alaric';

    if (window.TDS_PROFILE && typeof window.TDS_PROFILE.getProfile === 'function') {
      try {
        const p = window.TDS_PROFILE.getProfile();
        if (p) {
          if (p.name) name = p.name;
          if (p.allianceTag) tag = p.allianceTag;
          if (p.fortressLv) fortLv = safeInt(p.fortressLv, 1, 1, 999);
          if (Number.isFinite(Number(p.power)) && Number(p.power) > 0) power = safeInt(p.power, 0, 0);
          if (p.powerBreakdown) powerBreakdown = p.powerBreakdown;
          if (p.heroId) heroId = p.heroId;
        }
      } catch (_) {}
    }

    const prof = readJson(PROFILE_KEY);
    if (prof && typeof prof === 'object') {
      if (prof.name && name === 'Cavaleiro') name = String(prof.name).slice(0, 18);
      if (prof.avatarType === 'custom' && prof.customDataUrl) avatarSrc = prof.customDataUrl;
      else if (prof.heroId) {
        heroId = prof.heroId;
        avatarSrc = 'assets/heroes/' + heroId + '.png';
      }
    }
    const save = readJson(SAVE_KEY);
    if (!tag) {
      if (save && save.levels && save.levels.fortaleza) fortLv = Math.max(fortLv, safeInt(save.levels.fortaleza, 1, 1));
      if (save && save.clanId && GAME_CLAN_TAGS[save.clanId]) tag = GAME_CLAN_TAGS[save.clanId];
      if (!tag) {
        const al = readJson(ALLIANCE_KEY);
        if (al && al.alliance && !/sem alian/i.test(al.alliance)) {
          const letters = String(al.alliance).replace(/[^A-Za-zÀ-ÿ0-9]/g, '').toUpperCase().slice(0, 3);
          if (letters) tag = '[' + letters + ']';
        }
      }
    }
    if (window.TDS_GAME && typeof window.TDS_GAME.getKingdomPowerBreakdown === 'function') {
      try {
        const bd = window.TDS_GAME.getKingdomPowerBreakdown();
        if (bd && Number.isFinite(Number(bd.total))) {
          power = safeInt(bd.total, 0, 0);
          powerBreakdown = bd;
        }
      } catch (_) {}
    } else if (window.TDS_GAME && typeof window.TDS_GAME.getKingdomPower === 'function') {
      try { power = safeInt(window.TDS_GAME.getKingdomPower(), power, 0); } catch (_) {}
    }
    if (window.TDS_GAME && typeof window.TDS_GAME.getFortressLevel === 'function') {
      try { fortLv = safeInt(window.TDS_GAME.getFortressLevel(), fortLv, 1, 999); } catch (_) {}
    }
    const label = (tag ? (tag + ' ') : '') + name;
    return { name, tag, label, fortLv, power, powerBreakdown, avatarSrc, heroId };
  }

  // ===== Cálculo Dinâmico de Rota em Grade Contínua (respeitando pontes do rio principal) =====
  function computeGridRoute(fromX, fromY, toX, toY) {
    const startG = worldToGrid(fromX, fromY);
    const endG = worldToGrid(toX, toY);
    const rxStart = riverXAtGridY(startG.gy);
    const rxEnd = riverXAtGridY(endG.gy);
    const startSide = startG.gx < rxStart ? -1 : 1;
    const endSide = endG.gx < rxEnd ? -1 : 1;

    const pts = [{ x: fromX, y: fromY }];
    if (startSide !== endSide) {
      // Escolhe a ponte mais próxima da linha média entre origem e destino
      const midY = (startG.gy + endG.gy) * 0.5;
      let bestBridge = BRIDGE_CELLS[0];
      let bestD = Infinity;
      for (let i = 0; i < BRIDGE_CELLS.length; i++) {
        const d = Math.abs(BRIDGE_CELLS[i].gy - midY);
        if (d < bestD) { bestD = d; bestBridge = BRIDGE_CELLS[i]; }
      }
      const bw = gridToWorld(bestBridge.gx, bestBridge.gy);
      pts.push({ x: bw.x + startSide * (TILE_PX * 0.65), y: bw.y });
      pts.push({ x: bw.x, y: bw.y });
      pts.push({ x: bw.x + endSide * (TILE_PX * 0.65), y: bw.y });
    } else if (Math.hypot(toX - fromX, toY - fromY) > TILE_PX * 2.2) {
      const mx = (fromX + toX) * 0.5;
      const my = (fromY + toY) * 0.5;
      const ang = Math.atan2(toY - fromY, toX - fromX) + Math.PI * 0.5;
      const sway = (hash2d(startG.gx + endG.gx, startG.gy + endG.gy, 211) - 0.5) * 44;
      pts.push({ x: mx + Math.cos(ang) * sway, y: my + Math.sin(ang) * sway });
    }
    pts.push({ x: toX, y: toY });
    return pts;
  }

  // ===== WorldMapProvider (Local Offline agora, pronto para Supabase RPC depois) =====
  const WorldMapProvider = {
    getMode: () => 'local',
    getGridSize: () => ({ cols: GRID_SIZE, rows: GRID_SIZE, tilePx: TILE_PX, worldW: WORLD_W, worldH: WORLD_H }),
    queryViewport(bounds) {
      const b = bounds || {};
      const minGx = clamp(Math.floor(b.minGx !== undefined ? b.minGx : 0), 0, GRID_SIZE - 1);
      const maxGx = clamp(Math.ceil(b.maxGx !== undefined ? b.maxGx : GRID_SIZE - 1), 0, GRID_SIZE - 1);
      const minGy = clamp(Math.floor(b.minGy !== undefined ? b.minGy : 0), 0, GRID_SIZE - 1);
      const maxGy = clamp(Math.ceil(b.maxGy !== undefined ? b.maxGy : GRID_SIZE - 1), 0, GRID_SIZE - 1);

      const minCx = Math.floor(minGx / CHUNK_DIM);
      const maxCx = Math.floor(maxGx / CHUNK_DIM);
      const minCy = Math.floor(minGy / CHUNK_DIM);
      const maxCy = Math.floor(maxGy / CHUNK_DIM);

      const spawns = [];
      const castles = [];
      const pc = getPlayerCastleCoord();
      if (pc.gx >= minGx && pc.gx <= maxGx && pc.gy >= minGy && pc.gy <= maxGy) {
        const pid = getPlayerIdentity();
        castles.push(Object.assign({ id: 'player_castle', kind: 'player', relation: 'player' }, pc, pid));
      }

      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const arr = CHUNKS[cx + ',' + cy];
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const sp = arr[i];
            if (sp.gx < minGx || sp.gx > maxGx || sp.gy < minGy || sp.gy > maxGy) continue;
            if (sp.kind === 'bot') castles.push(sp);
            else spawns.push(sp);
          }
        }
      }
      return { bounds: { minGx, maxGx, minGy, maxGy }, castles, spawns };
    },
    getAllSpots: () => WORLD_SPOTS,
    getSpotById: (id) => SPOT_BY_ID[id] || null,
    getPlayerCastleCoord,
    canRelocateTo,
    relocatePlayerCastle,
    findSafeRelocateCoord,
    parseCoordQuery(raw) {
      const s = String(raw || '').trim();
      if (!s) return null;
      const m = s.match(/^\s*\(?\s*(?:x\s*[:=]?\s*)?(\d{1,2})\s*[,;\s•\/]+\s*(?:y\s*[:=]?\s*)?(\d{1,2})\s*\)?\s*$/i);
      if (!m) return null;
      const gx = Number(m[1]);
      const gy = Number(m[2]);
      if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
        return { gx, gy, biome: biomeAt(gx, gy) };
      }
      return null;
    },
    search(query, tab) {
      const qRaw = String(query || '').trim();
      const q = qRaw.toLowerCase();
      const pc = getPlayerCastleCoord();
      const idn = getPlayerIdentity();
      const results = [];

      const coordHit = this.parseCoordQuery(qRaw);
      if (coordHit) {
        const bm = BIOMES[coordHit.biome] || BIOMES.plains;
        const w = gridToWorld(coordHit.gx, coordHit.gy);
        results.push({
          isCoord: true,
          id: '__coord_' + coordHit.gx + '_' + coordHit.gy,
          kind: 'coord',
          icon: '🧭',
          short: 'Coordenada (' + coordHit.gx + ', ' + coordHit.gy + ')',
          name: 'Ir para X:' + coordHit.gx + ' • Y:' + coordHit.gy,
          subtitle: bm.label + (isCenterDangerZone(coordHit.gx, coordHit.gy) ? ' • Zona Central' : ''),
          gx: coordHit.gx,
          gy: coordHit.gy,
          x: w.x,
          y: w.y,
          dist: Math.hypot(coordHit.gx - pc.gx, coordHit.gy - pc.gy)
        });
      }

      // Inclui o Castelo do Jogador na busca por nome ou [TAG]
      const playerEntry = {
        id: 'player_castle',
        kind: 'player',
        relation: 'player',
        icon: '🏰',
        short: idn.name,
        name: idn.label,
        tag: idn.tag.replace(/[\[\]]/g, ''),
        level: idn.fortLv,
        power: idn.power,
        gx: pc.gx,
        gy: pc.gy,
        x: pc.x,
        y: pc.y
      };
      const pool = [playerEntry].concat(WORLD_SPOTS);

      for (let i = 0; i < pool.length; i++) {
        const it = pool[i];
        if (!q && tab) {
          if (tab === 'beasts' && !it.isBeast && !it.isBoss) continue;
          if (tab === 'raiders' && !(it.kind === 'monster' && !it.isBeast)) continue;
          if (tab === 'resources' && it.kind !== 'resource') continue;
          if (tab === 'kingdoms' && it.kind !== 'bot' && it.kind !== 'player') continue;
        }
        if (q) {
          const hay = [
            it.name,
            it.short,
            it.tag ? ('[' + it.tag + '] ' + it.tag) : '',
            it.creatureId || '',
            it.res || '',
            (BIOMES[it.biome || biomeAt(it.gx, it.gy)] || {}).name || '',
            'x:' + it.gx + ' y:' + it.gy,
            it.gx + ',' + it.gy
          ].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) continue;
        }
        results.push(Object.assign({}, it, {
          dist: Math.hypot(it.gx - pc.gx, it.gy - pc.gy)
        }));
      }

      results.sort((a, b) => {
        if (a.isCoord && !b.isCoord) return -1;
        if (!a.isCoord && b.isCoord) return 1;
        return a.dist - b.dist;
      });
      return results.slice(0, q ? 36 : 24);
    }
  };

  window.TDS_WORLD_DATA = {
    __v1: true,
    GRID_SIZE,
    TILE_PX,
    WORLD_W,
    WORLD_H,
    DEFAULT_PLAYER_COORD,
    BRIDGE_CELLS,
    BIOMES,
    WORLD_CREATURES,
    RESOURCE_DEFS,
    WORLD_SPOTS,
    gridToWorld,
    worldToGrid,
    biomeAt,
    dangerTierAt,
    isCenterDangerZone,
    isRiverTile,
    isBridgeCell,
    riverXAtGridY,
    computeGridRoute,
    getPlayerIdentity,
    getPlayerCastleCoord,
    relocatePlayerCastle,
    canRelocateTo,
    findSafeRelocateCoord,
    provider: WorldMapProvider
  };
})();
