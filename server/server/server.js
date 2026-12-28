const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 10000;
const DB_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || 'https://carlossantana266-eng.github.io')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ADMIN_USERS = new Set(
  (process.env.ADMIN_USERS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

// Termos extras de moderação configuráveis via variável de ambiente no Render
const EXTRA_BLOCKLIST = (process.env.MODERATION_BLOCKLIST || '')
  .split(',')
  .map((s) => normalizeText(s))
  .filter(Boolean);

const BASE_BLOCKLIST = [
  'macaco', 'crioulo', 'nazista', 'estuprador', 'suicidio', 'se mata', 'favelado'
];

// PagBank (configure no Render apenas com suas credenciais reais)
const PAGBANK_TOKEN = process.env.PAGBANK_TOKEN || '';
const PAGBANK_BASE_URL = (process.env.PAGBANK_BASE_URL || 'https://sandbox.api.pagseguro.com').replace(/\/$/, '');
const PAGBANK_WEBHOOK_SECRET = process.env.PAGBANK_WEBHOOK_SECRET || '';

const CATALOG_GOLD = {
  pack_farm: { price: 250, res: 3000 },
  pack_war: { price: 600, res: 8000 },
  pack_imperial: { price: 2500, res: 25000 },
  pack_mega: { price: 6000, res: 70000 }
};

// Pacotes Pix/BRL (valores em centavos validados só no servidor)
const CATALOG_BRL = {
  brl_1000: { label: '1.000 Ouro Real', amountCents: 490, gold: 1000 },
  brl_5000: { label: '5.000 Ouro Real', amountCents: 1990, gold: 5000 },
  brl_15000: { label: '15.000 Ouro Real + VIP', amountCents: 4990, gold: 15000, vip: true }
};

const chatRate = new Map();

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

function ensureDb() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ users: {}, chat: [], orders: {}, processedOrders: [] }, null, 2));
  }
}

function readDb() {
  ensureDb();
  try {
    const d = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!d.users) d.users = {};
    if (!Array.isArray(d.chat)) d.chat = [];
    if (!d.orders) d.orders = {};
    if (!Array.isArray(d.processedOrders)) d.processedOrders = [];
    return d;
  } catch (_) {
    return { users: {}, chat: [], orders: {}, processedOrders: [] };
  }
}

function writeDb(db) {
  ensureDb();
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function hashPassword(pw, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pw), s, 64).toString('hex');
  return { salt: s, hash: h };
}

function verifyPassword(pw, salt, storedHex) {
  const derived = crypto.scryptSync(String(pw), salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + 7 * 86400000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const tok = authHeader.slice(7).trim();
  const parts = tok.split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(parts[0]).digest('base64url');
  const b1 = Buffer.from(parts[1]);
  const b2 = Buffer.from(expected);
  if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!data.u || Date.now() > data.exp) return null;
    return data.u;
  } catch (_) { return null; }
}

function isAdminUser(user) {
  return ADMIN_USERS.has(String(user.username || '').toLowerCase()) ||
         (user.email && ADMIN_USERS.has(String(user.email).toLowerCase()));
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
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

function publicProfile(user) {
  const admin = isAdminUser(user);
  return {
    username: user.username,
    gold: user.gold,
    resources: user.resources,
    power: user.power,
    isAdmin: admin,
    vip: admin || !!user.vip
  };
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://localhost');

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'trono-de-sangue',
        pagbankReady: !!PAGBANK_TOKEN,
        time: new Date().toISOString()
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/ranking') {
      const db = readDb();
      const top = Object.values(db.users)
        .map((u) => ({ username: u.username, power: u.power || 0, gold: u.gold || 0 }))
        .sort((a, b) => b.power - a.power || b.gold - a.gold)
        .slice(0, 20);
      return sendJson(res, 200, { ranking: top });
    }

    if (req.method === 'GET' && url.pathname === '/api/chat') {
      const db = readDb();
      return sendJson(res, 200, { messages: db.chat.slice(-40) });
    }

    // Webhook PagBank (exige segredo configurado e aplica idempotência)
    if (req.method === 'POST' && url.pathname === '/api/payments/pagbank/webhook') {
      if (!PAGBANK_WEBHOOK_SECRET) {
        return sendJson(res, 503, { error: 'PAGBANK_WEBHOOK_SECRET não configurado.' });
      }
      const headerTok = String(req.headers['x-webhook-token'] || '');
      if (headerTok !== PAGBANK_WEBHOOK_SECRET) {
        return sendJson(res, 401, { error: 'Webhook não autorizado.' });
      }
      const b = await readBody(req);
      const refId = String(b.reference_id || '').trim();
      const paid = Array.isArray(b.charges) && b.charges.some((c) => c && c.status === 'PAID');
      if (!refId || !paid) return sendJson(res, 200, { ok: true, ignored: true });

      const db = readDb();
      if (db.processedOrders.includes(refId)) return sendJson(res, 200, { ok: true, duplicate: true });
      const ord = db.orders[refId];
      if (!ord || !db.users[ord.username]) return sendJson(res, 404, { error: 'Pedido não encontrado.' });

      const pkg = CATALOG_BRL[ord.packageId];
      if (pkg) {
        db.users[ord.username].gold += pkg.gold;
        if (pkg.vip) db.users[ord.username].vip = true;
      }
      ord.status = 'PAID';
      db.processedOrders.push(refId);
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const b = await readBody(req);
      const username = String(b.username || '').trim().toLowerCase();
      const email = String(b.email || '').trim().toLowerCase();
      const password = String(b.password || '');
      if (!/^[a-z0-9_@.-]{3,32}$/.test(username) || password.length < 6) {
        return sendJson(res, 400, { error: 'Usuário inválido ou senha menor que 6 caracteres.' });
      }
      const db = readDb();
      if (db.users[username]) return sendJson(res, 409, { error: 'Usuário já existe.' });
      const { salt, hash } = hashPassword(password);
      db.users[username] = {
        username, email, salt, passwordHash: hash,
        gold: 500,
        resources: { food: 1000, wood: 1000, stone: 1000, iron: 1000 },
        power: 1000, vip: false, snapshot: {}
      };
      writeDb(db);
      return sendJson(res, 201, { token: signToken(username), user: publicProfile(db.users[username]) });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const b = await readBody(req);
      const username = String(b.username || '').trim().toLowerCase();
      const password = String(b.password || '');
      const db = readDb();
      const user = db.users[username];
      if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Usuário ou senha inválidos.' });
      }
      return sendJson(res, 200, { token: signToken(username), user: publicProfile(user) });
    }

    const authUser = verifyToken(req.headers.authorization);
    if (!authUser) return sendJson(res, 401, { error: 'Autenticação necessária.' });

    if (req.method === 'GET' && url.pathname === '/api/state') {
      const db = readDb();
      const user = db.users[authUser];
      if (!user) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      return sendJson(res, 200, { user: publicProfile(user), snapshot: user.snapshot || {}, catalogBrl: CATALOG_BRL });
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const lastAt = chatRate.get(authUser) || 0;
      if (Date.now() - lastAt < 2500) return sendJson(res, 429, { error: 'Aguarde 2,5s entre mensagens.' });
      const b = await readBody(req);
      const text = String(b.text || '').trim().slice(0, 180);
      if (!text) return sendJson(res, 400, { error: 'Mensagem vazia.' });
      if (isModeratedMessage(text)) {
        return sendJson(res, 400, { error: 'Mensagem bloqueada pela moderação automática.' });
      }
      chatRate.set(authUser, Date.now());
      const db = readDb();
      const u = db.users[authUser];
      db.chat.push({
        user: authUser,
        vip: !!(u && (isAdminUser(u) || u.vip)),
        text,
        at: Date.now()
      });
      if (db.chat.length > 80) db.chat = db.chat.slice(-80);
      writeDb(db);
      return sendJson(res, 201, { ok: true, messages: db.chat.slice(-40) });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/buy') {
      const b = await readBody(req);
      const item = CATALOG_GOLD[b.itemId];
      if (!item) return sendJson(res, 400, { error: 'Item inválido.' });
      const db = readDb();
      const user = db.users[authUser];
      if (!user) return sendJson(res, 404, { error: 'Conta não encontrada.' });
      if (user.gold < item.price) return sendJson(res, 400, { error: 'Ouro insuficiente.' });
      user.gold -= item.price;
      ['food', 'wood', 'stone', 'iron'].forEach((k) => { user.resources[k] = (user.resources[k] || 0) + item.res; });
      writeDb(db);
      return sendJson(res, 200, { ok: true, user: publicProfile(user) });
    }

    if (req.method === 'POST' && url.pathname === '/api/payments/pagbank/create') {
      if (!PAGBANK_TOKEN) {
        return sendJson(res, 503, { error: 'Checkout PagBank ainda não configurado (defina PAGBANK_TOKEN no Render).' });
      }
      const b = await readBody(req);
      const pkg = CATALOG_BRL[b.packageId];
      if (!pkg) return sendJson(res, 400, { error: 'Pacote inválido.' });
      const refId = 'TS-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
      const db = readDb();
      db.orders[refId] = { username: authUser, packageId: b.packageId, status: 'PENDING', createdAt: Date.now() };
      writeDb(db);

      // Modelo PagBank API v4 (QR Code Pix) — confira payload/URL atual na doc oficial PagBank ao ir para produção
      const payload = {
        reference_id: refId,
        customer: {
          name: String(b.customerName || authUser).slice(0, 60),
          email: String(b.customerEmail || (db.users[authUser] && db.users[authUser].email) || '').trim(),
          tax_id: String(b.taxId || '').replace(/\D/g, '')
        },
        items: [{ reference_id: b.packageId, name: pkg.label, quantity: 1, unit_amount: pkg.amountCents }],
        qr_codes: [{ amount: { value: pkg.amountCents } }]
      };
      if (!payload.customer.email || payload.customer.tax_id.length !== 11) {
        return sendJson(res, 400, { error: 'Informe e-mail válido e CPF (11 dígitos) para gerar Pix.' });
      }

      const resp = await fetch(PAGBANK_BASE_URL + '/orders', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + PAGBANK_TOKEN,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (!resp.ok) return sendJson(res, 502, { error: 'Falha PagBank', detail: data });
      return sendJson(res, 200, { reference_id: refId, order: data });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant') {
      const db = readDb();
      const user = db.users[authUser];
      if (!user || !isAdminUser(user)) return sendJson(res, 403, { error: 'Apenas administradores.' });
      const b = await readBody(req);
      const targetName = String(b.target || authUser).trim().toLowerCase();
      const target = db.users[targetName];
      const amount = Math.floor(Number(b.amount) || 0);
      if (!target || amount <= 0 || amount > 10000000) {
        return sendJson(res, 400, { error: 'Alvo ou quantidade inválida.' });
      }
      target.gold += amount;
      writeDb(db);
      return sendJson(res, 200, { ok: true, user: publicProfile(target) });
    }

    return sendJson(res, 404, { error: 'Rota não encontrada.' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Erro interno.' });
  }
});

server.listen(PORT, () => {
  console.log('Trono de Sangue API v2 rodando na porta ' + PORT);
});
