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

const PAGBANK_TOKEN = process.env.PAGBANK_TOKEN || '';
const PAGBANK_BASE_URL = (process.env.PAGBANK_BASE_URL || 'https://sandbox.api.pagseguro.com').replace(/\/$/, '');
const PAGBANK_WEBHOOK_SECRET = process.env.PAGBANK_WEBHOOK_SECRET || '';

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
  const b1 = Buffer.from(parts[1]);
  const b2 = Buffer.from(expected);
  if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) return null;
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

function sanitizeReturnUrl(rawUrl) {
  const fallback = (ALLOWED_ORIGINS[0] || 'https://carlossantana266-eng.github.io') + '/trono-de-sangue/';
  if (!rawUrl) return fallback;
  try {
    const parsed = new URL(String(rawUrl));
    if (isAllowedOrigin(parsed.origin)) {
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

function publicProfile(user) {
  const admin = isAdminUser(user);
  return {
    username: user.username,
    email: user.email || '',
    gold: user.gold,
    resources: user.resources,
    power: user.power,
    isAdmin: admin,
    vip: admin || !!user.vip,
    linkedProviders: user.oauth ? Object.keys(user.oauth) : []
  };
}

function makeUniqueUsername(db, rawBase, provider) {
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
  if (!db.users[base]) return base;

  for (let i = 2; i <= 999; i++) {
    const candidate = (base.slice(0, 26) + '_' + i).slice(0, 32);
    if (!db.users[candidate]) return candidate;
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
    try { return new URL(returnUrl).origin; } catch (_) { return '*'; }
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
    '    if (window.opener && !window.opener.closed) {',
    '      window.opener.postMessage(Object.assign({ type: "tds_oauth" }, data), targetOrigin);',
    '      setTimeout(function(){ window.close(); }, 250);',
    '      return;',
    '    }',
    '  } catch (e) {}',
    '  setTimeout(function(){ window.location.replace(fallbackUrl); }, 350);',
    '})();',
    '</script></body></html>'
  ].join('');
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
        oauth: {
          google: !!(OAUTH_PROVIDERS.google.clientId && OAUTH_PROVIDERS.google.clientSecret),
          discord: !!(OAUTH_PROVIDERS.discord.clientId && OAUTH_PROVIDERS.discord.clientSecret),
          github: !!(OAUTH_PROVIDERS.github.clientId && OAUTH_PROVIDERS.github.clientSecret)
        },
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

    // OAuth 2.0 Start: /api/auth/oauth/:provider/start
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

    // OAuth 2.0 Callback: /api/auth/oauth/:provider/callback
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
        const db = readDb();

        let user = null;
        let isNew = false;

        // 1. Se o jogador já estava logado e pediu para vincular a rede social
        if (stateData.lu && db.users[stateData.lu]) {
          user = db.users[stateData.lu];
          if (!user.oauth) user.oauth = {};
          user.oauth[providerKey] = profile.providerId;
          if (!user.email && profile.email) user.email = profile.email;
        }

        // 2. Procura conta já vinculada a este providerId
        if (!user) {
          user = Object.values(db.users).find(
            (u) => u && u.oauth && u.oauth[providerKey] === profile.providerId
          ) || null;
        }

        // 3. Procura conta existente com o mesmo e-mail verificado (ex.: admin @carlosp1985)
        if (!user && profile.email) {
          user = Object.values(db.users).find(
            (u) => u && u.email && u.email.toLowerCase() === profile.email
          ) || null;
          if (user) {
            if (!user.oauth) user.oauth = {};
            user.oauth[providerKey] = profile.providerId;
          }
        }

        // 4. Cria uma nova conta automaticamente
        if (!user) {
          const username = makeUniqueUsername(db, profile.displayName, providerKey);
          user = {
            username,
            email: profile.email || '',
            authProvider: providerKey,
            oauth: { [providerKey]: profile.providerId },
            gold: 500,
            resources: { food: 1000, wood: 1000, stone: 1000, iron: 1000 },
            power: 1000,
            vip: false,
            snapshot: {}
          };
          db.users[username] = user;
          isNew = true;
        }

        writeDb(db);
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
