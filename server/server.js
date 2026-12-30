const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 10000;
const DB_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_KEY);

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || 'https://carlossantana266-eng.github.io')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const ADMIN_USERS = new Set(
  (process.env.ADMIN_USERS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

const EXTRA_BLOCKLIST = (process.env.MODERATION_BLOCKLIST || '')
  .split(',')
  .map((s) => normalizeText(s))
  .filter(Boolean);

const BASE_BLOCKLIST = [
  'macaco', 'crioulo', 'nazista', 'estuprador', 'suicidio', 'se mata', 'favelado'
];

const PAGBANK_TOKEN = (process.env.PAGBANK_TOKEN || '').trim();
const PAGBANK_BASE_URL = (() => {
  const raw = String(process.env.PAGBANK_BASE_URL || '').trim();
  const match = raw.match(/https?:\/\/[^\s\]\)\"'<>]+/i);
  const candidate = match ? match[0] : (raw || 'https://sandbox.api.pagseguro.com');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin + parsed.pathname.replace(/\/orders\/?$/i, '').replace(/\/+$/, '');
    }
  } catch (_) {}
  return 'https://sandbox.api.pagseguro.com';
})();
const PAGBANK_WEBHOOK_SECRET = (process.env.PAGBANK_WEBHOOK_SECRET || '').trim();
const PAGBANK_WEBHOOK_URL_TOKEN = PAGBANK_WEBHOOK_SECRET
  ? crypto.createHmac('sha256', PAGBANK_WEBHOOK_SECRET).update('pagbank-webhook-url-v1').digest('hex').slice(0, 32)
  : '';
const PAGBANK_WEBHOOK_SHORT_TOKEN = PAGBANK_WEBHOOK_SECRET
  ? crypto.createHmac('sha256', PAGBANK_WEBHOOK_SECRET).update('pagbank-webhook-url-v2').digest('hex').slice(0, 20)
  : '';

// ---------- Ronin Saigon Testnet L2 (chain_id=202601 / 0x31769) ----------
const PAYMENTS_RONIN_ENABLED = String(process.env.PAYMENTS_RONIN_ENABLED || '').trim().toLowerCase() === 'true';
const RONIN_RPC_URL = String(process.env.RONIN_RPC_URL || '').trim();
const RONIN_CHAIN_ID = (() => {
  const n = Math.floor(Number(process.env.RONIN_CHAIN_ID || 202601));
  return Number.isFinite(n) && n > 0 ? n : 202601;
})();
const RONIN_CHAIN_HEX = '0x' + RONIN_CHAIN_ID.toString(16);
const RONIN_TREASURY_ADDRESS = String(process.env.RONIN_TREASURY_ADDRESS || '').trim().toLowerCase();
const RONIN_MIN_CONFIRMATIONS = (() => {
  const n = Math.floor(Number(process.env.RONIN_MIN_CONFIRMATIONS || 2));
  return Number.isFinite(n) && n >= 1 ? n : 2;
})();
const RONIN_ORDER_TTL_MS = (() => {
  const n = Math.floor(Number(process.env.RONIN_ORDER_TTL_MS || 900000));
  return Number.isFinite(n) && n >= 60000 ? n : 900000;
})();
const RONIN_EXPLORER_TX_BASE = 'https://saigon-explorer.roninchain.com/tx/';
const RONIN_ALLOW_PRECREATED_TX = String(process.env.RONIN_ALLOW_PRECREATED_TX || '').trim().toLowerCase() === 'true';
const RONIN_AUTO_SCAN_MAX_BLOCKS = 50;
const RONIN_AUTO_SCAN_TIMEOUT_MS = 8000;
const RONIN_AUTO_COOLDOWN_MS = 5000;
const roninAutoCooldown = new Map();

function isValidEvmAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || '').trim());
}

function isValidTxHash(hash) {
  return /^0x[a-fA-F0-9]{64}$/.test(String(hash || '').trim());
}

function parseWeiBigInt(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^0x[0-9a-fA-F]+$/.test(s)) return BigInt(s);
  if (/^\d+$/.test(s)) return BigInt(s);
  return null;
}

function parseRoninPriceMap(rawJson) {
  const out = Object.create(null);
  const src = String(rawJson || '').trim();
  if (!src) return out;
  try {
    const parsed = JSON.parse(src);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    Object.keys(parsed).forEach((itemId) => {
      const entry = parsed[itemId];
      if (!entry || typeof entry !== 'object') return;
      const weiStr = String(entry.priceWei ?? entry.wei ?? entry.expectedWei ?? '').trim();
      const weiBig = parseWeiBigInt(weiStr);
      if (weiBig === null || weiBig <= 0n) return;
      const gold = Math.max(0, Math.floor(Number(entry.gold ?? 0)));
      const vip = !!entry.vip;
      const label = String(entry.label || itemId).trim().slice(0, 80);
      out[itemId] = { itemId, label, priceWei: weiBig.toString(10), gold, vip };
    });
  } catch (_) {}
  return out;
}

const RONIN_PRICE_MAP = parseRoninPriceMap(process.env.RONIN_PRICE_MAP_JSON);

function isRoninReady() {
  return !!(
    PAYMENTS_RONIN_ENABLED &&
    RONIN_RPC_URL &&
    isValidEvmAddress(RONIN_TREASURY_ADDRESS) &&
    Object.keys(RONIN_PRICE_MAP).length > 0
  );
}

function getRoninPublicConfig() {
  return {
    enabled: PAYMENTS_RONIN_ENABLED,
    ready: isRoninReady(),
    chainId: RONIN_CHAIN_ID,
    chainHex: RONIN_CHAIN_HEX,
    treasuryAddress: isValidEvmAddress(RONIN_TREASURY_ADDRESS) ? RONIN_TREASURY_ADDRESS : '',
    minConfirmations: RONIN_MIN_CONFIRMATIONS,
    explorerTxBase: RONIN_EXPLORER_TX_BASE,
    catalog: RONIN_PRICE_MAP
  };
}

let roninRpcSeq = 1;
async function roninRpcCall(method, params, timeoutMs) {
  if (!RONIN_RPC_URL) {
    throw new Error('RONIN_RPC_URL não configurado.');
  }
  const resp = await fetch(RONIN_RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: roninRpcSeq++,
      method,
      params: Array.isArray(params) ? params : []
    }),
    signal: AbortSignal.timeout(Math.max(10, Math.min(Number(timeoutMs) || RONIN_AUTO_SCAN_TIMEOUT_MS, RONIN_AUTO_SCAN_TIMEOUT_MS)))
  });
  if (!resp.ok) {
    throw new Error('RPC Ronin respondeu HTTP ' + resp.status);
  }
  const data = await resp.json();
  if (data && data.error) {
    throw new Error('RPC Ronin erro: ' + (data.error.message || JSON.stringify(data.error)));
  }
  return data ? data.result : null;
}

async function verifyRoninTxOnChain(txHash, order, timeoutMs) {
  const cleanHash = String(txHash || '').trim().toLowerCase();
  const rpcDeadline = Date.now() + (Number(timeoutMs) > 0 ? Number(timeoutMs) : RONIN_AUTO_SCAN_TIMEOUT_MS);
  const rpc = (method, params) => roninRpcCall(method, params, Math.max(10, rpcDeadline - Date.now()));
  const chainIdHex = await rpc('eth_chainId', []);
  const chainIdBig = parseWeiBigInt(chainIdHex);
  if (chainIdBig === null || chainIdBig !== BigInt(RONIN_CHAIN_ID)) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'WRONG_CHAIN_ID',
      error: 'Rede RPC inválida: esperado chain_id=' + RONIN_CHAIN_ID + ' (' + RONIN_CHAIN_HEX + '), recebido ' + String(chainIdBig ?? chainIdHex) + '.'
    };
  }

  const tx = await rpc('eth_getTransactionByHash', [cleanHash]);
  if (!tx) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'TX_NOT_FOUND',
      error: 'Transação ainda não encontrada no RPC da Ronin Saigon L2.'
    };
  }

  const expectedTreasury = String(order.treasuryAddress || RONIN_TREASURY_ADDRESS).trim().toLowerCase();
  const txTo = String(tx.to || '').trim().toLowerCase();
  if (txTo !== expectedTreasury) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'WRONG_RECIPIENT',
      error: 'Destinatário inválido: a transação não foi enviada para a tesouraria oficial.'
    };
  }

  const txFrom = String(tx.from || '').trim().toLowerCase();
  const expectedFrom = String(order.walletAddress || '').trim().toLowerCase();
  if (!expectedFrom || txFrom !== expectedFrom) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'WRONG_SENDER',
      error: 'Carteira remetente divergente da carteira vinculada ao pedido.'
    };
  }

  const txValBig = parseWeiBigInt(tx.value);
  const expectedWeiBig = parseWeiBigInt(order.expectedWei);
  if (txValBig === null || expectedWeiBig === null || txValBig < expectedWeiBig) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'UNDERPAID',
      error: 'Valor transferido em wei é menor que o esperado para este pedido.'
    };
  }

  const receipt = await rpc('eth_getTransactionReceipt', [cleanHash]);
  if (!receipt || !receipt.blockNumber) {
    return { ok: true, confirming: true, confirmations: 0 };
  }

  if (String(receipt.status || '').toLowerCase() !== '0x1') {
    return {
      ok: false,
      httpStatus: 400,
      code: 'TX_REVERTED',
      status: 'FAILED',
      error: 'Transação falhou/revertida na blockchain (status != 0x1).'
    };
  }

  const receiptBlock = parseWeiBigInt(receipt.blockNumber);
  const minedBlock = receiptBlock === null ? null : await rpc('eth_getBlockByNumber', ['0x' + receiptBlock.toString(16), false]);
  const blockTimestamp = parseWeiBigInt(minedBlock && minedBlock.timestamp);
  const createdAt = Number(order.createdAt || 0);
  const expiresAt = Number(order.expiresAt || 0);
  if (blockTimestamp === null || !createdAt || !expiresAt) {
    return { ok: false, httpStatus: 400, code: 'TX_TIME_UNAVAILABLE', error: 'Não foi possível validar o horário do bloco da transação.' };
  }
  const minedAtMs = Number(blockTimestamp) * 1000;
  if ((!RONIN_ALLOW_PRECREATED_TX && minedAtMs < createdAt - 30000) || minedAtMs > expiresAt + 60000) {
    return { ok: false, httpStatus: 400, code: 'TX_OUTSIDE_ORDER_WINDOW', error: 'A transação foi minerada fora da janela de tempo permitida para este pedido.' };
  }
  const latestHex = await rpc('eth_blockNumber', []);
  const latestBlock = parseWeiBigInt(latestHex);
  if (latestBlock === null || receiptBlock === null || latestBlock < receiptBlock) {
    return { ok: true, confirming: true, confirmations: 0 };
  }
  const confirmations = Number((latestBlock - receiptBlock) + 1n);
  if (confirmations < RONIN_MIN_CONFIRMATIONS) {
    return { ok: true, confirming: true, confirmations };
  }

  return { ok: true, confirming: false, confirmations };
}

// Incremental automatic Ronin payment discovery (native RON transfers only).
async function scanRoninOrderForPayment(ord) {
  const refId = String(ord.referenceId || '');
  const now = Date.now();
  const cooldownUntil = roninAutoCooldown.get(refId) || 0;
  if (now < cooldownUntil) return { scanned: false, cooldown: true, nextCheckAt: cooldownUntil };
  roninAutoCooldown.set(refId, now + RONIN_AUTO_COOLDOWN_MS);
  if (roninAutoCooldown.size > 1000) {
    for (const [key, until] of roninAutoCooldown) if (until < now) roninAutoCooldown.delete(key);
  }

  if (String(ord.provider || '').toLowerCase() !== 'ronin' || String(ord.channel || '').toLowerCase() !== 'web') {
    return { scanned: false, webOnly: true };
  }
  const status = String(ord.status || '').toUpperCase();
  if (status === 'PAID') return { scanned: false, paid: true };
  if (!['PENDING', 'CONFIRMING'].includes(status)) return { scanned: false, terminal: true };
  if (Number(ord.expiresAt || 0) + 60000 < now) {
    await store.updateRoninOrder(refId, { status: 'EXPIRED' });
    return { scanned: false, expired: true };
  }

  const latestRaw = await roninRpcCall('eth_blockNumber', [], Math.max(10, deadline - Date.now()));
  const latest = parseWeiBigInt(latestRaw);
  if (latest === null) throw new Error('eth_blockNumber inválido');
  let start = ord.lastScannedBlock != null ? BigInt(ord.lastScannedBlock) + 1n : (ord.createdBlock != null && Number(ord.createdBlock) > 0 ? BigInt(ord.createdBlock) : (latest > 20n ? latest - 20n : 0n));
  if (start > latest) return { scanned: false, scanPending: false, latestBlock: latest.toString(), lastScannedBlock: ord.lastScannedBlock };
  const end = start + BigInt(RONIN_AUTO_SCAN_MAX_BLOCKS - 1) > latest ? latest : start + BigInt(RONIN_AUTO_SCAN_MAX_BLOCKS - 1);
  const deadline = Date.now() + RONIN_AUTO_SCAN_TIMEOUT_MS;
  const expectedFrom = String(ord.walletAddress || '').toLowerCase();
  const expectedTo = String(ord.treasuryAddress || RONIN_TREASURY_ADDRESS).toLowerCase();
  const expectedWei = parseWeiBigInt(ord.expectedWei);
  let scannedTo = start - 1n;

  for (let blockNo = start; blockNo <= end; blockNo++) {
    if (Date.now() >= deadline) break;
    const block = await roninRpcCall('eth_getBlockByNumber', ['0x' + blockNo.toString(16), true], Math.max(10, deadline - Date.now()));
    const txs = block && Array.isArray(block.transactions) ? block.transactions : [];
    let interrupted = false;
    for (const tx of txs) {
      if (Date.now() >= deadline) { interrupted = true; break; }
      if (!tx || typeof tx !== 'object' || !tx.hash) continue;
      if (String(tx.from || '').toLowerCase() !== expectedFrom || String(tx.to || '').toLowerCase() !== expectedTo) continue;
      const value = parseWeiBigInt(tx.value);
      if (value === null || expectedWei === null || value < expectedWei) continue;
      const txHash = String(tx.hash).toLowerCase();
      const reused = await store.findRoninOrderByTxHash(txHash);
      if (reused && reused.referenceId !== refId) continue;
      const check = await verifyRoninTxOnChain(txHash, ord, Math.max(10, deadline - Date.now()));
      if (!check.ok) continue;
      if (check.confirming) {
        await store.updateRoninOrder(refId, { status: 'CONFIRMING', tx_hash: txHash, confirmations: Number(check.confirmations || 0), last_scanned_block: scannedTo.toString() });
        return { scanned: true, found: true, confirming: true, txHash, confirmations: Number(check.confirmations || 0), lastScannedBlock: scannedTo.toString(), latestBlock: latest.toString(), scanPending: scannedTo < latest };
      }
      const item = RONIN_PRICE_MAP[ord.packageId] || { gold: 0, vip: false };
      const done = await store.completeOrder(refId, item.gold, !!item.vip);
      if (done.status !== 'ok' && done.status !== 'duplicate') {
        return { scanned: true, found: true, creditError: done.status, txHash, lastScannedBlock: scannedTo.toString(), latestBlock: latest.toString(), scanPending: scannedTo < latest };
      }
      await store.updateRoninOrder(refId, { status: 'PAID', tx_hash: txHash, confirmations: Number(check.confirmations || RONIN_MIN_CONFIRMATIONS), paid_at: Date.now(), last_scanned_block: scannedTo.toString() });
      return { scanned: true, found: true, paid: true, alreadyPaid: done.status === 'duplicate', txHash, confirmations: Number(check.confirmations || RONIN_MIN_CONFIRMATIONS), lastScannedBlock: blockNo.toString(), latestBlock: latest.toString(), scanPending: blockNo < latest };
    }
    if (interrupted) break; // deadline reached mid-block; leave cursor before it to avoid skipping txs
    scannedTo = blockNo;
  }

  if (scannedTo >= start) await store.updateRoninOrder(refId, { last_scanned_block: scannedTo.toString() });
  return { scanned: scannedTo >= start, found: false, lastScannedBlock: scannedTo >= start ? scannedTo.toString() : (ord.lastScannedBlock == null ? null : String(ord.lastScannedBlock)), latestBlock: latest.toString(), scanPending: scannedTo < latest };
}

const OAUTH_PROVIDERS = {
  google: {
    label: 'Google',
    clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scope: 'openid email profile'
  },
  discord: {
    label: 'Discord',
    clientId: (process.env.DISCORD_CLIENT_ID || '').trim(),
    clientSecret: (process.env.DISCORD_CLIENT_SECRET || '').trim(),
    authUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    userUrl: 'https://discord.com/api/users/@me',
    scope: 'identify email'
  },
  github: {
    label: 'GitHub',
    clientId: (process.env.GITHUB_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userUrl: 'https://api.github.com/user',
    scope: 'read:user user:email'
  }
};

const CATALOG_GOLD = {
  pack_farm: { price: 250, res: 3000 },
  pack_war: { price: 600, res: 8000 },
  pack_imperial: { price: 2500, res: 25000 },
  pack_mega: { price: 6000, res: 70000 }
};

const CATALOG_BRL = {
  brl_1000: { label: '1.000 Ouro Real', amountCents: 490, gold: 1000 },
  brl_5000: { label: '5.000 Ouro Real', amountCents: 1990, gold: 5000 },
  brl_15000: { label: '15.000 Ouro Real + VIP', amountCents: 4990, gold: 15000, vip: true }
};

const CATALOG_ARMY = {
  army_small: { label: 'Milícia (+150 Poder)', price: 250, power: 150 },
  army_medium: { label: 'Cavaleiros (+700 Poder)', price: 1000, power: 700 },
  army_big: { label: 'Legião Real (+2.500 Poder)', price: 3000, power: 2500 }
};

const ALLOWED_AVATARS = [
  '👑', '⚔️', '🛡️', '🐉', '🐺', '🦁', '🏰', '🏹',
  '🔥', '💀', '🦅', '🗡️', '🧙', '⚜️', '💎', '🐻'
];

const ALLOWED_FRAMES = [
  '#38bdf8', '#facc15', '#ef4444', '#22c55e', '#a855f7', '#f97316'
];

const DEFAULT_TERRITORIES = [
  { id: 't_gelo',    name: 'Pico de Gelo',       icon: '❄️', region: 'Norte Gelado',    grid_x: 0, grid_y: 0, tier: 1, defense_bonus: 10, income_gold: 100, income_res: 200, garrison_power: 600 },
  { id: 't_corvo',   name: 'Ninho do Corvo',     icon: '🦅', region: 'Norte Gelado',    grid_x: 1, grid_y: 0, tier: 2, defense_bonus: 18, income_gold: 180, income_res: 260, garrison_power: 1200 },
  { id: 't_lobo',    name: 'Floresta dos Lobos', icon: '🐺', region: 'Norte Gelado',    grid_x: 2, grid_y: 0, tier: 1, defense_bonus: 12, income_gold: 110, income_res: 220, garrison_power: 750 },
  { id: 't_ferro',   name: 'Minas de Ferro',     icon: '⛏️', region: 'Coração do Reino',grid_x: 0, grid_y: 1, tier: 2, defense_bonus: 15, income_gold: 170, income_res: 350, garrison_power: 1100 },
  { id: 't_trono',   name: 'Cidadela do Trono',  icon: '👑', region: 'Coração do Reino',grid_x: 1, grid_y: 1, tier: 3, defense_bonus: 30, income_gold: 450, income_res: 600, garrison_power: 2800 },
  { id: 't_ouro',    name: 'Vale Dourado',       icon: '🪙', region: 'Coração do Reino',grid_x: 2, grid_y: 1, tier: 2, defense_bonus: 15, income_gold: 260, income_res: 200, garrison_power: 1300 },
  { id: 't_muralha', name: 'Bastião de Pedra',   icon: '🛡️', region: 'Fronteira Média', grid_x: 0, grid_y: 2, tier: 2, defense_bonus: 25, income_gold: 160, income_res: 280, garrison_power: 1400 },
  { id: 't_ponte',   name: 'Ponte de Sangue',    icon: '🌉', region: 'Fronteira Média', grid_x: 1, grid_y: 2, tier: 2, defense_bonus: 20, income_gold: 210, income_res: 260, garrison_power: 1500 },
  { id: 't_vinha',   name: 'Campos Férteis',     icon: '🌾', region: 'Fronteira Média', grid_x: 2, grid_y: 2, tier: 1, defense_bonus: 8,  income_gold: 90,  income_res: 300, garrison_power: 550 },
  { id: 't_porto',   name: 'Porto Rubro',        icon: '⚓', region: 'Costa Sul',       grid_x: 0, grid_y: 3, tier: 2, defense_bonus: 16, income_gold: 230, income_res: 240, garrison_power: 1250 },
  { id: 't_vulcao',  name: 'Forja de Brasa',     icon: '🌋', region: 'Costa Sul',       grid_x: 1, grid_y: 3, tier: 3, defense_bonus: 24, income_gold: 320, income_res: 500, garrison_power: 2200 },
  { id: 't_pantano', name: 'Pântano do Dragão',  icon: '🐉', region: 'Costa Sul',       grid_x: 2, grid_y: 3, tier: 3, defense_bonus: 26, income_gold: 350, income_res: 450, garrison_power: 2500 }
];

const TERRITORY_BASE_GARRISON = {};
DEFAULT_TERRITORIES.forEach((t) => { TERRITORY_BASE_GARRISON[t.id] = t.garrison_power; });

const SHIELD_MS = 15 * 60 * 1000;
const ATTACK_COOLDOWN_MS = 10 * 1000;
const DM_COOLDOWN_MS = 1500;
const COLLECT_MIN_MS = 60 * 1000;
const COLLECT_CAP_HOURS = 24;
const MAX_GARRISON = 50000;
const MAX_REINFORCE_GOLD = 10000;

const CASTLE_WALL_MAX = 25;
const CASTLE_WALL_DEF_PCT_PER_LVL = 5;
const CASTLE_WALL_POWER_BONUS = 40;
const CASTLE_RECOVERY_SHIELD_MS = 30 * 60 * 1000;
const CASTLE_ATTACK_COOLDOWN_MS = 30 * 1000;
const CASTLE_PAIR_COOLDOWN_MS = 10 * 60 * 1000;
const CASTLE_LOOT_GOLD_PCT = 0.10;
const CASTLE_LOOT_GOLD_CAP = 1500;
const CASTLE_LOOT_RES_PCT = 0.15;
const CASTLE_LOOT_RES_CAP = 2000;
const CASTLE_DEFENSE_TROPHY_GOLD = 50;

const CASTLE_SHIELDS = {
  shield_2h:  { label: 'Escudo 2 horas',  durationMs: 2  * 3600 * 1000, price: 200 },
  shield_6h:  { label: 'Escudo 6 horas',  durationMs: 6  * 3600 * 1000, price: 500 },
  shield_24h: { label: 'Escudo 24 horas', durationMs: 24 * 3600 * 1000, price: 1500 }
};

function wallUpgradeCost(level) {
  const lvl = Math.max(1, Math.min(CASTLE_WALL_MAX, Math.floor(Number(level) || 1)));
  return lvl * 350;
}

const chatRate = new Map();
const dmRate = new Map();
const attackRate = new Map();
const castleAttackRate = new Map();
const castlePairRate = new Map();
const lastSeenTouch = new Map();
let healthCache = { checkedAt: 0, ready: !USE_SUPABASE, v4Ready: !USE_SUPABASE, v5Ready: !USE_SUPABASE, error: '' };

function defaultResources() {
  return { food: 1000, wood: 1000, stone: 1000, iron: 1000 };
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isModeratedMessage(text) {
  const norm = normalizeText(text);
  if (!norm) return true;
  const all = BASE_BLOCKLIST.concat(EXTRA_BLOCKLIST);
  for (let i = 0; i < all.length; i++) {
    const term = all[i];
    if (term && norm.includes(term)) return true;
  }
  return false;
}

function containsBlockedTerm(text) {
  const norm = normalizeText(text);
  if (!norm) return false;
  const all = BASE_BLOCKLIST.concat(EXTRA_BLOCKLIST);
  for (let i = 0; i < all.length; i++) {
    const term = all[i];
    if (term && norm.includes(term)) return true;
  }
  return false;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function validUsername(name) {
  return /^[a-z0-9_@.-]{3,32}$/.test(String(name || ''));
}

function sanitizeAvatarUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length > 250 || /\s/.test(s)) {
    const err = new Error('URL de avatar inválida (use link https:// com até 250 caracteres).');
    err.status = 400;
    throw err;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:') throw new Error('https');
    return parsed.toString();
  } catch (_) {
    const err = new Error('O link do avatar precisa começar com https://');
    err.status = 400;
    throw err;
  }
}

function pairUsers(a, b) {
  const x = String(a || '').trim().toLowerCase();
  const y = String(b || '').trim().toLowerCase();
  return x < y ? [x, y] : [y, x];
}

function convKey(a, b) {
  const p = pairUsers(a, b);
  return p[0] + '|' + p[1];
}

function pgQuote(val) {
  return '"' + String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

// ---------- Camada de Persistência (Supabase REST ou fallback local) ----------

function rowToUser(row) {
  if (!row) return null;
  return {
    username: String(row.username),
    email: String(row.email || ''),
    salt: String(row.salt || ''),
    passwordHash: String(row.password_hash || ''),
    authProvider: String(row.auth_provider || 'local'),
    oauth: row.oauth && typeof row.oauth === 'object' ? row.oauth : {},
    gold: Number(row.gold) || 0,
    resources: row.resources && typeof row.resources === 'object' ? row.resources : defaultResources(),
    power: Number(row.power) || 0,
    vip: !!row.vip,
    snapshot: row.snapshot && typeof row.snapshot === 'object' ? row.snapshot : {},
    createdAt: Number(row.created_at) || 0,
    displayName: String(row.display_name || ''),
    bio: String(row.bio || ''),
    avatar: String(row.avatar || '👑'),
    avatarUrl: String(row.avatar_url || ''),
    clanTag: String(row.clan_tag || ''),
    frameColor: String(row.frame_color || '#38bdf8'),
    wins: Number(row.wins) || 0,
    losses: Number(row.losses) || 0,
    lastSeen: Number(row.last_seen) || 0,
    castleShieldUntil: Number(row.castle_shield_until) || 0,
    castleWallLevel: Math.max(1, Math.min(CASTLE_WALL_MAX, Number(row.castle_wall_level) || 1)),
    lastAttackedAt: Number(row.last_attacked_at) || 0,
    lastAttackedBy: String(row.last_attacked_by || '')
  };
}

function userToRow(user) {
  return {
    username: String(user.username),
    email: String(user.email || '').trim().toLowerCase(),
    salt: String(user.salt || ''),
    password_hash: String(user.passwordHash || ''),
    auth_provider: String(user.authProvider || 'local'),
    oauth: user.oauth && typeof user.oauth === 'object' ? user.oauth : {},
    gold: Math.floor(Number(user.gold) || 0),
    resources: user.resources && typeof user.resources === 'object' ? user.resources : defaultResources(),
    power: Math.floor(Number(user.power) || 0),
    vip: !!user.vip,
    snapshot: user.snapshot && typeof user.snapshot === 'object' ? user.snapshot : {},
    created_at: Number(user.createdAt) || Date.now(),
    display_name: String(user.displayName || ''),
    bio: String(user.bio || ''),
    avatar: String(user.avatar || '👑'),
    avatar_url: String(user.avatarUrl || ''),
    clan_tag: String(user.clanTag || ''),
    frame_color: String(user.frameColor || '#38bdf8'),
    wins: Math.floor(Number(user.wins) || 0),
    losses: Math.floor(Number(user.losses) || 0),
    last_seen: Number(user.lastSeen) || Date.now(),
    castle_shield_until: Number(user.castleShieldUntil) || 0,
    castle_wall_level: Math.max(1, Math.min(CASTLE_WALL_MAX, Math.floor(Number(user.castleWallLevel) || 1))),
    last_attacked_at: Number(user.lastAttackedAt) || 0,
    last_attacked_by: String(user.lastAttackedBy || '')
  };
}

function rowToTerritory(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    icon: String(r.icon || '🏰'),
    region: String(r.region || 'Reino'),
    gridX: Number(r.grid_x) || 0,
    gridY: Number(r.grid_y) || 0,
    tier: Number(r.tier) || 1,
    defenseBonus: Number(r.defense_bonus) || 0,
    incomeGold: Number(r.income_gold) || 0,
    incomeRes: Number(r.income_res) || 0,
    owner: r.owner ? String(r.owner) : '',
    garrisonPower: Number(r.garrison_power) || 0,
    capturedAt: Number(r.captured_at) || 0,
    shieldUntil: Number(r.shield_until) || 0,
    lastCollectAt: Number(r.last_collect_at) || 0
  };
}

function rowToBattle(r) {
  return {
    id: Number(r.id) || 0,
    territoryId: String(r.territory_id || ''),
    territoryName: String(r.territory_name || ''),
    attacker: String(r.attacker || ''),
    defender: String(r.defender || ''),
    attackerPower: Number(r.attacker_power) || 0,
    defenderPower: Number(r.defender_power) || 0,
    winner: String(r.winner || ''),
    goldReward: Number(r.gold_reward) || 0,
    at: Number(r.at) || 0
  };
}

function rowToCastleAttack(r) {
  return {
    id: Number(r.id) || 0,
    attacker: String(r.attacker || ''),
    defender: String(r.defender || ''),
    attackerPower: Number(r.attacker_power) || 0,
    defenderPower: Number(r.defender_power) || 0,
    wallLevel: Math.max(1, Number(r.wall_level) || 1),
    reinforceGold: Number(r.reinforce_gold) || 0,
    winner: String(r.winner || ''),
    lootGold: Number(r.loot_gold) || 0,
    lootFood: Number(r.loot_food) || 0,
    lootWood: Number(r.loot_wood) || 0,
    lootStone: Number(r.loot_stone) || 0,
    lootIron: Number(r.loot_iron) || 0,
    at: Number(r.at) || 0
  };
}

function supabaseHeaders(extra) {
  const headers = Object.assign({
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json'
  }, extra || {});
  if (!SUPABASE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + SUPABASE_KEY;
  }
  return headers;
}

async function supabaseRequest(endpoint, options) {
  options = options || {};
  const init = {
    method: options.method || 'GET',
    headers: supabaseHeaders(options.headers),
    signal: AbortSignal.timeout(options.timeoutMs || 10000)
  };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch(SUPABASE_URL + endpoint, init);
  } catch (netErr) {
    const err = new Error('Falha ao conectar ao Supabase: ' + (netErr.message || 'erro de rede'));
    err.status = 503;
    err.dbError = true;
    throw err;
  }
  if (res.status === 204) return null;
  const raw = await res.text();
  let data = null;
  if (raw) {
    try { data = JSON.parse(raw); } catch (_) { data = { message: raw }; }
  }
  if (!res.ok) {
    let msg = (data && (data.message || data.error || data.details || data.hint)) || ('Erro Supabase HTTP ' + res.status);
    const code = data && data.code;
    if (
      (code === '42P01' || code === '42703' || code === 'PGRST202' || code === 'PGRST204' || code === 'PGRST205') &&
      /(tds_friends|tds_dm|tds_territories|tds_battles|tds_castle_attacks|tds_apply_castle_raid_victory|display_name|avatar_url|clan_tag|frame_color|last_seen|castle_shield_until|castle_wall_level|last_attacked)/i.test(String(msg))
    ) {
      msg = 'Execute o script supabase-v5.sql no SQL Editor do Supabase para ativar este recurso.';
    }
    const err = new Error(String(msg));
    err.status = res.status;
    err.code = code;
    err.dbError = true;
    throw err;
  }
  return data;
}

// Fallback local em arquivo JSON (usado apenas se SUPABASE_URL/KEY não estiverem definidos)
function defaultLocalTerritories() {
  return DEFAULT_TERRITORIES.map((t) => Object.assign({}, t, {
    owner: null,
    captured_at: 0,
    shield_until: 0,
    last_collect_at: 0
  }));
}

function ensureDbFile() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({
      users: {},
      chat: [],
      orders: {},
      processedOrders: [],
      friends: [],
      dm: [],
      dmSeq: 0,
      territories: defaultLocalTerritories(),
      battles: [],
      battleSeq: 0,
      castleAttacks: [],
      castleAttackSeq: 0
    }, null, 2));
  }
}

function readLocalDb() {
  ensureDbFile();
  try {
    const d = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!d.users) d.users = {};
    if (!Array.isArray(d.chat)) d.chat = [];
    if (!d.orders) d.orders = {};
    if (!Array.isArray(d.processedOrders)) d.processedOrders = [];
    if (!Array.isArray(d.friends)) d.friends = [];
    if (!Array.isArray(d.dm)) d.dm = [];
    if (!d.dmSeq) d.dmSeq = d.dm.length;
    if (!Array.isArray(d.territories) || !d.territories.length) d.territories = defaultLocalTerritories();
    if (!Array.isArray(d.battles)) d.battles = [];
    if (!d.battleSeq) d.battleSeq = d.battles.length;
    if (!Array.isArray(d.castleAttacks)) d.castleAttacks = [];
    if (!d.castleAttackSeq) d.castleAttackSeq = d.castleAttacks.length;
    return d;
  } catch (_) {
    return {
      users: {}, chat: [], orders: {}, processedOrders: [],
      friends: [], dm: [], dmSeq: 0, territories: defaultLocalTerritories(), battles: [], battleSeq: 0,
      castleAttacks: [], castleAttackSeq: 0
    };
  }
}

function writeLocalDb(db) {
  ensureDbFile();
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

const store = {
  async checkHealth(force) {
    if (!USE_SUPABASE) return { db: 'local-file', dbReady: true, v4Ready: true, v5Ready: true, persistent: false };
    if (!force && Date.now() - healthCache.checkedAt < 20000) {
      return {
        db: 'supabase',
        dbReady: healthCache.ready,
        v4Ready: healthCache.v4Ready,
        v5Ready: healthCache.v5Ready,
        persistent: true,
        dbError: healthCache.ready ? undefined : healthCache.error
      };
    }
    let ready = false;
    let v4Ready = false;
    let v5Ready = false;
    let errText = '';
    try {
      await supabaseRequest('/rest/v1/tds_users?select=username&limit=1', { timeoutMs: 4000 });
      ready = true;
      try {
        await supabaseRequest('/rest/v1/tds_territories?select=id&limit=1', { timeoutMs: 3000 });
        await supabaseRequest('/rest/v1/tds_users?select=username,display_name&limit=1', { timeoutMs: 3000 });
        v4Ready = true;
      } catch (_) {
        v4Ready = false;
      }
      if (v4Ready) {
        try {
          await supabaseRequest('/rest/v1/tds_castle_attacks?select=id&limit=1', { timeoutMs: 3000 });
          await supabaseRequest('/rest/v1/tds_users?select=username,castle_wall_level,castle_shield_until&limit=1', { timeoutMs: 3000 });
          v5Ready = true;
        } catch (_) {
          v5Ready = false;
        }
      }
    } catch (err) {
      ready = false;
      errText = err.message || 'indisponivel';
    }
    healthCache = { checkedAt: Date.now(), ready, v4Ready, v5Ready, error: errText };
    return {
      db: 'supabase',
      dbReady: ready,
      v4Ready,
      v5Ready,
      persistent: true,
      dbError: ready ? undefined : errText
    };
  },

  async getUser(username) {
    const key = String(username || '').trim().toLowerCase();
    if (!key) return null;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.users[key] || null;
    }
    const rows = await supabaseRequest('/rest/v1/tds_users?select=*&username=eq.' + encodeURIComponent(key) + '&limit=1');
    return Array.isArray(rows) && rows[0] ? rowToUser(rows[0]) : null;
  },

  async getUsersByNames(usernames) {
    const unique = Array.from(new Set((usernames || []).map((u) => String(u || '').trim().toLowerCase()).filter(Boolean)));
    const map = new Map();
    if (!unique.length) return map;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      unique.forEach((u) => { if (db.users[u]) map.set(u, db.users[u]); });
      return map;
    }
    const inList = unique.slice(0, 100).map(pgQuote).join(',');
    const sel = 'username,email,gold,power,vip,display_name,bio,avatar,avatar_url,clan_tag,frame_color,wins,losses,last_seen,created_at,castle_shield_until,castle_wall_level,last_attacked_at,last_attacked_by';
    let rows;
    try {
      rows = await supabaseRequest('/rest/v1/tds_users?select=' + sel + '&username=in.(' + encodeURIComponent(inList) + ')');
    } catch (_) {
      const selBasic = 'username,email,gold,power,vip,display_name,bio,avatar,avatar_url,clan_tag,frame_color,wins,losses,last_seen,created_at';
      rows = await supabaseRequest('/rest/v1/tds_users?select=' + selBasic + '&username=in.(' + encodeURIComponent(inList) + ')');
    }
    if (Array.isArray(rows)) {
      rows.forEach((r) => {
        const u = rowToUser(r);
        if (u) map.set(u.username, u);
      });
    }
    return map;
  },

  async searchUsers(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return Object.values(db.users)
        .filter((u) => !q || u.username.includes(q) || String(u.displayName || '').toLowerCase().includes(q) || String(u.clanTag || '').toLowerCase().includes(q))
        .sort((a, b) => (b.power || 0) - (a.power || 0))
        .slice(0, 20);
    }
    const sel = 'username,email,gold,power,vip,display_name,bio,avatar,avatar_url,clan_tag,frame_color,wins,losses,last_seen,created_at';
    if (!q) {
      const rows = await supabaseRequest('/rest/v1/tds_users?select=' + sel + '&order=power.desc&limit=20');
      return Array.isArray(rows) ? rows.map(rowToUser) : [];
    }
    const clean = q.replace(/[%*,()]/g, '');
    if (!clean) return [];
    const byUser = await supabaseRequest(
      '/rest/v1/tds_users?select=' + sel + '&username=ilike.' + encodeURIComponent('*' + clean + '*') + '&order=power.desc&limit=15'
    );
    const byName = await supabaseRequest(
      '/rest/v1/tds_users?select=' + sel + '&display_name=ilike.' + encodeURIComponent('*' + clean + '*') + '&order=power.desc&limit=15'
    ).catch(() => []);
    const seen = new Set();
    const out = [];
    [].concat(Array.isArray(byUser) ? byUser : [], Array.isArray(byName) ? byName : []).forEach((r) => {
      if (r && !seen.has(r.username)) {
        seen.add(r.username);
        out.push(rowToUser(r));
      }
    });
    return out.slice(0, 20);
  },

  async usernameExists(username) {
    const u = await this.getUser(username);
    return !!u;
  },

  async findUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return Object.values(db.users).find((u) => u && u.email && u.email.toLowerCase() === clean) || null;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_users?select=*&email=eq.' + encodeURIComponent(clean) + '&order=created_at.asc&limit=1'
    );
    return Array.isArray(rows) && rows[0] ? rowToUser(rows[0]) : null;
  },

  async findUserByOAuth(providerKey, providerId) {
    const idStr = String(providerId || '');
    if (!providerKey || !idStr) return null;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return Object.values(db.users).find((u) => u && u.oauth && u.oauth[providerKey] === idStr) || null;
    }
    const filter = JSON.stringify({ [providerKey]: idStr });
    const rows = await supabaseRequest(
      '/rest/v1/tds_users?select=*&oauth=cs.' + encodeURIComponent(filter) + '&limit=1'
    );
    return Array.isArray(rows) && rows[0] ? rowToUser(rows[0]) : null;
  },

  async createUser(userObj) {
    const filled = Object.assign({
      createdAt: Date.now(),
      displayName: '',
      bio: '',
      avatar: '👑',
      avatarUrl: '',
      clanTag: '',
      frameColor: '#38bdf8',
      wins: 0,
      losses: 0,
      lastSeen: Date.now(),
      castleShieldUntil: 0,
      castleWallLevel: 1,
      lastAttackedAt: 0,
      lastAttackedBy: ''
    }, userObj);
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      if (db.users[filled.username]) {
        const err = new Error('Usuário já existe.');
        err.status = 409;
        throw err;
      }
      db.users[filled.username] = filled;
      writeLocalDb(db);
      return filled;
    }
    try {
      const rows = await supabaseRequest('/rest/v1/tds_users', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: userToRow(filled)
      });
      return Array.isArray(rows) && rows[0] ? rowToUser(rows[0]) : filled;
    } catch (err) {
      if (err.status === 409 || err.code === '23505') {
        const conflict = new Error('Usuário já existe.');
        conflict.status = 409;
        throw conflict;
      }
      // Fallback caso migracao v4 ainda nao tenha sido rodada no Supabase
      if (err.code === '42703' || err.code === 'PGRST204') {
        const basic = userToRow(filled);
        delete basic.display_name;
        delete basic.bio;
        delete basic.avatar;
        delete basic.avatar_url;
        delete basic.clan_tag;
        delete basic.frame_color;
        delete basic.wins;
        delete basic.losses;
        delete basic.last_seen;
        delete basic.castle_shield_until;
        delete basic.castle_wall_level;
        delete basic.last_attacked_at;
        delete basic.last_attacked_by;
        const rows2 = await supabaseRequest('/rest/v1/tds_users', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: basic
        });
        return Array.isArray(rows2) && rows2[0] ? rowToUser(rows2[0]) : filled;
      }
      throw err;
    }
  },

  async updateUser(username, patch) {
    const key = String(username || '').trim().toLowerCase();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      if (!db.users[key]) return null;
      Object.assign(db.users[key], patch);
      writeLocalDb(db);
      return db.users[key];
    }
    const rowPatch = {};
    if (patch.email !== undefined) rowPatch.email = String(patch.email || '').trim().toLowerCase();
    if (patch.oauth !== undefined) rowPatch.oauth = patch.oauth;
    if (patch.vip !== undefined) rowPatch.vip = !!patch.vip;
    if (patch.snapshot !== undefined) rowPatch.snapshot = patch.snapshot;
    if (patch.resources !== undefined) rowPatch.resources = patch.resources;
    if (patch.power !== undefined) rowPatch.power = Math.floor(Number(patch.power) || 0);
    if (patch.gold !== undefined) rowPatch.gold = Math.floor(Number(patch.gold) || 0);
    if (patch.displayName !== undefined) rowPatch.display_name = String(patch.displayName || '');
    if (patch.bio !== undefined) rowPatch.bio = String(patch.bio || '');
    if (patch.avatar !== undefined) rowPatch.avatar = String(patch.avatar || '👑');
    if (patch.avatarUrl !== undefined) rowPatch.avatar_url = String(patch.avatarUrl || '');
    if (patch.clanTag !== undefined) rowPatch.clan_tag = String(patch.clanTag || '');
    if (patch.frameColor !== undefined) rowPatch.frame_color = String(patch.frameColor || '#38bdf8');
    if (patch.wins !== undefined) rowPatch.wins = Math.floor(Number(patch.wins) || 0);
    if (patch.losses !== undefined) rowPatch.losses = Math.floor(Number(patch.losses) || 0);
    if (patch.lastSeen !== undefined) rowPatch.last_seen = Number(patch.lastSeen) || Date.now();
    if (patch.castleShieldUntil !== undefined) rowPatch.castle_shield_until = Math.max(0, Math.floor(Number(patch.castleShieldUntil) || 0));
    if (patch.castleWallLevel !== undefined) rowPatch.castle_wall_level = Math.max(1, Math.min(CASTLE_WALL_MAX, Math.floor(Number(patch.castleWallLevel) || 1)));
    if (patch.lastAttackedAt !== undefined) rowPatch.last_attacked_at = Math.max(0, Math.floor(Number(patch.lastAttackedAt) || 0));
    if (patch.lastAttackedBy !== undefined) rowPatch.last_attacked_by = String(patch.lastAttackedBy || '');

    const rows = await supabaseRequest(
      '/rest/v1/tds_users?username=eq.' + encodeURIComponent(key),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: rowPatch
      }
    );
    return Array.isArray(rows) && rows[0] ? rowToUser(rows[0]) : null;
  },

  touchLastSeen(username) {
    const key = String(username || '').trim().toLowerCase();
    if (!key) return;
    const now = Date.now();
    const prev = lastSeenTouch.get(key) || 0;
    if (now - prev < 60000) return;
    lastSeenTouch.set(key, now);
    this.updateUser(key, { lastSeen: now }).catch(() => {});
  },

  async adjustGold(username, goldDelta, setVip, resDelta) {
    const key = String(username || '').trim().toLowerCase();
    const delta = Math.floor(Number(goldDelta) || 0);
    const rDelta = Math.floor(Number(resDelta) || 0);
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const user = db.users[key];
      if (!user) return { status: 'not_found' };
      if (delta < 0 && user.gold < Math.abs(delta)) return { status: 'insufficient' };
      user.gold += delta;
      if (setVip) user.vip = true;
      if (rDelta > 0) {
        if (!user.resources) user.resources = defaultResources();
        ['food', 'wood', 'stone', 'iron'].forEach((k) => {
          user.resources[k] = (Number(user.resources[k]) || 0) + rDelta;
        });
      }
      writeLocalDb(db);
      return { status: 'ok', user };
    }
    const rows = await supabaseRequest('/rest/v1/rpc/tds_adjust_gold', {
      method: 'POST',
      body: {
        p_username: key,
        p_gold_delta: delta,
        p_set_vip: !!setVip,
        p_res_delta: rDelta
      }
    });
    if (Array.isArray(rows) && rows[0]) {
      return { status: 'ok', user: rowToUser(rows[0]) };
    }
    const exists = await this.usernameExists(key);
    return { status: exists ? 'insufficient' : 'not_found' };
  },

  async getRanking() {
    let rows;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      rows = Object.values(db.users)
        .sort((a, b) => (b.power || 0) - (a.power || 0) || (b.gold || 0) - (a.gold || 0))
        .slice(0, 20);
    } else {
      try {
        const raw = await supabaseRequest(
          '/rest/v1/tds_users?select=username,email,power,gold,vip,display_name,avatar,avatar_url,clan_tag,frame_color,wins,losses,last_seen,castle_shield_until,castle_wall_level&order=power.desc,gold.desc&limit=20'
        );
        rows = Array.isArray(raw) ? raw.map(rowToUser) : [];
      } catch (_) {
        const rawFallback = await supabaseRequest(
          '/rest/v1/tds_users?select=username,email,power,gold,vip&order=power.desc,gold.desc&limit=20'
        );
        rows = Array.isArray(rawFallback) ? rawFallback.map(rowToUser) : [];
      }
    }
    let terrCounts = new Map();
    try {
      const allT = await this.getTerritoriesRaw();
      allT.forEach((t) => {
        if (t.owner) terrCounts.set(t.owner, (terrCounts.get(t.owner) || 0) + 1);
      });
    } catch (_) {}
    return rows.map((u) => {
      const card = publicCard(u);
      card.territoriesCount = terrCounts.get(u.username) || 0;
      return card;
    });
  },

  async getChat() {
    let msgs;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      msgs = db.chat.slice(-40);
    } else {
      const rows = await supabaseRequest('/rest/v1/tds_chat?select=id,username,vip,text,at&order=id.desc&limit=40');
      msgs = (Array.isArray(rows) ? rows : [])
        .reverse()
        .map((r) => ({
          user: r.username,
          vip: !!r.vip,
          text: r.text,
          at: Number(r.at) || 0
        }));
    }
    try {
      const userMap = await this.getUsersByNames(msgs.map((m) => m.user));
      return msgs.map((m) => {
        const u = userMap.get(m.user);
        return Object.assign({}, m, u ? {
          displayName: u.displayName || '',
          avatar: u.avatar || '👑',
          avatarUrl: u.avatarUrl || '',
          clanTag: u.clanTag || '',
          frameColor: u.frameColor || '#38bdf8',
          isAdmin: isAdminUser(u)
        } : {});
      });
    } catch (_) {
      return msgs;
    }
  },

  async addChatMessage(entry) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.chat.push(entry);
      if (db.chat.length > 80) db.chat = db.chat.slice(-80);
      writeLocalDb(db);
      return this.getChat();
    }
    const rows = await supabaseRequest('/rest/v1/tds_chat', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        username: entry.user,
        vip: !!entry.vip,
        text: entry.text,
        at: entry.at
      }
    });
    const inserted = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (inserted && inserted.id && Math.random() < 0.1) {
      const cutoff = Number(inserted.id) - 200;
      if (cutoff > 0) {
        supabaseRequest('/rest/v1/tds_chat?id=lt.' + cutoff, { method: 'DELETE' }).catch(() => {});
      }
    }
    return this.getChat();
  },

  // ---------- Amigos ----------
  async getFriendRelationsFor(username) {
    const me = String(username || '').trim().toLowerCase();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.friends.filter((f) => f.user_a === me || f.user_b === me);
    }
    const [asA, asB] = await Promise.all([
      supabaseRequest('/rest/v1/tds_friends?select=*&user_a=eq.' + encodeURIComponent(me)),
      supabaseRequest('/rest/v1/tds_friends?select=*&user_b=eq.' + encodeURIComponent(me))
    ]);
    return [].concat(Array.isArray(asA) ? asA : [], Array.isArray(asB) ? asB : []);
  },

  async getFriendshipBetween(a, b) {
    const [ua, ub] = pairUsers(a, b);
    if (ua === ub) return null;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.friends.find((f) => f.user_a === ua && f.user_b === ub) || null;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_friends?select=*&user_a=eq.' + encodeURIComponent(ua) + '&user_b=eq.' + encodeURIComponent(ub) + '&limit=1'
    );
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  },

  async requestFriend(fromUser, toUser) {
    const me = String(fromUser).toLowerCase();
    const peer = String(toUser).toLowerCase();
    const [ua, ub] = pairUsers(me, peer);
    const now = Date.now();
    const existing = await this.getFriendshipBetween(me, peer);
    if (existing) {
      if (existing.status === 'accepted') return { status: 'already_friends' };
      if (existing.requested_by === me) return { status: 'already_pending' };
      // Se o outro jogador ja enviou pedido, aceita automaticamente
      await this.acceptFriend(me, peer);
      return { status: 'accepted' };
    }
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.friends.push({
        id: db.friends.length + 1,
        user_a: ua,
        user_b: ub,
        requested_by: me,
        status: 'pending',
        created_at: now,
        updated_at: now
      });
      writeLocalDb(db);
      return { status: 'pending' };
    }
    await supabaseRequest('/rest/v1/tds_friends', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: {
        user_a: ua,
        user_b: ub,
        requested_by: me,
        status: 'pending',
        created_at: now,
        updated_at: now
      }
    });
    return { status: 'pending' };
  },

  async acceptFriend(meUser, otherUser) {
    const me = String(meUser).toLowerCase();
    const other = String(otherUser).toLowerCase();
    const [ua, ub] = pairUsers(me, other);
    const now = Date.now();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const row = db.friends.find((f) => f.user_a === ua && f.user_b === ub && f.status === 'pending' && f.requested_by === other);
      if (!row) return false;
      row.status = 'accepted';
      row.updated_at = now;
      writeLocalDb(db);
      return true;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_friends?user_a=eq.' + encodeURIComponent(ua) +
      '&user_b=eq.' + encodeURIComponent(ub) +
      '&status=eq.pending&requested_by=eq.' + encodeURIComponent(other),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: { status: 'accepted', updated_at: now }
      }
    );
    return Array.isArray(rows) && rows.length > 0;
  },

  async removeFriend(meUser, otherUser) {
    const [ua, ub] = pairUsers(meUser, otherUser);
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const before = db.friends.length;
      db.friends = db.friends.filter((f) => !(f.user_a === ua && f.user_b === ub));
      writeLocalDb(db);
      return db.friends.length < before;
    }
    await supabaseRequest(
      '/rest/v1/tds_friends?user_a=eq.' + encodeURIComponent(ua) + '&user_b=eq.' + encodeURIComponent(ub),
      { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
    );
    return true;
  },

  // ---------- Chat Privado (DM) ----------
  async getDmConversations(meUser) {
    const me = String(meUser).toLowerCase();
    let rows = [];
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      rows = db.dm
        .filter((m) => m.from_user === me || m.to_user === me)
        .sort((a, b) => b.id - a.id)
        .slice(0, 250);
    } else {
      const [sent, recv] = await Promise.all([
        supabaseRequest('/rest/v1/tds_dm?select=*&from_user=eq.' + encodeURIComponent(me) + '&order=id.desc&limit=150'),
        supabaseRequest('/rest/v1/tds_dm?select=*&to_user=eq.' + encodeURIComponent(me) + '&order=id.desc&limit=150')
      ]);
      const seen = new Set();
      [].concat(Array.isArray(sent) ? sent : [], Array.isArray(recv) ? recv : []).forEach((m) => {
        if (m && !seen.has(m.id)) { seen.add(m.id); rows.push(m); }
      });
      rows.sort((a, b) => Number(b.id) - Number(a.id));
    }

    const byPeer = new Map();
    rows.forEach((m) => {
      const peer = m.from_user === me ? m.to_user : m.from_user;
      if (!byPeer.has(peer)) {
        byPeer.set(peer, {
          peer,
          lastText: m.text,
          lastFrom: m.from_user,
          lastAt: Number(m.at) || 0,
          unread: 0
        });
      }
      if (m.to_user === me && !m.read_at) {
        byPeer.get(peer).unread += 1;
      }
    });

    const list = Array.from(byPeer.values()).sort((a, b) => b.lastAt - a.lastAt);
    const userMap = await this.getUsersByNames(list.map((x) => x.peer));
    let totalUnread = 0;
    const enriched = list.map((item) => {
      totalUnread += item.unread;
      const u = userMap.get(item.peer);
      return Object.assign({}, item, {
        profile: u ? publicCard(u) : { username: item.peer, avatar: '👑', frameColor: '#38bdf8' }
      });
    });
    return { conversations: enriched, totalUnread };
  },

  async getUnreadDmCount(meUser) {
    const me = String(meUser).toLowerCase();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.dm.filter((m) => m.to_user === me && !m.read_at).length;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_dm?select=id&to_user=eq.' + encodeURIComponent(me) + '&read_at=is.null&limit=100'
    );
    return Array.isArray(rows) ? rows.length : 0;
  },

  async getDmMessages(meUser, peerUser) {
    const me = String(meUser).toLowerCase();
    const peer = String(peerUser).toLowerCase();
    const ck = convKey(me, peer);
    const now = Date.now();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      let dirty = false;
      const list = db.dm
        .filter((m) => m.conv_key === ck)
        .sort((a, b) => a.id - b.id)
        .slice(-60);
      db.dm.forEach((m) => {
        if (m.conv_key === ck && m.to_user === me && !m.read_at) {
          m.read_at = now;
          dirty = true;
        }
      });
      if (dirty) writeLocalDb(db);
      return list.map((m) => ({
        id: m.id,
        from: m.from_user,
        to: m.to_user,
        text: m.text,
        at: Number(m.at) || 0,
        readAt: Number(m.read_at) || 0
      }));
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_dm?select=*&conv_key=eq.' + encodeURIComponent(ck) + '&order=id.desc&limit=60'
    );
    const list = (Array.isArray(rows) ? rows : []).reverse();
    const hasUnread = list.some((m) => m.to_user === me && !m.read_at);
    if (hasUnread) {
      supabaseRequest(
        '/rest/v1/tds_dm?conv_key=eq.' + encodeURIComponent(ck) + '&to_user=eq.' + encodeURIComponent(me) + '&read_at=is.null',
        { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { read_at: now } }
      ).catch(() => {});
    }
    return list.map((m) => ({
      id: Number(m.id) || 0,
      from: m.from_user,
      to: m.to_user,
      text: m.text,
      at: Number(m.at) || 0,
      readAt: Number(m.read_at) || 0
    }));
  },

  async addDmMessage(fromUser, toUser, text) {
    const me = String(fromUser).toLowerCase();
    const peer = String(toUser).toLowerCase();
    const ck = convKey(me, peer);
    const now = Date.now();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.dmSeq = (db.dmSeq || 0) + 1;
      db.dm.push({
        id: db.dmSeq,
        conv_key: ck,
        from_user: me,
        to_user: peer,
        text,
        at: now,
        read_at: null
      });
      if (db.dm.length > 500) db.dm = db.dm.slice(-500);
      writeLocalDb(db);
      return this.getDmMessages(me, peer);
    }
    await supabaseRequest('/rest/v1/tds_dm', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: {
        conv_key: ck,
        from_user: me,
        to_user: peer,
        text,
        at: now
      }
    });
    return this.getDmMessages(me, peer);
  },

  // ---------- Territórios & Batalhas ----------
  async getTerritoriesRaw() {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.territories.map(rowToTerritory).sort((a, b) => a.gridY - b.gridY || a.gridX - b.gridX);
    }
    const rows = await supabaseRequest('/rest/v1/tds_territories?select=*&order=grid_y.asc,grid_x.asc');
    return Array.isArray(rows) ? rows.map(rowToTerritory) : [];
  },

  async getTerritoryById(id) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const t = db.territories.find((x) => x.id === id);
      return t ? rowToTerritory(t) : null;
    }
    const rows = await supabaseRequest('/rest/v1/tds_territories?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1');
    return Array.isArray(rows) && rows[0] ? rowToTerritory(rows[0]) : null;
  },

  async captureTerritoryAtomic(id, wasNeutral, now, newOwner, newGarrison) {
    const patch = {
      owner: newOwner,
      garrison_power: Math.floor(newGarrison),
      captured_at: now,
      shield_until: now + SHIELD_MS,
      last_collect_at: now
    };
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const idx = db.territories.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const t = db.territories[idx];
      if (wasNeutral && t.owner) return null;
      if (!wasNeutral && Number(t.shield_until || 0) > now) return null;
      Object.assign(t, patch);
      writeLocalDb(db);
      return rowToTerritory(t);
    }
    const cond = wasNeutral ? '&owner=is.null' : '&shield_until=lte.' + now;
    const rows = await supabaseRequest(
      '/rest/v1/tds_territories?id=eq.' + encodeURIComponent(id) + cond,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: patch
      }
    );
    return Array.isArray(rows) && rows[0] ? rowToTerritory(rows[0]) : null;
  },

  async reinforceTerritory(id, ownerUsername, extraPower) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const t = db.territories.find((x) => x.id === id && x.owner === ownerUsername);
      if (!t) return null;
      t.garrison_power = Math.min(MAX_GARRISON, (Number(t.garrison_power) || 0) + Math.floor(extraPower));
      writeLocalDb(db);
      return rowToTerritory(t);
    }
    const cur = await this.getTerritoryById(id);
    if (!cur || cur.owner !== ownerUsername) return null;
    const nextPower = Math.min(MAX_GARRISON, cur.garrisonPower + Math.floor(extraPower));
    const rows = await supabaseRequest(
      '/rest/v1/tds_territories?id=eq.' + encodeURIComponent(id) + '&owner=eq.' + encodeURIComponent(ownerUsername),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: { garrison_power: nextPower }
      }
    );
    return Array.isArray(rows) && rows[0] ? rowToTerritory(rows[0]) : null;
  },

  async claimTerritoryCollectAtomic(id, ownerUsername, oldLastCollect, now) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const t = db.territories.find((x) => x.id === id && x.owner === ownerUsername);
      if (!t) return null;
      if (Number(t.last_collect_at || 0) !== oldLastCollect) return null;
      t.last_collect_at = now;
      writeLocalDb(db);
      return rowToTerritory(t);
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_territories?id=eq.' + encodeURIComponent(id) +
      '&owner=eq.' + encodeURIComponent(ownerUsername) +
      '&last_collect_at=eq.' + oldLastCollect,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: { last_collect_at: now }
      }
    );
    return Array.isArray(rows) && rows[0] ? rowToTerritory(rows[0]) : null;
  },

  async addBattle(entry) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.battleSeq = (db.battleSeq || 0) + 1;
      const saved = {
        id: db.battleSeq,
        territory_id: entry.territoryId,
        territory_name: entry.territoryName,
        attacker: entry.attacker,
        defender: entry.defender || '',
        attacker_power: Math.floor(entry.attackerPower),
        defender_power: Math.floor(entry.defenderPower),
        winner: entry.winner,
        gold_reward: Math.floor(entry.goldReward || 0),
        at: entry.at
      };
      db.battles.push(saved);
      if (db.battles.length > 120) db.battles = db.battles.slice(-120);
      writeLocalDb(db);
      return rowToBattle(saved);
    }
    const rows = await supabaseRequest('/rest/v1/tds_battles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        territory_id: entry.territoryId,
        territory_name: entry.territoryName,
        attacker: entry.attacker,
        defender: entry.defender || '',
        attacker_power: Math.floor(entry.attackerPower),
        defender_power: Math.floor(entry.defenderPower),
        winner: entry.winner,
        gold_reward: Math.floor(entry.goldReward || 0),
        at: entry.at
      }
    });
    return Array.isArray(rows) && rows[0] ? rowToBattle(rows[0]) : entry;
  },

  async getBattles(limit) {
    const n = Math.min(30, Math.max(1, Number(limit) || 15));
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.battles.slice(-n).reverse().map(rowToBattle);
    }
    const rows = await supabaseRequest('/rest/v1/tds_battles?select=*&order=id.desc&limit=' + n);
    return Array.isArray(rows) ? rows.map(rowToBattle) : [];
  },

  // ---------- Ataque entre Castelos (PvP) ----------
  async getCastleTargets(excludeUsername) {
    const me = String(excludeUsername || '').trim().toLowerCase();
    let rows = [];
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      rows = Object.values(db.users)
        .filter((u) => u && u.username !== me)
        .sort((a, b) => (b.power || 0) - (a.power || 0))
        .slice(0, 40);
    } else {
      const sel = 'username,email,gold,resources,power,vip,display_name,bio,avatar,avatar_url,clan_tag,frame_color,wins,losses,last_seen,created_at,castle_shield_until,castle_wall_level,last_attacked_at,last_attacked_by';
      const raw = await supabaseRequest(
        '/rest/v1/tds_users?select=' + sel + '&username=neq.' + encodeURIComponent(me) + '&order=power.desc,gold.desc&limit=40'
      );
      rows = Array.isArray(raw) ? raw.map(rowToUser) : [];
    }
    return rows;
  },

  async applyCastleRaidVictory(attackerName, defenderName, now) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const atk = db.users[attackerName];
      const def = db.users[defenderName];
      if (!atk) return { status: 'attacker_not_found' };
      if (!def) return { status: 'defender_not_found' };
      if (Number(def.castleShieldUntil || 0) > now) {
        return { status: 'shielded', shieldUntil: Number(def.castleShieldUntil) };
      }
      if (!def.resources) def.resources = defaultResources();
      if (!atk.resources) atk.resources = defaultResources();
      const lootGold = Math.min(CASTLE_LOOT_GOLD_CAP, Math.max(0, Math.floor((Number(def.gold) || 0) * CASTLE_LOOT_GOLD_PCT)));
      const lootFood = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(def.resources.food) || 0) * CASTLE_LOOT_RES_PCT)));
      const lootWood = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(def.resources.wood) || 0) * CASTLE_LOOT_RES_PCT)));
      const lootStone = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(def.resources.stone) || 0) * CASTLE_LOOT_RES_PCT)));
      const lootIron = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(def.resources.iron) || 0) * CASTLE_LOOT_RES_PCT)));
      const powerGain = Math.max(10, Math.min(60, Math.round(Math.max(0, Number(def.power) || 0) * 0.02)));

      def.gold = Math.max(0, (Number(def.gold) || 0) - lootGold);
      def.resources.food = Math.max(0, (Number(def.resources.food) || 0) - lootFood);
      def.resources.wood = Math.max(0, (Number(def.resources.wood) || 0) - lootWood);
      def.resources.stone = Math.max(0, (Number(def.resources.stone) || 0) - lootStone);
      def.resources.iron = Math.max(0, (Number(def.resources.iron) || 0) - lootIron);
      def.losses = (Number(def.losses) || 0) + 1;
      def.castleShieldUntil = now + CASTLE_RECOVERY_SHIELD_MS;
      def.lastAttackedAt = now;
      def.lastAttackedBy = attackerName;

      atk.gold = (Number(atk.gold) || 0) + lootGold;
      atk.resources.food = (Number(atk.resources.food) || 0) + lootFood;
      atk.resources.wood = (Number(atk.resources.wood) || 0) + lootWood;
      atk.resources.stone = (Number(atk.resources.stone) || 0) + lootStone;
      atk.resources.iron = (Number(atk.resources.iron) || 0) + lootIron;
      atk.wins = (Number(atk.wins) || 0) + 1;
      atk.power = (Number(atk.power) || 0) + powerGain;
      atk.castleShieldUntil = 0;

      writeLocalDb(db);
      return {
        status: 'ok',
        lootGold, lootFood, lootWood, lootStone, lootIron, powerGain,
        defenderShieldUntil: def.castleShieldUntil
      };
    }

    const res = await supabaseRequest('/rest/v1/rpc/tds_apply_castle_raid_victory', {
      method: 'POST',
      body: {
        p_attacker: attackerName,
        p_defender: defenderName,
        p_now: now,
        p_shield_ms: CASTLE_RECOVERY_SHIELD_MS,
        p_gold_pct: CASTLE_LOOT_GOLD_PCT,
        p_gold_cap: CASTLE_LOOT_GOLD_CAP,
        p_res_pct: CASTLE_LOOT_RES_PCT,
        p_res_cap: CASTLE_LOOT_RES_CAP
      }
    });
    return res && typeof res === 'object' ? res : { status: 'error' };
  },

  async addCastleAttack(entry) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.castleAttackSeq = (db.castleAttackSeq || 0) + 1;
      const saved = {
        id: db.castleAttackSeq,
        attacker: entry.attacker,
        defender: entry.defender,
        attacker_power: Math.floor(entry.attackerPower),
        defender_power: Math.floor(entry.defenderPower),
        wall_level: Math.max(1, Math.floor(entry.wallLevel || 1)),
        reinforce_gold: Math.floor(entry.reinforceGold || 0),
        winner: entry.winner,
        loot_gold: Math.floor(entry.lootGold || 0),
        loot_food: Math.floor(entry.lootFood || 0),
        loot_wood: Math.floor(entry.lootWood || 0),
        loot_stone: Math.floor(entry.lootStone || 0),
        loot_iron: Math.floor(entry.lootIron || 0),
        at: entry.at
      };
      db.castleAttacks.push(saved);
      if (db.castleAttacks.length > 200) db.castleAttacks = db.castleAttacks.slice(-200);
      writeLocalDb(db);
      return rowToCastleAttack(saved);
    }
    const rows = await supabaseRequest('/rest/v1/tds_castle_attacks', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        attacker: entry.attacker,
        defender: entry.defender,
        attacker_power: Math.floor(entry.attackerPower),
        defender_power: Math.floor(entry.defenderPower),
        wall_level: Math.max(1, Math.floor(entry.wallLevel || 1)),
        reinforce_gold: Math.floor(entry.reinforceGold || 0),
        winner: entry.winner,
        loot_gold: Math.floor(entry.lootGold || 0),
        loot_food: Math.floor(entry.lootFood || 0),
        loot_wood: Math.floor(entry.lootWood || 0),
        loot_stone: Math.floor(entry.lootStone || 0),
        loot_iron: Math.floor(entry.lootIron || 0),
        at: entry.at
      }
    });
    return Array.isArray(rows) && rows[0] ? rowToCastleAttack(rows[0]) : entry;
  },

  async getCastleAttacks(limit, forUser) {
    const n = Math.min(30, Math.max(1, Number(limit) || 20));
    const u = forUser ? String(forUser).trim().toLowerCase() : '';
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      let list = db.castleAttacks.slice();
      if (u) list = list.filter((x) => x.attacker === u || x.defender === u);
      return list.slice(-n).reverse().map(rowToCastleAttack);
    }
    if (!u) {
      const rows = await supabaseRequest('/rest/v1/tds_castle_attacks?select=*&order=id.desc&limit=' + n);
      return Array.isArray(rows) ? rows.map(rowToCastleAttack) : [];
    }
    const [asAtk, asDef] = await Promise.all([
      supabaseRequest('/rest/v1/tds_castle_attacks?select=*&attacker=eq.' + encodeURIComponent(u) + '&order=id.desc&limit=' + n),
      supabaseRequest('/rest/v1/tds_castle_attacks?select=*&defender=eq.' + encodeURIComponent(u) + '&order=id.desc&limit=' + n)
    ]);
    const seen = new Set();
    const out = [];
    [].concat(Array.isArray(asAtk) ? asAtk : [], Array.isArray(asDef) ? asDef : []).forEach((r) => {
      if (r && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
    });
    out.sort((a, b) => Number(b.id) - Number(a.id));
    return out.slice(0, n).map(rowToCastleAttack);
  },

  async countRecentIncomingRaids(username, sinceTs) {
    const u = String(username || '').trim().toLowerCase();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      return db.castleAttacks.filter((x) => x.defender === u && Number(x.at) >= sinceTs).length;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_castle_attacks?select=id&defender=eq.' + encodeURIComponent(u) + '&at=gte.' + Math.floor(sinceTs) + '&limit=50'
    );
    return Array.isArray(rows) ? rows.length : 0;
  },

  // ---------- Pedidos PagBank ----------
  async createOrder(refId, username, packageId) {
    const now = Date.now();
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.orders[refId] = { username, packageId, status: 'PENDING', createdAt: now };
      writeLocalDb(db);
      return db.orders[refId];
    }
    await supabaseRequest('/rest/v1/tds_orders', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: {
        reference_id: refId,
        username,
        package_id: packageId,
        status: 'PENDING',
        created_at: now
      }
    });
    return { reference_id: refId, username, packageId, status: 'PENDING', createdAt: now };
  },

  async setOrderStatus(refId, status) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      if (db.orders[refId]) {
        db.orders[refId].status = status;
        writeLocalDb(db);
      }
      return;
    }
    await supabaseRequest(
      '/rest/v1/tds_orders?reference_id=eq.' + encodeURIComponent(refId),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: { status }
      }
    );
  },

  async getOrder(refId) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const ord = db.orders[refId];
      if (!ord) return null;
      return { referenceId: refId, username: ord.username, packageId: ord.packageId, status: ord.status };
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_orders?select=reference_id,username,package_id,status&reference_id=eq.' + encodeURIComponent(refId) + '&limit=1'
    );
    if (!Array.isArray(rows) || !rows[0]) return null;
    return {
      referenceId: rows[0].reference_id,
      username: rows[0].username,
      packageId: rows[0].package_id,
      status: rows[0].status
    };
  },

  async completeOrder(refId, goldAmount, grantVip) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      if (db.processedOrders.includes(refId)) return { status: 'duplicate' };
      const ord = db.orders[refId];
      if (!ord) return { status: 'not_found' };
      if (!db.users[ord.username]) return { status: 'user_not_found' };
      if (goldAmount > 0) db.users[ord.username].gold += goldAmount;
      if (grantVip) db.users[ord.username].vip = true;
      ord.status = 'PAID';
      db.processedOrders.push(refId);
      writeLocalDb(db);
      return { status: 'ok', username: ord.username };
    }
    const res = await supabaseRequest('/rest/v1/rpc/tds_complete_order', {
      method: 'POST',
      body: {
        p_reference_id: refId,
        p_gold: Math.floor(Number(goldAmount) || 0),
        p_vip: !!grantVip
      }
    });
    return res && typeof res === 'object' ? res : { status: 'not_found' };
  },

  // ---------- Pedidos Ronin Saigon Testnet L2 (chain_id=202601) ----------
  async findActiveRoninOrder({ username, walletAddress, packageId, now }) {
    const u = String(username || '').trim().toLowerCase();
    const w = String(walletAddress || '').trim().toLowerCase();
    const p = String(packageId || '').trim();
    const ts = Number(now || Date.now());
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      for (const refId of Object.keys(db.orders || {})) {
        const ord = db.orders[refId];
        if (ord && String(ord.provider || '').toLowerCase() === 'ronin' && String(ord.username || '').toLowerCase() === u && String(ord.walletAddress || '').toLowerCase() === w && String(ord.packageId || '') === p && ['PENDING', 'CONFIRMING'].includes(String(ord.status || '').toUpperCase()) && Number(ord.expiresAt || 0) >= ts) {
          return { referenceId: refId, username: ord.username, packageId: ord.packageId, status: ord.status, provider: ord.provider, channel: ord.channel || 'web', chainId: Number(ord.chainId || RONIN_CHAIN_ID), walletAddress: w, expectedWei: String(ord.expectedWei || '0'), txHash: String(ord.txHash || '').toLowerCase(), confirmations: Number(ord.confirmations || 0), expiresAt: Number(ord.expiresAt || 0), createdAt: Number(ord.createdAt || 0), treasuryAddress: String(ord.treasuryAddress || RONIN_TREASURY_ADDRESS).toLowerCase(), createdBlock: Number(ord.createdBlock || 0), lastScannedBlock: ord.lastScannedBlock == null ? null : Number(ord.lastScannedBlock), paidAt: ord.paidAt || null };
        }
      }
      return null;
    }
    const rows = await supabaseRequest('/rest/v1/tds_orders?select=reference_id,username,package_id,status,provider,channel,chain_id,wallet_address,expected_wei,tx_hash,confirmations,expires_at,paid_at,created_at,treasury_address,created_block,last_scanned_block&username=eq.' + encodeURIComponent(u) + '&wallet_address=eq.' + encodeURIComponent(w) + '&package_id=eq.' + encodeURIComponent(p) + '&provider=eq.ronin&channel=eq.web&status=in.(PENDING,CONFIRMING)&expires_at=gte.' + ts + '&order=created_at.desc&limit=1');
    if (!Array.isArray(rows) || !rows[0]) return null;
    const r = rows[0];
    return { referenceId:r.reference_id, username:r.username, packageId:r.package_id, status:r.status, provider:r.provider, channel:r.channel, chainId:Number(r.chain_id||RONIN_CHAIN_ID), walletAddress:String(r.wallet_address||'').toLowerCase(), expectedWei:String(r.expected_wei||'0'), txHash:String(r.tx_hash||'').toLowerCase(), confirmations:Number(r.confirmations||0), expiresAt:Number(r.expires_at||0), createdAt:Number(r.created_at||0), treasuryAddress:String(r.treasury_address||RONIN_TREASURY_ADDRESS).toLowerCase(), createdBlock:r.created_block==null?null:Number(r.created_block), lastScannedBlock:r.last_scanned_block==null?null:Number(r.last_scanned_block), paidAt:r.paid_at?Number(r.paid_at):null };
  },

  async createRoninOrder({ refId, username, packageId, chainId, walletAddress, expectedWei, expiresAt, treasuryAddress, createdBlock }) {
    const now = Date.now();
    const row = {
      reference_id: refId,
      username,
      package_id: packageId,
      status: 'PENDING',
      provider: 'ronin',
      channel: 'web',
      chain_id: Number(chainId),
      wallet_address: String(walletAddress || '').toLowerCase(),
      expected_wei: String(expectedWei || '0'),
      tx_hash: null,
      confirmations: 0,
      expires_at: Number(expiresAt),
      treasury_address: String(treasuryAddress || RONIN_TREASURY_ADDRESS).toLowerCase(),
      created_block: createdBlock == null ? null : Number(createdBlock),
      last_scanned_block: null,
      created_at: now
    };
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      db.orders[refId] = {
        username,
        packageId,
        status: 'PENDING',
        provider: 'ronin',
        channel: 'web',
        chainId: row.chain_id,
        walletAddress: row.wallet_address,
        expectedWei: row.expected_wei,
        txHash: '',
        confirmations: 0,
        expiresAt: row.expires_at,
        treasuryAddress: row.treasury_address,
        createdBlock: row.created_block,
        lastScannedBlock: null,
        paidAt: null,
        createdAt: now
      };
      writeLocalDb(db);
      return db.orders[refId];
    }
    const rpcResult = await supabaseRequest('/rest/v1/rpc/tds_create_ronin_order', {
      method: 'POST',
      body: {
        p_reference_id: refId, p_username: username, p_package_id: packageId,
        p_chain_id: Number(chainId), p_wallet_address: row.wallet_address,
        p_expected_wei: row.expected_wei, p_expires_at: row.expires_at, p_created_at: now,
        p_treasury_address: row.treasury_address, p_created_block: row.created_block
      }
    });
    const r = rpcResult && typeof rpcResult === 'object' ? rpcResult : row;
    return {
      referenceId: r.reference_id || refId, username: r.username || username, packageId: r.package_id || packageId,
      status: r.status || 'PENDING', provider: r.provider || 'ronin', channel: r.channel || 'web',
      chainId: Number(r.chain_id || chainId), walletAddress: String(r.wallet_address || row.wallet_address).toLowerCase(),
      expectedWei: String(r.expected_wei || row.expected_wei), txHash: String(r.tx_hash || '').toLowerCase(),
      confirmations: Number(r.confirmations || 0), expiresAt: Number(r.expires_at || row.expires_at),
      treasuryAddress: String(r.treasury_address || row.treasury_address).toLowerCase(),
      createdBlock: r.created_block == null ? row.created_block : Number(r.created_block),
      lastScannedBlock: r.last_scanned_block == null ? null : Number(r.last_scanned_block),
      paidAt: r.paid_at ? Number(r.paid_at) : null, createdAt: Number(r.created_at || now),
      reused: !!r.reused
    };
  },

  async getRoninOrder(refId) {
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const ord = db.orders[refId];
      if (!ord) return null;
      return {
        referenceId: refId,
        username: ord.username,
        packageId: ord.packageId,
        status: ord.status || 'PENDING',
        provider: ord.provider || 'pagbank',
        channel: ord.channel || 'web',
        chainId: Number(ord.chainId || 0),
        walletAddress: String(ord.walletAddress || '').toLowerCase(),
        expectedWei: String(ord.expectedWei || '0'),
        txHash: String(ord.txHash || '').toLowerCase(),
        confirmations: Number(ord.confirmations || 0),
        expiresAt: Number(ord.expiresAt || 0),
        createdAt: Number(ord.createdAt || 0),
        treasuryAddress: String(ord.treasuryAddress || RONIN_TREASURY_ADDRESS).toLowerCase(),
        createdBlock: ord.createdBlock == null ? null : Number(ord.createdBlock),
        lastScannedBlock: ord.lastScannedBlock == null ? null : Number(ord.lastScannedBlock),
        paidAt: ord.paidAt ? Number(ord.paidAt) : null
      };
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_orders?select=reference_id,username,package_id,status,provider,channel,chain_id,wallet_address,expected_wei,tx_hash,confirmations,expires_at,paid_at,created_at,treasury_address,created_block,last_scanned_block&reference_id=eq.' + encodeURIComponent(refId) + '&limit=1'
    );
    if (!Array.isArray(rows) || !rows[0]) return null;
    const r = rows[0];
    return {
      referenceId: r.reference_id,
      username: r.username,
      packageId: r.package_id,
      status: r.status || 'PENDING',
      provider: r.provider || 'pagbank',
      channel: r.channel || 'web',
      chainId: Number(r.chain_id || 0),
      walletAddress: String(r.wallet_address || '').toLowerCase(),
      expectedWei: String(r.expected_wei || '0'),
      txHash: String(r.tx_hash || '').toLowerCase(),
      confirmations: Number(r.confirmations || 0),
      expiresAt: Number(r.expires_at || 0),
      createdAt: Number(r.created_at || 0),
      treasuryAddress: String(r.treasury_address || RONIN_TREASURY_ADDRESS).toLowerCase(),
      createdBlock: r.created_block == null ? null : Number(r.created_block),
      lastScannedBlock: r.last_scanned_block == null ? null : Number(r.last_scanned_block),
      paidAt: r.paid_at ? Number(r.paid_at) : null
    };
  },

  async findRoninOrderByTxHash(txHash) {
    const clean = String(txHash || '').trim().toLowerCase();
    if (!clean) return null;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const keys = Object.keys(db.orders || {});
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const ord = db.orders[k];
        if (ord && String(ord.txHash || '').toLowerCase() === clean) {
          return { referenceId: k, username: ord.username, status: ord.status };
        }
      }
      return null;
    }
    const rows = await supabaseRequest(
      '/rest/v1/tds_orders?select=reference_id,username,status&tx_hash=ilike.' + encodeURIComponent(clean) + '&limit=1'
    );
    if (!Array.isArray(rows) || !rows[0]) return null;
    return { referenceId: rows[0].reference_id, username: rows[0].username, status: rows[0].status };
  },

  async updateRoninOrder(refId, patch) {
    if (!patch || typeof patch !== 'object') return;
    if (!USE_SUPABASE) {
      const db = readLocalDb();
      const ord = db.orders[refId];
      if (!ord) return;
      if (patch.status !== undefined) ord.status = patch.status;
      if (patch.tx_hash !== undefined) ord.txHash = patch.tx_hash ? String(patch.tx_hash).toLowerCase() : '';
      if (patch.confirmations !== undefined) ord.confirmations = Number(patch.confirmations || 0);
      if (patch.paid_at !== undefined) ord.paidAt = patch.paid_at ? Number(patch.paid_at) : null;
      if (patch.treasury_address !== undefined) ord.treasuryAddress = String(patch.treasury_address || '').toLowerCase();
      if (patch.created_block !== undefined) ord.createdBlock = patch.created_block == null ? null : Number(patch.created_block);
      if (patch.last_scanned_block !== undefined) ord.lastScannedBlock = patch.last_scanned_block == null ? null : Number(patch.last_scanned_block);
      writeLocalDb(db);
      return;
    }
    const body = {};
    if (patch.status !== undefined) body.status = patch.status;
    if (patch.tx_hash !== undefined) body.tx_hash = patch.tx_hash ? String(patch.tx_hash).toLowerCase() : null;
    if (patch.confirmations !== undefined) body.confirmations = Number(patch.confirmations || 0);
    if (patch.paid_at !== undefined) body.paid_at = patch.paid_at ? Number(patch.paid_at) : null;
    if (patch.treasury_address !== undefined) body.treasury_address = String(patch.treasury_address || '').toLowerCase();
    if (patch.created_block !== undefined) body.created_block = patch.created_block == null ? null : Number(patch.created_block);
    if (patch.last_scanned_block !== undefined) body.last_scanned_block = patch.last_scanned_block == null ? null : Number(patch.last_scanned_block);
    await supabaseRequest(
      '/rest/v1/tds_orders?reference_id=eq.' + encodeURIComponent(refId),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body
      }
    );
  }
};

// ---------- Autenticação / Senhas / Tokens ----------

function hashPassword(pw, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pw), s, 64).toString('hex');
  return { salt: s, hash: h };
}

function verifyPassword(pw, salt, storedHex) {
  if (!salt || !storedHex) return false;
  const derived = crypto.scryptSync(String(pw), salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signPayload(obj, ttlMs) {
  const data = Object.assign({}, obj, { exp: Date.now() + ttlMs });
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifySignedPayload(tok) {
  if (!tok || typeof tok !== 'string') return null;
  const parts = tok.trim().split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(parts[0]).digest('base64url');
  if (!timingSafeEqualStr(parts[1], expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!data || Date.now() > data.exp) return null;
    return data;
  } catch (_) {
    return null;
  }
}

function signToken(username) {
  return signPayload({ u: username }, 7 * 86400000);
}

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const data = verifySignedPayload(authHeader.slice(7));
  return data && data.u ? data.u : null;
}

function isAdminUser(user) {
  return ADMIN_USERS.has(String(user.username || '').toLowerCase()) ||
         (user.email && ADMIN_USERS.has(String(user.email).toLowerCase()));
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  const clean = String(origin).trim().replace(/\/+$/, '');
  if (ALLOWED_ORIGINS.includes(clean)) return true;
  if (/^(https?:\/\/localhost(:\d+)?|capacitor:\/\/localhost)$/i.test(clean)) return true;
  return false;
}

const APP_OAUTH_SCHEME = 'br.com.tronodesangue.app:';
const APP_OAUTH_HOST = 'oauth';
const APP_OAUTH_PATH = '/callback';

function isAllowedReturnUrl(parsed) {
  if (!parsed) return false;
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    return isAllowedOrigin(parsed.origin);
  }
  if (parsed.protocol === 'capacitor:' && parsed.hostname.toLowerCase() === 'localhost') {
    return true;
  }
  if (
    parsed.protocol === APP_OAUTH_SCHEME &&
    parsed.hostname.toLowerCase() === APP_OAUTH_HOST &&
    parsed.pathname === APP_OAUTH_PATH
  ) {
    return true;
  }
  return false;
}

function sanitizeReturnUrl(rawUrl) {
  const fallback = (ALLOWED_ORIGINS[0] || 'https://carlossantana266-eng.github.io') + '/trono-de-sangue/';
  if (!rawUrl) return fallback;
  try {
    const parsed = new URL(String(rawUrl));
    if (isAllowedReturnUrl(parsed)) {
      parsed.hash = '';
      return parsed.toString();
    }
  } catch (_) {}
  return fallback;
}

function getServerBaseUrl(req) {
  if (process.env.PUBLIC_SERVER_URL) {
    return String(process.env.PUBLIC_SERVER_URL).trim().replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'trono-de-sangue.onrender.com').split(',')[0].trim();
  return proto + '://' + host;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,x-webhook-token');
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 65536) { reject(new Error('Body too large')); req.destroy(); }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); } catch (_) { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function publicCard(user) {
  const admin = isAdminUser(user);
  return {
    username: user.username,
    displayName: user.displayName || '',
    bio: user.bio || '',
    avatar: user.avatar || '👑',
    avatarUrl: user.avatarUrl || '',
    clanTag: user.clanTag || '',
    frameColor: user.frameColor || '#38bdf8',
    gold: Number(user.gold) || 0,
    power: Number(user.power) || 0,
    wins: Number(user.wins) || 0,
    losses: Number(user.losses) || 0,
    lastSeen: Number(user.lastSeen) || 0,
    createdAt: Number(user.createdAt) || 0,
    castleWallLevel: Math.max(1, Math.min(CASTLE_WALL_MAX, Number(user.castleWallLevel) || 1)),
    castleWallBonusPct: Math.max(1, Math.min(CASTLE_WALL_MAX, Number(user.castleWallLevel) || 1)) * CASTLE_WALL_DEF_PCT_PER_LVL,
    castleShieldUntil: Number(user.castleShieldUntil) || 0,
    castleShielded: (Number(user.castleShieldUntil) || 0) > Date.now(),
    castleShieldRemainingMs: Math.max(0, (Number(user.castleShieldUntil) || 0) - Date.now()),
    lastAttackedAt: Number(user.lastAttackedAt) || 0,
    lastAttackedBy: String(user.lastAttackedBy || ''),
    isAdmin: admin,
    vip: admin || !!user.vip
  };
}

function publicProfile(user) {
  const wallLvl = Math.max(1, Math.min(CASTLE_WALL_MAX, Number(user.castleWallLevel) || 1));
  return Object.assign(publicCard(user), {
    email: user.email || '',
    resources: user.resources || defaultResources(),
    linkedProviders: user.oauth ? Object.keys(user.oauth) : [],
    castleWallUpgradeCost: wallLvl < CASTLE_WALL_MAX ? wallUpgradeCost(wallLvl) : 0,
    castleWallMax: CASTLE_WALL_MAX
  });
}

function computeTerritoryView(t, ownerUser, now) {
  const elapsedMs = t.owner && t.lastCollectAt > 0 ? Math.max(0, now - t.lastCollectAt) : 0;
  const hours = Math.min(COLLECT_CAP_HOURS, elapsedMs / 3600000);
  return Object.assign({}, t, {
    shielded: t.shieldUntil > now,
    shieldRemainingMs: Math.max(0, t.shieldUntil - now),
    canCollect: !!(t.owner && elapsedMs >= COLLECT_MIN_MS),
    pendingGold: t.owner ? Math.floor(t.incomeGold * hours) : 0,
    pendingRes: t.owner ? Math.floor(t.incomeRes * hours) : 0,
    ownerInfo: ownerUser ? {
      username: ownerUser.username,
      displayName: ownerUser.displayName || '',
      avatar: ownerUser.avatar || '👑',
      avatarUrl: ownerUser.avatarUrl || '',
      clanTag: ownerUser.clanTag || '',
      frameColor: ownerUser.frameColor || '#38bdf8',
      power: ownerUser.power || 0,
      vip: isAdminUser(ownerUser) || !!ownerUser.vip
    } : null
  });
}

async function makeUniqueUsername(rawBase, provider) {
  let base = String(rawBase || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_@.-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 22);

  if (base.length < 3) {
    base = 'rei_' + provider.slice(0, 3);
  }
  if (!(await store.usernameExists(base))) return base;

  for (let i = 2; i <= 25; i++) {
    const candidate = (base.slice(0, 26) + '_' + i).slice(0, 32);
    if (!(await store.usernameExists(candidate))) return candidate;
  }
  return (base.slice(0, 22) + '_' + crypto.randomBytes(3).toString('hex')).slice(0, 32);
}

async function fetchOAuthProfile(providerKey, code, redirectUri) {
  const cfg = OAUTH_PROVIDERS[providerKey];
  if (!cfg || !cfg.clientId || !cfg.clientSecret) {
    throw new Error('Provedor social não configurado no servidor.');
  }

  if (providerKey === 'google') {
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Falha ao obter token Google.');
    }
    const userRes = await fetch(cfg.userUrl, {
      headers: { Authorization: 'Bearer ' + tokenData.access_token }
    });
    const u = await userRes.json();
    if (!userRes.ok || !u.sub) {
      throw new Error('Falha ao ler perfil Google.');
    }
    return {
      providerId: String(u.sub),
      email: u.email_verified && u.email ? String(u.email).trim().toLowerCase() : '',
      displayName: u.name || (u.email ? String(u.email).split('@')[0] : 'google_player')
    };
  }

  if (providerKey === 'discord') {
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Falha ao obter token Discord.');
    }
    const userRes = await fetch(cfg.userUrl, {
      headers: { Authorization: 'Bearer ' + tokenData.access_token }
    });
    const u = await userRes.json();
    if (!userRes.ok || !u.id) {
      throw new Error('Falha ao ler perfil Discord.');
    }
    return {
      providerId: String(u.id),
      email: u.verified && u.email ? String(u.email).trim().toLowerCase() : '',
      displayName: u.username || u.global_name || 'discord_player'
    };
  }

  if (providerKey === 'github') {
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        redirect_uri: redirectUri
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Falha ao obter token GitHub.');
    }
    const ghHeaders = {
      Authorization: 'Bearer ' + tokenData.access_token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'TronoDeSangue-Server'
    };
    const userRes = await fetch(cfg.userUrl, { headers: ghHeaders });
    const u = await userRes.json();
    if (!userRes.ok || !u.id) {
      throw new Error('Falha ao ler perfil GitHub.');
    }
    let email = u.email ? String(u.email).trim().toLowerCase() : '';
    if (!email) {
      try {
        const emailsRes = await fetch('https://api.github.com/user/emails', { headers: ghHeaders });
        if (emailsRes.ok) {
          const emails = await emailsRes.json();
          if (Array.isArray(emails)) {
            const primary = emails.find((e) => e && e.primary && e.verified) || emails.find((e) => e && e.verified);
            if (primary && primary.email) email = String(primary.email).trim().toLowerCase();
          }
        }
      } catch (_) {}
    }
    return {
      providerId: String(u.id),
      email,
      displayName: u.login || u.name || 'github_player'
    };
  }

  throw new Error('Provedor social inválido.');
}

function renderOAuthCallbackPage(payload, returnUrl) {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const targetOrigin = (() => {
    try {
      const origin = new URL(returnUrl).origin;
      return origin && origin !== 'null' ? origin : '';
    } catch (_) {
      return '';
    }
  })();
  const fallbackHref = (() => {
    const base = returnUrl.split('#')[0];
    if (payload.ok && payload.token) {
      return base + '#tdso_token=' + encodeURIComponent(payload.token) + (payload.isNew ? '&tdso_new=1' : '');
    }
    return base + '#tdso_err=' + encodeURIComponent(payload.error || 'Falha no login social');
  })();

  const title = payload.ok ? 'Login social concluído!' : 'Falha no login social';
  const desc = payload.ok
    ? 'Conectado como <strong>' + String(payload.user.username).replace(/[<>&]/g, '') + '</strong>. Retornando ao jogo...'
    : String(payload.error || 'Não foi possível concluir o login.').replace(/[<>&]/g, '');

  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>Trono de Sangue - Login Social</title>',
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#071120;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:20px;text-align:center;}',
    '.box{max-width:380px;background:#0f1f36;border:1px solid #2b6cb0;border-radius:16px;padding:22px;box-shadow:0 16px 40px rgba(0,0,0,.6);}',
    'a{display:inline-block;margin-top:16px;padding:10px 16px;border-radius:10px;background:#0ea5e9;color:#041527;font-weight:700;text-decoration:none;}</style>',
    '</head><body><div class="box">',
    '<h3>' + title + '</h3><p>' + desc + '</p>',
    '<a id="back" href="' + fallbackHref.replace(/"/g, '&quot;') + '">Voltar ao Trono de Sangue</a>',
    '</div><script>',
    '(function(){',
    '  var data = ' + safeJson + ';',
    '  var targetOrigin = ' + JSON.stringify(targetOrigin) + ';',
    '  var fallbackUrl = ' + JSON.stringify(fallbackHref) + ';',
    '  try {',
    '    if (targetOrigin && window.opener && !window.opener.closed) {',
    '      window.opener.postMessage(Object.assign({ type: "tds_oauth" }, data), targetOrigin);',
    '      setTimeout(function(){ window.close(); }, 250);',
    '      return;',
    '    }',
    '  } catch (e) {}',
    '  setTimeout(function(){ window.location.replace(fallbackUrl); }, 250);',
    '})();',
    '</script></body></html>'
  ].join('');
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://localhost');

  try {
    if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
      const dbInfo = await store.checkHealth(url.searchParams.get('fresh') === '1');
      const body = {
        ok: true,
        service: 'trono-de-sangue',
        version: 'v5',
        db: dbInfo.db,
        dbReady: dbInfo.dbReady,
        v4Ready: dbInfo.v4Ready,
        v5Ready: dbInfo.v5Ready,
        persistent: dbInfo.persistent,
        pagbankReady: !!(PAGBANK_TOKEN && PAGBANK_WEBHOOK_SECRET),
        pagbankMode: PAGBANK_BASE_URL.includes('sandbox') ? 'sandbox' : 'production',
        ronin: getRoninPublicConfig(),
        build: 'v5.4-ronin-l2-auto',
        features: {
          profiles: true,
          friends: true,
          dm: true,
          territories: true,
          castlePvp: true
        },
        oauth: {
          google: !!(OAUTH_PROVIDERS.google.clientId && OAUTH_PROVIDERS.google.clientSecret),
          discord: !!(OAUTH_PROVIDERS.discord.clientId && OAUTH_PROVIDERS.discord.clientSecret),
          github: !!(OAUTH_PROVIDERS.github.clientId && OAUTH_PROVIDERS.github.clientSecret)
        },
        time: new Date().toISOString()
      };
      if (dbInfo.dbError) body.dbError = dbInfo.dbError;
      return sendJson(res, 200, body);
    }

    if (req.method === 'GET' && url.pathname === '/api/ranking') {
      const top = await store.getRanking();
      return sendJson(res, 200, { ranking: top });
    }

    if (req.method === 'GET' && url.pathname === '/api/chat') {
      const messages = await store.getChat();
      return sendJson(res, 200, { messages });
    }

    // Buscar jogadores (público ou logado)
    if (req.method === 'GET' && url.pathname === '/api/users/search') {
      const q = (url.searchParams.get('q') || '').trim();
      const found = await store.searchUsers(q);
      const authOpt = verifyToken(req.headers.authorization);
      let relMap = new Map();
      if (authOpt) {
        try {
          const rels = await store.getFriendRelationsFor(authOpt);
          rels.forEach((r) => {
            const peer = r.user_a === authOpt ? r.user_b : r.user_a;
            relMap.set(peer, r.status === 'accepted' ? 'accepted' : (r.requested_by === authOpt ? 'pending_out' : 'pending_in'));
          });
        } catch (_) {}
      }
      const users = found.map((u) => {
        const c = publicCard(u);
        c.friendship = authOpt === u.username ? 'self' : (relMap.get(u.username) || 'none');
        return c;
      });
      return sendJson(res, 200, { users });
    }

    // Ver perfil público de qualquer jogador
    const profileMatch = req.method === 'GET' && url.pathname.match(/^\/api\/profile\/([^/]+)$/);
    if (profileMatch) {
      let target = '';
      try { target = decodeURIComponent(profileMatch[1]).trim().toLowerCase(); } catch (_) {}
      if (!validUsername(target)) return sendJson(res, 400, { error: 'Usuário inválido.' });
      const user = await store.getUser(target);
      if (!user) return sendJson(res, 404, { error: 'Jogador não encontrado.' });
      const card = publicCard(user);
      let owned = [];
      try {
        const allT = await store.getTerritoriesRaw();
        owned = allT.filter((t) => t.owner === target).map((t) => ({
          id: t.id, name: t.name, icon: t.icon, tier: t.tier, incomeGold: t.incomeGold
        }));
      } catch (_) {}
      card.territories = owned;
      card.territoriesCount = owned.length;

      const authOpt = verifyToken(req.headers.authorization);
      if (!authOpt) {
        card.friendship = 'none';
      } else if (authOpt === target) {
        card.friendship = 'self';
      } else {
        try {
          const rel = await store.getFriendshipBetween(authOpt, target);
          if (!rel) card.friendship = 'none';
          else if (rel.status === 'accepted') card.friendship = 'accepted';
          else card.friendship = rel.requested_by === authOpt ? 'pending_out' : 'pending_in';
        } catch (_) {
          card.friendship = 'none';
        }
      }
      return sendJson(res, 200, { profile: card });
    }

    // Listar mapa de territórios e batalhas recentes (público ou logado)
    if (req.method === 'GET' && url.pathname === '/api/territories') {
      const now = Date.now();
      const [rawT, battles] = await Promise.all([
        store.getTerritoriesRaw(),
        store.getBattles(15).catch(() => [])
      ]);
      const ownerNames = rawT.map((t) => t.owner).filter(Boolean);
      const ownerMap = await store.getUsersByNames(ownerNames).catch(() => new Map());
      const territories = rawT.map((t) => computeTerritoryView(t, ownerMap.get(t.owner), now));
      return sendJson(res, 200, {
        territories,
        battles,
        serverTime: now,
        catalogArmy: CATALOG_ARMY
      });
    }

    // OAuth 2.0 Start
    const oauthStartMatch = req.method === 'GET' && url.pathname.match(/^\/api\/auth\/oauth\/(google|discord|github)\/start$/);
    if (oauthStartMatch) {
      const providerKey = oauthStartMatch[1];
      const cfg = OAUTH_PROVIDERS[providerKey];
      const returnUrl = sanitizeReturnUrl(url.searchParams.get('return_url'));

      if (!cfg.clientId || !cfg.clientSecret) {
        return sendHtml(res, 503, renderOAuthCallbackPage({
          ok: false,
          error: 'Login com ' + cfg.label + ' ainda não configurado no Render.'
        }, returnUrl));
      }

      const linkTok = url.searchParams.get('link_token') || '';
      const linkUser = linkTok ? verifyToken('Bearer ' + linkTok) : null;
      const stateTok = signPayload({
        p: providerKey,
        r: returnUrl,
        lu: linkUser || '',
        n: crypto.randomBytes(8).toString('hex')
      }, 10 * 60 * 1000);

      const redirectUri = getServerBaseUrl(req) + '/api/auth/oauth/' + providerKey + '/callback';
      const authParams = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: cfg.scope,
        state: stateTok
      });
      if (providerKey === 'google') {
        authParams.set('prompt', 'select_account');
      }

      res.writeHead(302, { Location: cfg.authUrl + '?' + authParams.toString() });
      return res.end();
    }

    // OAuth 2.0 Callback
    const oauthCbMatch = req.method === 'GET' && url.pathname.match(/^\/api\/auth\/oauth\/(google|discord|github)\/callback$/);
    if (oauthCbMatch) {
      const providerKey = oauthCbMatch[1];
      const rawState = url.searchParams.get('state') || '';
      const stateData = verifySignedPayload(rawState);
      const returnUrl = sanitizeReturnUrl(stateData && stateData.r);

      const providerErr = url.searchParams.get('error_description') || url.searchParams.get('error');
      if (providerErr) {
        return sendHtml(res, 400, renderOAuthCallbackPage({
          ok: false,
          error: 'Autorização cancelada ou recusada: ' + providerErr
        }, returnUrl));
      }

      if (!stateData || stateData.p !== providerKey) {
        return sendHtml(res, 400, renderOAuthCallbackPage({
          ok: false,
          error: 'Sessão de autenticação expirada ou inválida. Tente novamente.'
        }, returnUrl));
      }

      const code = url.searchParams.get('code') || '';
      if (!code) {
        return sendHtml(res, 400, renderOAuthCallbackPage({
          ok: false,
          error: 'Código de autorização não recebido.'
        }, returnUrl));
      }

      try {
        const redirectUri = getServerBaseUrl(req) + '/api/auth/oauth/' + providerKey + '/callback';
        const profile = await fetchOAuthProfile(providerKey, code, redirectUri);

        let user = null;
        let isNew = false;

        if (stateData.lu) {
          const loggedUser = await store.getUser(stateData.lu);
          if (loggedUser) {
            const nextOauth = Object.assign({}, loggedUser.oauth || {}, { [providerKey]: profile.providerId });
            const patch = { oauth: nextOauth };
            if (!loggedUser.email && profile.email) patch.email = profile.email;
            user = (await store.updateUser(loggedUser.username, patch)) || loggedUser;
          }
        }

        if (!user) {
          user = await store.findUserByOAuth(providerKey, profile.providerId);
        }

        if (!user && profile.email) {
          const byEmail = await store.findUserByEmail(profile.email);
          if (byEmail) {
            const nextOauth = Object.assign({}, byEmail.oauth || {}, { [providerKey]: profile.providerId });
            user = (await store.updateUser(byEmail.username, { oauth: nextOauth })) || byEmail;
          }
        }

        if (!user) {
          for (let attempt = 0; attempt < 3 && !user; attempt++) {
            const username = await makeUniqueUsername(profile.displayName, providerKey);
            try {
              user = await store.createUser({
                username,
                email: profile.email || '',
                salt: '',
                passwordHash: '',
                authProvider: providerKey,
                oauth: { [providerKey]: profile.providerId },
                gold: 500,
                resources: defaultResources(),
                power: 1000,
                vip: false,
                snapshot: {},
                createdAt: Date.now(),
                displayName: String(profile.displayName || '').slice(0, 28)
              });
              isNew = true;
            } catch (createErr) {
              if (createErr.status !== 409) throw createErr;
            }
          }
          if (!user) throw new Error('Não foi possível criar um nome de usuário único.');
        }

        store.touchLastSeen(user.username);
        const token = signToken(user.username);
        return sendHtml(res, 200, renderOAuthCallbackPage({
          ok: true,
          token,
          user: publicProfile(user),
          isNew
        }, returnUrl));
      } catch (oauthErr) {
        return sendHtml(res, 400, renderOAuthCallbackPage({
          ok: false,
          error: oauthErr.message || 'Erro ao autenticar com rede social.'
        }, returnUrl));
      }
    }

    const shortPbMatch = req.method === 'POST' && url.pathname.match(/^\/api\/pb\/([a-zA-Z0-9_-]{12,64})$/);
    if ((req.method === 'POST' && url.pathname === '/api/payments/pagbank/webhook') || shortPbMatch) {
      if (!PAGBANK_WEBHOOK_SECRET) {
        return sendJson(res, 503, { error: 'PAGBANK_WEBHOOK_SECRET não configurado.' });
      }
      const headerTok = String(req.headers['x-webhook-token'] || '');
      const queryTok = String(url.searchParams.get('token') || '');
      const pathTok = shortPbMatch ? String(shortPbMatch[1] || '') : '';
      const validHeader = !!(headerTok && timingSafeEqualStr(headerTok, PAGBANK_WEBHOOK_SECRET));
      const validQuery = !!(queryTok && (
        timingSafeEqualStr(queryTok, PAGBANK_WEBHOOK_SECRET) ||
        (PAGBANK_WEBHOOK_URL_TOKEN && timingSafeEqualStr(queryTok, PAGBANK_WEBHOOK_URL_TOKEN)) ||
        (PAGBANK_WEBHOOK_SHORT_TOKEN && timingSafeEqualStr(queryTok, PAGBANK_WEBHOOK_SHORT_TOKEN))
      ));
      const validPath = !!(pathTok && PAGBANK_WEBHOOK_SHORT_TOKEN && timingSafeEqualStr(pathTok, PAGBANK_WEBHOOK_SHORT_TOKEN));
      if (!validHeader && !validQuery && !validPath) {
        return sendJson(res, 401, { error: 'Webhook não autorizado.' });
      }
      const b = await readBody(req);
      const refId = String(b.reference_id || '').trim();
      const paid =
        (Array.isArray(b.charges) && b.charges.some((c) => c && String(c.status || '').toUpperCase() === 'PAID')) ||
        String(b.status || '').toUpperCase() === 'PAID';
      if (!refId || !paid) return sendJson(res, 200, { ok: true, ignored: true });

      const ord = await store.getOrder(refId);
      if (!ord) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      if (ord.status === 'PAID') return sendJson(res, 200, { ok: true, duplicate: true });

      const pkg = CATALOG_BRL[ord.packageId];
      const result = await store.completeOrder(refId, pkg ? pkg.gold : 0, !!(pkg && pkg.vip));
      if (result.status === 'duplicate') return sendJson(res, 200, { ok: true, duplicate: true });
      if (result.status === 'not_found' || result.status === 'user_not_found') {
        return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const b = await readBody(req);
      const username = String(b.username || '').trim().toLowerCase();
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');
      if (!validUsername(username) || password.length < 6) {
        return sendJson(res, 400, { error: 'Usuário inválido ou senha menor que 6 caracteres.' });
      }
      const { salt, hash } = hashPassword(password);
      const created = await store.createUser({
        username,
        email,
        salt,
        passwordHash: hash,
        authProvider: 'local',
        oauth: {},
        gold: 500,
        resources: defaultResources(),
        power: 1000,
        vip: false,
        snapshot: {},
        createdAt: Date.now()
      });
      return sendJson(res, 201, { token: signToken(username), user: publicProfile(created) });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const b = await readBody(req);
      const username = String(b.username || '').trim().toLowerCase();
      const password = String(b.password || '');
      const user = await store.getUser(username);
      if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Usuário ou senha inválidos.' });
      }
      store.touchLastSeen(username);
      return sendJson(res, 200, { token: signToken(username), user: publicProfile(user) });
    }

    // ---------- Rotas Autenticadas ----------
    const authUser = verifyToken(req.headers.authorization);
    if (!authUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });
    store.touchLastSeen(authUser);

    if (req.method === 'GET' && url.pathname === '/api/state') {
      const user = await store.getUser(authUser);
      if (!user) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const [unreadDmCount, friendRels, allT, recentIncomingRaids] = await Promise.all([
        store.getUnreadDmCount(authUser).catch(() => 0),
        store.getFriendRelationsFor(authUser).catch(() => []),
        store.getTerritoriesRaw().catch(() => []),
        store.countRecentIncomingRaids(authUser, Date.now() - 24 * 3600 * 1000).catch(() => 0)
      ]);
      const pendingFriendRequests = friendRels.filter(
        (r) => r.status === 'pending' && r.requested_by !== authUser
      ).length;
      const territoriesCount = allT.filter((t) => t.owner === authUser).length;
      return sendJson(res, 200, {
        user: Object.assign(publicProfile(user), { territoriesCount }),
        snapshot: user.snapshot || {},
        unreadDmCount,
        pendingFriendRequests,
        recentIncomingRaids,
        catalogBrl: CATALOG_BRL,
        catalogArmy: CATALOG_ARMY,
        catalogShields: CASTLE_SHIELDS,
        ronin: getRoninPublicConfig(),
        avatars: ALLOWED_AVATARS,
        frames: ALLOWED_FRAMES
      });
    }

    // Atualizar perfil próprio
    if (req.method === 'POST' && url.pathname === '/api/profile/update') {
      const b = await readBody(req);
      const patch = {};
      if (b.displayName !== undefined) {
        const dn = String(b.displayName || '').trim().slice(0, 28);
        if (containsBlockedTerm(dn)) return sendJson(res, 400, { error: 'Nome de exibição bloqueado pela moderação.' });
        patch.displayName = dn;
      }
      if (b.bio !== undefined) {
        const bio = String(b.bio || '').trim().slice(0, 160);
        if (containsBlockedTerm(bio)) return sendJson(res, 400, { error: 'Bio bloqueada pela moderação.' });
        patch.bio = bio;
      }
      if (b.clanTag !== undefined) {
        const tag = String(b.clanTag || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (tag && containsBlockedTerm(tag)) return sendJson(res, 400, { error: 'Sigla de clã bloqueada pela moderação.' });
        patch.clanTag = tag;
      }
      if (b.avatar !== undefined) {
        const av = String(b.avatar || '').trim();
        patch.avatar = ALLOWED_AVATARS.includes(av) ? av : '👑';
      }
      if (b.avatarUrl !== undefined) {
        patch.avatarUrl = sanitizeAvatarUrl(b.avatarUrl);
      }
      if (b.frameColor !== undefined) {
        const fc = String(b.frameColor || '').trim().toLowerCase();
        patch.frameColor = ALLOWED_FRAMES.includes(fc) ? fc : '#38bdf8';
      }
      if (!Object.keys(patch).length) {
        return sendJson(res, 400, { error: 'Nenhum campo para atualizar.' });
      }
      const updated = await store.updateUser(authUser, patch);
      if (!updated) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      return sendJson(res, 200, { ok: true, user: publicProfile(updated) });
    }

    // Treinar exército (aumenta poder permanente com ouro online)
    if (req.method === 'POST' && url.pathname === '/api/army/train') {
      const b = await readBody(req);
      const pack = CATALOG_ARMY[b.packId];
      if (!pack) return sendJson(res, 400, { error: 'Pacote de treinamento inválido.' });
      const resAdj = await store.adjustGold(authUser, -pack.price, false, 0);
      if (resAdj.status === 'not_found') return sendJson(res, 404, { error: 'Conta não encontrada.' });
      if (resAdj.status === 'insufficient') return sendJson(res, 400, { error: 'Ouro insuficiente para treinar.' });
      const nextPower = (Number(resAdj.user.power) || 0) + pack.power;
      const updated = (await store.updateUser(authUser, { power: nextPower })) || Object.assign({}, resAdj.user, { power: nextPower });
      return sendJson(res, 200, { ok: true, addedPower: pack.power, user: publicProfile(updated) });
    }

    // ---------- Amigos ----------
    if (req.method === 'GET' && url.pathname === '/api/friends') {
      const rels = await store.getFriendRelationsFor(authUser);
      const peerNames = rels.map((r) => (r.user_a === authUser ? r.user_b : r.user_a));
      const userMap = await store.getUsersByNames(peerNames);
      const friends = [];
      const incoming = [];
      const outgoing = [];
      rels.forEach((r) => {
        const peer = r.user_a === authUser ? r.user_b : r.user_a;
        const u = userMap.get(peer);
        const card = u ? publicCard(u) : { username: peer, avatar: '👑', frameColor: '#38bdf8', power: 0, gold: 0, lastSeen: 0 };
        card.since = Number(r.updated_at || r.created_at) || 0;
        if (r.status === 'accepted') friends.push(card);
        else if (r.requested_by === authUser) outgoing.push(card);
        else incoming.push(card);
      });
      friends.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
      return sendJson(res, 200, { friends, incoming, outgoing });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/request') {
      const b = await readBody(req);
      const target = String(b.target || '').trim().toLowerCase();
      if (!validUsername(target)) return sendJson(res, 400, { error: 'Usuário alvo inválido.' });
      if (target === authUser) return sendJson(res, 400, { error: 'Você não pode adicionar a si mesmo.' });
      const exists = await store.usernameExists(target);
      if (!exists) return sendJson(res, 404, { error: 'Jogador não encontrado.' });
      const result = await store.requestFriend(authUser, target);
      return sendJson(res, 200, { ok: true, status: result.status });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/accept') {
      const b = await readBody(req);
      const target = String(b.target || '').trim().toLowerCase();
      if (!validUsername(target)) return sendJson(res, 400, { error: 'Usuário alvo inválido.' });
      const ok = await store.acceptFriend(authUser, target);
      if (!ok) return sendJson(res, 404, { error: 'Pedido de amizade não encontrado.' });
      return sendJson(res, 200, { ok: true, status: 'accepted' });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/remove') {
      const b = await readBody(req);
      const target = String(b.target || '').trim().toLowerCase();
      if (!validUsername(target)) return sendJson(res, 400, { error: 'Usuário alvo inválido.' });
      await store.removeFriend(authUser, target);
      return sendJson(res, 200, { ok: true });
    }

    // ---------- Chat Privado (DM) ----------
    if (req.method === 'GET' && url.pathname === '/api/dm/conversations') {
      const data = await store.getDmConversations(authUser);
      return sendJson(res, 200, data);
    }

    const dmThreadMatch = url.pathname.match(/^\/api\/dm\/([^/]+)$/);
    if (dmThreadMatch) {
      let peer = '';
      try { peer = decodeURIComponent(dmThreadMatch[1]).trim().toLowerCase(); } catch (_) {}
      if (!validUsername(peer)) return sendJson(res, 400, { error: 'Usuário inválido.' });
      if (peer === authUser) return sendJson(res, 400, { error: 'Não é possível abrir chat consigo mesmo.' });

      if (req.method === 'GET') {
        const peerUser = await store.getUser(peer);
        if (!peerUser) return sendJson(res, 404, { error: 'Jogador não encontrado.' });
        const [messages, rel] = await Promise.all([
          store.getDmMessages(authUser, peer),
          store.getFriendshipBetween(authUser, peer).catch(() => null)
        ]);
        const friendship = !rel ? 'none' : (rel.status === 'accepted' ? 'accepted' : (rel.requested_by === authUser ? 'pending_out' : 'pending_in'));
        return sendJson(res, 200, { peer: publicCard(peerUser), friendship, messages });
      }

      if (req.method === 'POST') {
        const lastAt = dmRate.get(authUser) || 0;
        if (Date.now() - lastAt < DM_COOLDOWN_MS) {
          return sendJson(res, 429, { error: 'Aguarde 1,5s entre mensagens privadas.' });
        }
        const peerExists = await store.usernameExists(peer);
        if (!peerExists) return sendJson(res, 404, { error: 'Jogador não encontrado.' });
        const b = await readBody(req);
        const text = String(b.text || '').trim().slice(0, 260);
        if (!text) return sendJson(res, 400, { error: 'Mensagem vazia.' });
        if (isModeratedMessage(text)) {
          return sendJson(res, 400, { error: 'Mensagem bloqueada pela moderação automática.' });
        }
        dmRate.set(authUser, Date.now());
        const messages = await store.addDmMessage(authUser, peer, text);
        return sendJson(res, 201, { ok: true, messages });
      }
    }

    // ---------- Disputa de Territórios ----------
    if (req.method === 'POST' && url.pathname === '/api/territories/attack') {
      const now = Date.now();
      const lastAtk = attackRate.get(authUser) || 0;
      if (now - lastAtk < ATTACK_COOLDOWN_MS) {
        const waitSec = Math.ceil((ATTACK_COOLDOWN_MS - (now - lastAtk)) / 1000);
        return sendJson(res, 429, { error: 'Suas tropas estão se reagrupando. Aguarde ' + waitSec + 's.' });
      }
      const b = await readBody(req);
      const territoryId = String(b.territoryId || '').trim();
      const reinforceGold = Math.min(MAX_REINFORCE_GOLD, Math.max(0, Math.floor(Number(b.reinforceGold) || 0)));

      const territory = await store.getTerritoryById(territoryId);
      if (!territory) return sendJson(res, 404, { error: 'Território não encontrado.' });
      if (territory.owner === authUser) {
        return sendJson(res, 400, { error: 'Este território já pertence a você! Use Reforçar ou Coletar.' });
      }
      if (territory.owner && territory.shieldUntil > now) {
        const mins = Math.ceil((territory.shieldUntil - now) / 60000);
        return sendJson(res, 409, { error: 'Território protegido por escudo (~' + mins + ' min restantes).' });
      }

      const attacker = await store.getUser(authUser);
      if (!attacker) return sendJson(res, 404, { error: 'Conta não encontrada.' });

      const defender = territory.owner ? await store.getUser(territory.owner) : null;
      const wasNeutral = !defender;

      // Debita o ouro de reforço antes da batalha (atômico)
      if (reinforceGold > 0) {
        const debit = await store.adjustGold(authUser, -reinforceGold, false, 0);
        if (debit.status !== 'ok') {
          return sendJson(res, 400, { error: 'Ouro insuficiente para esse reforço de guerra.' });
        }
      }

      attackRate.set(authUser, now);

      const defMult = 1 + (territory.defenseBonus || 0) / 100;
      const atkBase = (Number(attacker.power) || 0) + (reinforceGold * 2);
      const defBase = wasNeutral
        ? territory.garrisonPower * defMult
        : (Math.floor((Number(defender.power) || 0) * 0.65) + territory.garrisonPower) * defMult;

      const atkRoll = 1 + Math.random() * (wasNeutral ? 0.14 : 0.15);
      const defRoll = 1 + Math.random() * (wasNeutral ? 0.10 : 0.15);

      const atkTotal = Math.round(atkBase * atkRoll);
      const defTotal = Math.round(defBase * defRoll);
      const victory = atkTotal > defTotal;

      let updatedTerritory = territory;
      let goldReward = 0;
      let stolenGold = 0;
      let powerGain = 0;
      let finalAttacker = attacker;

      if (victory) {
        const baseGar = TERRITORY_BASE_GARRISON[territory.id] || 600;
        const newGar = Math.min(MAX_GARRISON, Math.max(baseGar, Math.round(territory.garrisonPower * 0.6 + reinforceGold * 1.5)));
        const captured = await store.captureTerritoryAtomic(territory.id, !territory.owner, now, authUser, newGar);
        if (!captured) {
          if (reinforceGold > 0) {
            await store.adjustGold(authUser, reinforceGold, false, 0).catch(() => {});
          }
          return sendJson(res, 409, { error: 'Outro jogador acabou de conquistar ou proteger este território. Atualize o mapa.' });
        }
        updatedTerritory = captured;

        if (wasNeutral) {
          goldReward = territory.tier * 120;
        } else {
          stolenGold = Math.min(Math.floor((Number(defender.gold) || 0) * 0.05), 300);
          goldReward = (territory.tier * 150) + stolenGold;
        }
        powerGain = territory.tier * 35;

        const adjWin = await store.adjustGold(authUser, goldReward, false, 0);
        const curAtk = adjWin.status === 'ok' ? adjWin.user : attacker;
        finalAttacker = (await store.updateUser(authUser, {
          wins: (Number(curAtk.wins) || 0) + 1,
          power: (Number(curAtk.power) || 0) + powerGain
        })) || curAtk;

        if (defender) {
          if (stolenGold > 0) {
            await store.adjustGold(defender.username, -stolenGold, false, 0).catch(() => {});
          }
          await store.updateUser(defender.username, {
            losses: (Number(defender.losses) || 0) + 1
          }).catch(() => {});
        }
      } else {
        finalAttacker = (await store.updateUser(authUser, {
          losses: (Number(attacker.losses) || 0) + 1
        })) || attacker;

        if (defender) {
          const defBonus = territory.tier * 60;
          goldReward = defBonus;
          await store.adjustGold(defender.username, defBonus, false, 0).catch(() => {});
          await store.updateUser(defender.username, {
            wins: (Number(defender.wins) || 0) + 1
          }).catch(() => {});
        }
      }

      const battle = await store.addBattle({
        territoryId: territory.id,
        territoryName: territory.name,
        attacker: authUser,
        defender: defender ? defender.username : '',
        attackerPower: atkTotal,
        defenderPower: defTotal,
        winner: victory ? authUser : (defender ? defender.username : 'Guarnição Neutra'),
        goldReward,
        at: now
      }).catch(() => null);

      const refreshedUser = (await store.getUser(authUser)) || finalAttacker;
      return sendJson(res, 200, {
        ok: true,
        victory,
        territory: computeTerritoryView(updatedTerritory, victory ? refreshedUser : defender, now),
        battle,
        breakdown: {
          attackerBase: Math.round(atkBase),
          attackerRollPct: Math.round((atkRoll - 1) * 100),
          attackerTotal: atkTotal,
          defenderBase: Math.round(defBase),
          defenderRollPct: Math.round((defRoll - 1) * 100),
          defenderTotal: defTotal,
          reinforceGold,
          goldReward,
          stolenGold,
          powerGain
        },
        user: publicProfile(refreshedUser)
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/territories/reinforce') {
      const b = await readBody(req);
      const territoryId = String(b.territoryId || '').trim();
      const gold = Math.floor(Number(b.gold) || 0);
      if (gold < 100 || gold > MAX_REINFORCE_GOLD) {
        return sendJson(res, 400, { error: 'Invista entre 100 e 10.000 de ouro para reforçar.' });
      }
      const cur = await store.getTerritoryById(territoryId);
      if (!cur) return sendJson(res, 404, { error: 'Território não encontrado.' });
      if (cur.owner !== authUser) return sendJson(res, 403, { error: 'Apenas o dono pode reforçar este território.' });
      if (cur.garrisonPower >= MAX_GARRISON) return sendJson(res, 400, { error: 'Guarnição já está no limite máximo.' });

      const debit = await store.adjustGold(authUser, -gold, false, 0);
      if (debit.status !== 'ok') return sendJson(res, 400, { error: 'Ouro insuficiente.' });

      const extraPower = gold * 2;
      const updatedT = await store.reinforceTerritory(territoryId, authUser, extraPower);
      if (!updatedT) {
        await store.adjustGold(authUser, gold, false, 0).catch(() => {});
        return sendJson(res, 409, { error: 'Não foi possível reforçar (você perdeu o território).' });
      }
      return sendJson(res, 200, {
        ok: true,
        addedGarrison: extraPower,
        territory: computeTerritoryView(updatedT, debit.user, Date.now()),
        user: publicProfile(debit.user)
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/territories/collect') {
      const b = await readBody(req);
      const targetId = b.territoryId ? String(b.territoryId).trim() : '';
      const now = Date.now();
      const allT = await store.getTerritoriesRaw();
      const mine = allT.filter((t) => t.owner === authUser && (!targetId || t.id === targetId));
      if (!mine.length) return sendJson(res, 400, { error: 'Você não possui esse território.' });

      let totalGold = 0;
      let totalRes = 0;
      let collectedCount = 0;

      for (let i = 0; i < mine.length; i++) {
        const t = mine[i];
        const elapsedMs = t.lastCollectAt > 0 ? Math.max(0, now - t.lastCollectAt) : 0;
        if (elapsedMs < COLLECT_MIN_MS) continue;
        const hours = Math.min(COLLECT_CAP_HOURS, elapsedMs / 3600000);
        const g = Math.floor(t.incomeGold * hours);
        const r = Math.floor(t.incomeRes * hours);
        if (g <= 0 && r <= 0) continue;
        const claimed = await store.claimTerritoryCollectAtomic(t.id, authUser, t.lastCollectAt, now);
        if (claimed) {
          totalGold += g;
          totalRes += r;
          collectedCount += 1;
        }
      }

      if (!collectedCount) {
        return sendJson(res, 400, { error: 'Aguarde ao menos 1 minuto desde a última coleta para colher tributos.' });
      }

      const adj = await store.adjustGold(authUser, totalGold, false, totalRes);
      const updatedUser = adj.status === 'ok' ? adj.user : (await store.getUser(authUser));
      return sendJson(res, 200, {
        ok: true,
        collectedCount,
        goldEarned: totalGold,
        resEarned: totalRes,
        user: updatedUser ? publicProfile(updatedUser) : null
      });
    }

    // ---------- Ataque entre Castelos (PvP) ----------
    if (req.method === 'GET' && url.pathname === '/api/castle/targets') {
      const now = Date.now();
      const [me, rawTargets, myLog] = await Promise.all([
        store.getUser(authUser),
        store.getCastleTargets(authUser),
        store.getCastleAttacks(15, authUser).catch(() => [])
      ]);
      if (!me) return sendJson(res, 404, { error: 'Conta não encontrada.' });

      const targets = rawTargets.map((u) => {
        const card = publicCard(u);
        const resObj = u.resources || defaultResources();
        const estGold = Math.min(CASTLE_LOOT_GOLD_CAP, Math.max(0, Math.floor((Number(u.gold) || 0) * CASTLE_LOOT_GOLD_PCT)));
        const estFood = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(resObj.food) || 0) * CASTLE_LOOT_RES_PCT)));
        const estWood = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(resObj.wood) || 0) * CASTLE_LOOT_RES_PCT)));
        const estStone = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(resObj.stone) || 0) * CASTLE_LOOT_RES_PCT)));
        const estIron = Math.min(CASTLE_LOOT_RES_CAP, Math.max(0, Math.floor((Number(resObj.iron) || 0) * CASTLE_LOOT_RES_PCT)));
        const defEst = Math.round(Math.max(200, Number(u.power) || 0) * (1 + card.castleWallBonusPct / 100));
        const pairAt = castlePairRate.get(authUser + '|' + u.username) || 0;
        const pairRemainingMs = Math.max(0, CASTLE_PAIR_COOLDOWN_MS - (now - pairAt));
        return Object.assign(card, {
          defenseEstimate: defEst,
          pairCooldownRemainingMs: pairRemainingMs,
          estimatedLoot: {
            gold: estGold,
            food: estFood,
            wood: estWood,
            stone: estStone,
            iron: estIron,
            totalRes: estFood + estWood + estStone + estIron
          }
        });
      });

      return sendJson(res, 200, {
        me: publicProfile(me),
        targets,
        logs: myLog,
        globalCooldownRemainingMs: Math.max(0, CASTLE_ATTACK_COOLDOWN_MS - (now - (castleAttackRate.get(authUser) || 0))),
        catalogShields: CASTLE_SHIELDS,
        serverTime: now
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/castle/log') {
      const mineOnly = url.searchParams.get('mine') === '1';
      const logs = await store.getCastleAttacks(25, mineOnly ? authUser : '');
      return sendJson(res, 200, { logs });
    }

    if (req.method === 'POST' && url.pathname === '/api/castle/upgrade-wall') {
      const me = await store.getUser(authUser);
      if (!me) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      const curLvl = Math.max(1, Math.min(CASTLE_WALL_MAX, Number(me.castleWallLevel) || 1));
      if (curLvl >= CASTLE_WALL_MAX) {
        return sendJson(res, 400, { error: 'Sua muralha já está no nível máximo (' + CASTLE_WALL_MAX + ').' });
      }
      const cost = wallUpgradeCost(curLvl);
      const debit = await store.adjustGold(authUser, -cost, false, 0);
      if (debit.status !== 'ok') {
        return sendJson(res, 400, { error: 'Ouro insuficiente (necessário ' + cost + ' ouro).' });
      }
      const nextLvl = curLvl + 1;
      const nextPower = (Number(debit.user.power) || 0) + CASTLE_WALL_POWER_BONUS;
      const updated = (await store.updateUser(authUser, {
        castleWallLevel: nextLvl,
        power: nextPower
      })) || Object.assign({}, debit.user, { castleWallLevel: nextLvl, power: nextPower });
      return sendJson(res, 200, {
        ok: true,
        wallLevel: nextLvl,
        wallBonusPct: nextLvl * CASTLE_WALL_DEF_PCT_PER_LVL,
        addedPower: CASTLE_WALL_POWER_BONUS,
        cost,
        user: publicProfile(updated)
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/castle/shield') {
      const b = await readBody(req);
      const pkg = CASTLE_SHIELDS[b.shieldId];
      if (!pkg) return sendJson(res, 400, { error: 'Escudo inválido.' });
      const now = Date.now();
      const debit = await store.adjustGold(authUser, -pkg.price, false, 0);
      if (debit.status !== 'ok') {
        return sendJson(res, 400, { error: 'Ouro insuficiente para ativar ' + pkg.label + '.' });
      }
      const baseTime = Math.max(now, Number(debit.user.castleShieldUntil) || 0);
      const nextUntil = Math.min(now + 48 * 3600 * 1000, baseTime + pkg.durationMs);
      const updated = (await store.updateUser(authUser, { castleShieldUntil: nextUntil })) ||
                      Object.assign({}, debit.user, { castleShieldUntil: nextUntil });
      return sendJson(res, 200, {
        ok: true,
        shieldLabel: pkg.label,
        castleShieldUntil: nextUntil,
        user: publicProfile(updated)
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/castle/attack') {
      const now = Date.now();
      const b = await readBody(req);
      const target = String(b.target || '').trim().toLowerCase();
      const reinforceGold = Math.min(MAX_REINFORCE_GOLD, Math.max(0, Math.floor(Number(b.reinforceGold) || 0)));
      const breakShield = !!b.breakShield;

      if (!validUsername(target)) return sendJson(res, 400, { error: 'Alvo inválido.' });
      if (target === authUser) return sendJson(res, 400, { error: 'Você não pode atacar o seu próprio castelo.' });

      const lastAtk = castleAttackRate.get(authUser) || 0;
      if (now - lastAtk < CASTLE_ATTACK_COOLDOWN_MS) {
        const waitSec = Math.ceil((CASTLE_ATTACK_COOLDOWN_MS - (now - lastAtk)) / 1000);
        return sendJson(res, 429, { error: 'Suas tropas estão retornando da marcha. Aguarde ' + waitSec + 's.' });
      }
      const pairKey = authUser + '|' + target;
      const lastPair = castlePairRate.get(pairKey) || 0;
      if (now - lastPair < CASTLE_PAIR_COOLDOWN_MS) {
        const waitMin = Math.ceil((CASTLE_PAIR_COOLDOWN_MS - (now - lastPair)) / 60000);
        return sendJson(res, 429, { error: 'Você já atacou este castelo recentemente. Aguarde ~' + waitMin + ' min.' });
      }

      const [attacker, defender] = await Promise.all([
        store.getUser(authUser),
        store.getUser(target)
      ]);
      if (!attacker) return sendJson(res, 404, { error: 'Sua conta não foi encontrada.' });
      if (!defender) return sendJson(res, 404, { error: 'Castelo inimigo não encontrado.' });

      if (Number(defender.castleShieldUntil || 0) > now) {
        const mins = Math.ceil((Number(defender.castleShieldUntil) - now) / 60000);
        return sendJson(res, 409, { error: 'Este castelo está protegido por escudo (~' + mins + ' min restantes).' });
      }

      if (Number(attacker.castleShieldUntil || 0) > now && !breakShield) {
        return sendJson(res, 409, {
          error: 'Atacar outro castelo vai remover o seu Escudo de Paz atual. Confirme para atacar.',
          needsShieldBreak: true
        });
      }

      // Debita reforço de guerra antes de rolar a batalha
      if (reinforceGold > 0) {
        const debit = await store.adjustGold(authUser, -reinforceGold, false, 0);
        if (debit.status !== 'ok') {
          return sendJson(res, 400, { error: 'Ouro insuficiente para esse reforço de ataque.' });
        }
      }

      castleAttackRate.set(authUser, now);
      castlePairRate.set(pairKey, now);

      const wallLevel = Math.max(1, Math.min(CASTLE_WALL_MAX, Number(defender.castleWallLevel) || 1));
      const wallBonusPct = wallLevel * CASTLE_WALL_DEF_PCT_PER_LVL;
      const atkBase = (Number(attacker.power) || 0) + (reinforceGold * 2);
      const defBase = Math.max(200, Number(defender.power) || 0) * (1 + wallBonusPct / 100);
      const atkRoll = 1 + Math.random() * 0.16;
      const defRoll = 1 + Math.random() * 0.16;
      const atkTotal = Math.round(atkBase * atkRoll);
      const defTotal = Math.round(defBase * defRoll);
      const victory = atkTotal > defTotal;

      let lootGold = 0, lootFood = 0, lootWood = 0, lootStone = 0, lootIron = 0, powerGain = 0, defenseTrophy = 0;
      let defenderShieldUntil = Number(defender.castleShieldUntil) || 0;

      if (victory) {
        const resLoot = await store.applyCastleRaidVictory(authUser, target, now);
        if (!resLoot || resLoot.status !== 'ok') {
          if (reinforceGold > 0) await store.adjustGold(authUser, reinforceGold, false, 0).catch(() => {});
          castlePairRate.delete(pairKey);
          if (resLoot && resLoot.status === 'shielded') {
            return sendJson(res, 409, { error: 'Outro jogador acabou de atacar este castelo (escudo ativado).' });
          }
          return sendJson(res, 500, { error: 'Falha ao aplicar resultado do saque.' });
        }
        lootGold = Number(resLoot.lootGold) || 0;
        lootFood = Number(resLoot.lootFood) || 0;
        lootWood = Number(resLoot.lootWood) || 0;
        lootStone = Number(resLoot.lootStone) || 0;
        lootIron = Number(resLoot.lootIron) || 0;
        powerGain = Number(resLoot.powerGain) || 0;
        defenderShieldUntil = Number(resLoot.defenderShieldUntil) || (now + CASTLE_RECOVERY_SHIELD_MS);
      } else {
        await store.updateUser(authUser, {
          losses: (Number(attacker.losses) || 0) + 1,
          castleShieldUntil: 0
        }).catch(() => {});
        defenseTrophy = CASTLE_DEFENSE_TROPHY_GOLD + Math.min(450, Math.floor(reinforceGold * 0.10));
        await store.adjustGold(target, defenseTrophy, false, 0).catch(() => {});
        await store.updateUser(target, {
          wins: (Number(defender.wins) || 0) + 1,
          lastAttackedAt: now,
          lastAttackedBy: authUser
        }).catch(() => {});
      }

      const raid = await store.addCastleAttack({
        attacker: authUser,
        defender: target,
        attackerPower: atkTotal,
        defenderPower: defTotal,
        wallLevel,
        reinforceGold,
        winner: victory ? authUser : target,
        lootGold,
        lootFood,
        lootWood,
        lootStone,
        lootIron,
        at: now
      }).catch(() => null);

      const refreshedUser = (await store.getUser(authUser)) || attacker;
      return sendJson(res, 200, {
        ok: true,
        victory,
        target,
        raid,
        breakdown: {
          attackerBase: Math.round(atkBase),
          attackerRollPct: Math.round((atkRoll - 1) * 100),
          attackerTotal: atkTotal,
          defenderBase: Math.round(defBase),
          defenderRollPct: Math.round((defRoll - 1) * 100),
          defenderTotal: defTotal,
          wallLevel,
          wallBonusPct,
          reinforceGold,
          lootGold,
          lootFood,
          lootWood,
          lootStone,
          lootIron,
          powerGain,
          defenseTrophy,
          defenderShieldUntil
        },
        user: publicProfile(refreshedUser)
      });
    }

    // ---------- Chat Global ----------
    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const lastAt = chatRate.get(authUser) || 0;
      if (Date.now() - lastAt < 2500) return sendJson(res, 429, { error: 'Aguarde 2,5s entre mensagens.' });
      const b = await readBody(req);
      const text = String(b.text || '').trim().slice(0, 180);
      if (!text) return sendJson(res, 400, { error: 'Mensagem vazia.' });
      if (isModeratedMessage(text)) {
        return sendJson(res, 400, { error: 'Mensagem bloqueada pela moderação automática.' });
      }
      const u = await store.getUser(authUser);
      if (!u) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      chatRate.set(authUser, Date.now());
      const messages = await store.addChatMessage({
        user: authUser,
        vip: !!(isAdminUser(u) || u.vip),
        text,
        at: Date.now()
      });
      return sendJson(res, 201, { ok: true, messages });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/buy') {
      const b = await readBody(req);
      const item = CATALOG_GOLD[b.itemId];
      if (!item) return sendJson(res, 400, { error: 'Item inválido.' });
      const resAdj = await store.adjustGold(authUser, -item.price, false, item.res);
      if (resAdj.status === 'not_found') return sendJson(res, 404, { error: 'Conta não encontrada.' });
      if (resAdj.status === 'insufficient') return sendJson(res, 400, { error: 'Ouro insuficiente.' });
      return sendJson(res, 200, { ok: true, user: publicProfile(resAdj.user) });
    }

    if (req.method === 'POST' && url.pathname === '/api/payments/pagbank/create') {
      if (!PAGBANK_TOKEN || !PAGBANK_WEBHOOK_SECRET) {
        return sendJson(res, 503, { error: 'Checkout PagBank ainda não configurado (defina PAGBANK_TOKEN e PAGBANK_WEBHOOK_SECRET no Render).' });
      }
      const b = await readBody(req);
      const pkg = CATALOG_BRL[b.packageId];
      if (!pkg) return sendJson(res, 400, { error: 'Pacote inválido.' });
      const user = await store.getUser(authUser);
      if (!user) return sendJson(res, 404, { error: 'Conta não encontrada.' });

      const customerEmail = String(b.customerEmail || user.email || '').trim().toLowerCase();
      const taxId = String(b.taxId || '').replace(/\D/g, '');
      if (!customerEmail || !customerEmail.includes('@') || taxId.length !== 11) {
        return sendJson(res, 400, { error: 'Informe e-mail válido e CPF (11 dígitos) para gerar Pix.' });
      }

      const refId = 'TS-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
      await store.createOrder(refId, authUser, b.packageId);

      const payload = {
        reference_id: refId,
        customer: {
          name: String(b.customerName || user.displayName || authUser).trim().slice(0, 60),
          email: customerEmail,
          tax_id: taxId
        },
        items: [{ reference_id: b.packageId, name: pkg.label, quantity: 1, unit_amount: pkg.amountCents }],
        qr_codes: [{ amount: { value: pkg.amountCents } }]
      };

      let webhookOrigin = '';
      try {
        const parsedBase = new URL(getServerBaseUrl(req));
        if (parsedBase.protocol === 'https:') webhookOrigin = parsedBase.origin;
      } catch (_) {}
      if (webhookOrigin && PAGBANK_WEBHOOK_SHORT_TOKEN) {
        const notifUrl = webhookOrigin + '/api/pb/' + PAGBANK_WEBHOOK_SHORT_TOKEN;
        if (notifUrl.length <= 100) {
          payload.notification_urls = [notifUrl];
        }
      }

      const resp = await fetch(PAGBANK_BASE_URL + '/orders', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + PAGBANK_TOKEN,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const rawResp = await resp.text();
      let data = {};
      if (rawResp) {
        try { data = JSON.parse(rawResp); } catch (_) { data = { raw: rawResp }; }
      }
      if (!resp.ok) {
        store.setOrderStatus(refId, 'FAILED').catch(() => {});
        const firstErrObj = Array.isArray(data && data.error_messages) ? data.error_messages[0] : null;
        const firstErr = firstErrObj
          ? [firstErrObj.parameter_name, firstErrObj.description || firstErrObj.error].filter(Boolean).join(' - ')
          : '';
        return sendJson(res, 502, {
          error: firstErr ? ('Falha PagBank: ' + firstErr) : 'Falha PagBank',
          detail: data
        });
      }
      return sendJson(res, 200, { reference_id: refId, order: data });
    }

    const orderStatusMatch = req.method === 'GET' && url.pathname.match(/^\/api\/payments\/pagbank\/status\/([^/]+)$/);
    if (orderStatusMatch) {
      let refId = '';
      try { refId = decodeURIComponent(orderStatusMatch[1]).trim(); } catch (_) {}
      if (!refId) return sendJson(res, 400, { error: 'Referência inválida.' });
      const ord = await store.getOrder(refId);
      if (!ord || ord.username !== authUser) {
        return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      }
      const out = {
        reference_id: ord.referenceId,
        packageId: ord.packageId,
        status: ord.status,
        paid: ord.status === 'PAID'
      };
      if (out.paid) {
        const u = await store.getUser(authUser);
        if (u) out.user = publicProfile(u);
      }
      return sendJson(res, 200, out);
    }

    // ---------- Checkout Web-Only Ronin Saigon Testnet L2 (chain_id=202601) ----------
    if (req.method === 'POST' && url.pathname === '/api/payments/ronin/create') {
      if (!PAYMENTS_RONIN_ENABLED) {
        return sendJson(res, 503, { error: 'Pagamentos Ronin Saigon L2 estão desativados (PAYMENTS_RONIN_ENABLED != true).' });
      }
      if (!isRoninReady()) {
        return sendJson(res, 503, { error: 'Configure RONIN_RPC_URL, RONIN_TREASURY_ADDRESS e RONIN_PRICE_MAP_JSON no servidor.' });
      }
      const b = await readBody(req);
      const channel = String(b.channel || '').trim().toLowerCase();
      if (channel !== 'web') {
        return sendJson(res, 403, { error: 'Checkout Ronin permitido apenas no canal web (channel="web").' });
      }
      const itemId = String(b.itemId || b.packageId || '').trim();
      const item = RONIN_PRICE_MAP[itemId];
      if (!item) {
        return sendJson(res, 400, { error: 'Item inválido ou ausente em RONIN_PRICE_MAP_JSON.' });
      }
      const walletAddress = String(b.walletAddress || '').trim().toLowerCase();
      if (!isValidEvmAddress(walletAddress)) {
        return sendJson(res, 400, { error: 'Endereço de carteira inválido (esperado 0x + 40 caracteres hex).' });
      }
      const user = await store.getUser(authUser);
      if (!user) return sendJson(res, 404, { error: 'Conta não encontrada.' });

      const now = Date.now();
      const active = await store.findActiveRoninOrder({ username: authUser, walletAddress, packageId: itemId, now });
      if (active) {
        return sendJson(res, 200, {
          ok: true, reused: true, reference_id: active.referenceId, refId: active.referenceId,
          provider: 'ronin', channel: 'web', itemId, label: item.label, gold: item.gold, vip: !!item.vip,
          chainId: active.chainId || RONIN_CHAIN_ID, chainHex: RONIN_CHAIN_HEX,
          treasuryAddress: active.treasuryAddress || RONIN_TREASURY_ADDRESS, walletAddress,
          expectedWei: active.expectedWei || item.priceWei, txHash: active.txHash || '',
          confirmations: active.confirmations || 0, minConfirmations: RONIN_MIN_CONFIRMATIONS,
          expiresAt: active.expiresAt, status: active.status || 'PENDING', explorerTxBase: RONIN_EXPLORER_TX_BASE
        });
      }
      let createdBlock = null;
      try {
        const blockHex = await roninRpcCall('eth_blockNumber', []);
        const parsedBlock = parseWeiBigInt(blockHex);
        if (parsedBlock !== null && parsedBlock <= BigInt(Number.MAX_SAFE_INTEGER)) createdBlock = Number(parsedBlock);
      } catch (_) { /* fallback seguro: scanner usa janela curta desde latest */ }
      const refId = 'RON-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
      const expiresAt = Date.now() + RONIN_ORDER_TTL_MS;
      const ord = await store.createRoninOrder({
        refId, username: authUser, packageId: itemId, chainId: RONIN_CHAIN_ID,
        walletAddress, expectedWei: item.priceWei, expiresAt,
        treasuryAddress: RONIN_TREASURY_ADDRESS, createdBlock
      });

      return sendJson(res, 200, {
        ok: true, reference_id: ord.referenceId || refId, refId: ord.referenceId || refId,
        provider: 'ronin', channel: 'web', itemId, label: item.label, gold: item.gold, vip: !!item.vip,
        chainId: RONIN_CHAIN_ID, chainHex: RONIN_CHAIN_HEX,
        treasuryAddress: RONIN_TREASURY_ADDRESS, walletAddress, expectedWei: item.priceWei,
        minConfirmations: RONIN_MIN_CONFIRMATIONS, expiresAt: ord.expiresAt || expiresAt,
        status: ord.status || 'PENDING', explorerTxBase: RONIN_EXPLORER_TX_BASE
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/payments/ronin/verify') {
      if (!PAYMENTS_RONIN_ENABLED) {
        return sendJson(res, 503, { error: 'Pagamentos Ronin Saigon L2 estão desativados (PAYMENTS_RONIN_ENABLED != true).' });
      }
      if (!isRoninReady()) {
        return sendJson(res, 503, { error: 'Configuração Ronin incompleta no servidor.' });
      }
      const b = await readBody(req);
      const refId = String(b.refId || b.referenceId || b.reference_id || '').trim();
      const txHash = String(b.txHash || b.tx_hash || '').trim().toLowerCase();
      if (!refId) return sendJson(res, 400, { error: 'refId obrigatório.' });
      if (!isValidTxHash(txHash)) return sendJson(res, 400, { error: 'txHash inválido (esperado 0x + 64 caracteres hex).' });

      const ord = await store.getRoninOrder(refId);
      if (!ord || ord.username !== authUser || ord.provider !== 'ronin') {
        return sendJson(res, 404, { error: 'Pedido Ronin não encontrado.' });
      }

      const item = RONIN_PRICE_MAP[ord.packageId] || { label: ord.packageId, priceWei: ord.expectedWei, gold: 0, vip: false };
      const explorerUrl = RONIN_EXPLORER_TX_BASE + txHash;

      // Idempotência: se já pago, retorna sem creditar novamente
      if (String(ord.status || '').toUpperCase() === 'PAID') {
        const u = await store.getUser(authUser);
        return sendJson(res, 200, {
          ok: true,
          reference_id: ord.referenceId,
          refId: ord.referenceId,
          status: 'PAID',
          paid: true,
          confirming: false,
          alreadyPaid: true,
          txHash: ord.txHash || txHash,
          confirmations: ord.confirmations || RONIN_MIN_CONFIRMATIONS,
          minConfirmations: RONIN_MIN_CONFIRMATIONS,
          explorerUrl: RONIN_EXPLORER_TX_BASE + (ord.txHash || txHash),
          package: { itemId: ord.packageId, label: item.label, gold: item.gold, vip: !!item.vip },
          user: u ? publicProfile(u) : undefined
        });
      }

      // Expiração (apenas se ainda não houver tx submetida em confirmação)
      if (!ord.txHash && ord.expiresAt && Date.now() > Number(ord.expiresAt) + 60000) {
        await store.updateRoninOrder(refId, { status: 'EXPIRED' }).catch(() => {});
        return sendJson(res, 400, { error: 'Pedido expirado após a margem de 60 segundos. Crie um novo pedido antes de enviar a transação.', status: 'EXPIRED' });
      }

      // Impede reuso de txHash em outro pedido
      const reused = await store.findRoninOrderByTxHash(txHash);
      if (reused && reused.referenceId !== refId) {
        return sendJson(res, 409, { error: 'Esta transação (txHash) já está vinculada a outro pedido.' });
      }

      // Consulta on-chain via JSON-RPC nativo (sem chave privada)
      const check = await verifyRoninTxOnChain(txHash, ord);
      if (!check.ok) {
        return sendJson(res, check.httpStatus || 400, {
          ok: false,
          error: check.error,
          code: check.code,
          status: check.status || ord.status,
          confirmations: check.confirmations || 0,
          minConfirmations: RONIN_MIN_CONFIRMATIONS,
          explorerUrl
        });
      }

      if (check.confirming) {
        await store.updateRoninOrder(refId, {
          status: 'confirming',
          tx_hash: txHash,
          confirmations: check.confirmations
        });
        return sendJson(res, 200, {
          ok: true,
          reference_id: ord.referenceId,
          refId: ord.referenceId,
          status: 'confirming',
          paid: false,
          confirming: true,
          txHash,
          confirmations: check.confirmations,
          minConfirmations: RONIN_MIN_CONFIRMATIONS,
          explorerUrl,
          package: { itemId: ord.packageId, label: item.label, gold: item.gold, vip: !!item.vip }
        });
      }

      // Vincula txHash antes de concluir e evita duplo crédito via completeOrder (idempotente)
      await store.updateRoninOrder(refId, {
        tx_hash: txHash,
        confirmations: check.confirmations
      });
      const done = await store.completeOrder(refId, item.gold, !!item.vip);
      if (done.status !== 'ok' && done.status !== 'duplicate') {
        return sendJson(res, 409, { error: 'Não foi possível concluir o pedido: ' + done.status });
      }
      await store.updateRoninOrder(refId, {
        status: 'PAID',
        tx_hash: txHash,
        confirmations: check.confirmations,
        paid_at: Date.now()
      }).catch(() => {});

      const u = await store.getUser(authUser);
      return sendJson(res, 200, {
        ok: true,
        reference_id: ord.referenceId,
        refId: ord.referenceId,
        status: 'PAID',
        paid: true,
        confirming: false,
        alreadyPaid: done.status === 'duplicate',
        txHash,
        confirmations: check.confirmations,
        minConfirmations: RONIN_MIN_CONFIRMATIONS,
        explorerUrl,
        package: { itemId: ord.packageId, label: item.label, gold: item.gold, vip: !!item.vip },
        user: u ? publicProfile(u) : undefined
      });
    }

    const roninStatusMatch = req.method === 'GET' && url.pathname.match(/^\/api\/payments\/ronin\/status\/([^/]+)$/);
    if (roninStatusMatch) {
      let refId = '';
      try { refId = decodeURIComponent(roninStatusMatch[1]).trim(); } catch (_) {}
      if (!refId) return sendJson(res, 400, { error: 'Referência inválida.' });
      const ord = await store.getRoninOrder(refId);
      if (!ord || ord.username !== authUser || ord.provider !== 'ronin') {
        return sendJson(res, 404, { error: 'Pedido Ronin não encontrado.' });
      }
      const item = RONIN_PRICE_MAP[ord.packageId] || { label: ord.packageId, priceWei: ord.expectedWei, gold: 0, vip: false };
      let currentStatus = ord.status || 'PENDING';
      let currentConfs = Number(ord.confirmations || 0);
      let paid = String(currentStatus).toUpperCase() === 'PAID';

      let scanPending = false;
      let autoScan = null;
      if (!paid && ['PENDING', 'CONFIRMING'].includes(String(currentStatus).toUpperCase()) && String(ord.channel || '').toLowerCase() === 'web' && PAYMENTS_RONIN_ENABLED && isRoninReady()) {
        try {
          autoScan = await scanRoninOrderForPayment(ord);
          scanPending = !!autoScan.scanPending;
          if (autoScan.paid) {
            currentStatus = 'PAID'; paid = true;
            currentConfs = Number(autoScan.confirmations || RONIN_MIN_CONFIRMATIONS);
          } else if (autoScan.confirming) {
            currentStatus = 'CONFIRMING';
            currentConfs = Number(autoScan.confirmations || 0);
          } else if (autoScan.expired) currentStatus = 'EXPIRED';
        } catch (_) { /* status remains available despite public RPC errors */ }
      }
      // Existing hash-based confirmation fallback is preserved for orders with submitted txHash.
      if (!paid && ord.txHash && String(currentStatus).toUpperCase() === 'CONFIRMING' && PAYMENTS_RONIN_ENABLED && isRoninReady()) {
        try {
          const check = await verifyRoninTxOnChain(ord.txHash, ord);
          if (check.ok) {
            currentConfs = Number(check.confirmations || 0);
            if (!check.confirming) {
              const done = await store.completeOrder(refId, item.gold, !!item.vip);
              if (done.status === 'ok' || done.status === 'duplicate') {
                currentStatus = 'PAID'; paid = true;
                await store.updateRoninOrder(refId, { status: 'PAID', confirmations: currentConfs, paid_at: Date.now() }).catch(() => {});
              }
            } else await store.updateRoninOrder(refId, { confirmations: currentConfs }).catch(() => {});
          }
        } catch (_) {}
      }

      const out = {
        ok: true,
        reference_id: ord.referenceId,
        refId: ord.referenceId,
        provider: 'ronin',
        channel: ord.channel || 'web',
        chainId: ord.chainId || RONIN_CHAIN_ID,
        status: currentStatus,
        paid,
        confirming: !paid && String(currentStatus).toLowerCase() === 'confirming',
        txHash: (autoScan && autoScan.txHash) || ord.txHash || '',
        confirmations: currentConfs,
        minConfirmations: RONIN_MIN_CONFIRMATIONS,
        explorerUrl: ((autoScan && autoScan.txHash) || ord.txHash) ? (RONIN_EXPLORER_TX_BASE + ((autoScan && autoScan.txHash) || ord.txHash)) : '',
        expectedWei: ord.expectedWei || item.priceWei,
        treasuryAddress: ord.treasuryAddress || RONIN_TREASURY_ADDRESS,
        scanPending,
        autoScan: autoScan ? { scanned: !!autoScan.scanned, found: !!autoScan.found, cooldown: !!autoScan.cooldown, nextCheckAt: autoScan.nextCheckAt || null, lastScannedBlock: autoScan.lastScannedBlock || null, latestBlock: autoScan.latestBlock || null } : null,
        package: { itemId: ord.packageId, label: item.label, gold: item.gold, vip: !!item.vip }
      };
      if (paid) {
        const u = await store.getUser(authUser);
        if (u) out.user = publicProfile(u);
      }
      return sendJson(res, 200, out);
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant') {
      const user = await store.getUser(authUser);
      if (!user || !isAdminUser(user)) return sendJson(res, 403, { error: 'Apenas administradores.' });
      const b = await readBody(req);
      const targetName = String(b.target || authUser).trim().toLowerCase();
      const amount = Math.floor(Number(b.amount) || 0);
      if (!targetName || amount <= 0 || amount > 10000000) {
        return sendJson(res, 400, { error: 'Alvo ou quantidade inválida.' });
      }
      const resAdj = await store.adjustGold(targetName, amount, false, 0);
      if (resAdj.status !== 'ok') {
        return sendJson(res, 400, { error: 'Alvo ou quantidade inválida.' });
      }
      return sendJson(res, 200, { ok: true, user: publicProfile(resAdj.user) });
    }

    return sendJson(res, 404, { error: 'Rota não encontrada.' });
  } catch (err) {
    if (String(err && err.code || '').trim() === '23505' || /duplicate key value violates unique constraint.*tds_orders_tx_hash_unique_idx/i.test(String(err && err.message || ''))) {
      return sendJson(res, 409, { code: 'TX_HASH_ALREADY_USED', error: 'txHash já utilizado em outro pedido.' });
    }
    const status = (err && err.status >= 400 && err.status < 600) ? err.status : (err && err.dbError ? 503 : 400);
    return sendJson(res, status, { error: (err && err.message) || 'Erro interno.' });
  }
});

server.listen(PORT, () => {
  console.log('Trono de Sangue API v5 rodando na porta ' + PORT + ' (db: ' + (USE_SUPABASE ? 'supabase' : 'local-file') + ')');
});
