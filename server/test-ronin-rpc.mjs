import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.join(__dirname, 'server.js');
const DB_BACKUP_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DB_BACKUP_DIR, 'db.json');
const ONLINE_CLIENT_PATH = path.join(__dirname, '..', 'online-client.js');

const TREASURY = '0x1111111111111111111111111111111111111111';
const BUYER = '0x2222222222222222222222222222222222222222';
const OTHER = '0x3333333333333333333333333333333333333333';
const PRICE_WEI = '100000000000000000'; // 0.1 RON

const TX_VALID = '0x' + 'aa'.repeat(32);
const TX_LOW_VALUE = '0x' + 'bb'.repeat(32);
const TX_WRONG_TO = '0x' + 'cc'.repeat(32);
const TX_CONFIRMING = '0x' + 'dd'.repeat(32);
const TX_WRONG_FROM = '0x' + 'ff'.repeat(32);
const TX_REVERTED = '0x' + '99'.repeat(32);
const TX_PRECREATED = '0x' + '88'.repeat(32);
const TX_AUTO = '0x' + 'ee'.repeat(32);
const TX_CONCURRENT = '0x' + '77'.repeat(32);

let mockChainHex = '0x31769'; // 202601 (Saigon L2)
let mockLatestBlockHex = '0x2b6b000'; // ~45,527,040+
let mockBlockTimestampSeconds = Math.floor(Date.now() / 1000);

const mockTxs = {
  [TX_VALID]: { from: BUYER, to: TREASURY, value: '0x16345785d8a0000' }, // 0.1 RON
  [TX_LOW_VALUE]: { from: BUYER, to: TREASURY, value: '0x16345785d89ffff' }, // 1 wei short!
  [TX_WRONG_TO]: { from: BUYER, to: OTHER, value: '0x16345785d8a0000' },
  [TX_CONFIRMING]: { from: BUYER, to: TREASURY, value: '0x16345785d8a0000' },
  [TX_WRONG_FROM]: { from: OTHER, to: TREASURY, value: '0x16345785d8a0000' },
  [TX_REVERTED]: { from: BUYER, to: TREASURY, value: '0x16345785d8a0000' },
  [TX_PRECREATED]: { from: OTHER, to: TREASURY, value: '0x16345785d8a0000' },
  [TX_AUTO]: { from: BUYER, to: TREASURY, value: '0x16345785d8a0000' },
  [TX_CONCURRENT]: { from: BUYER, to: TREASURY, value: '0x16345785d8a0000' }
};

const mockReceipts = {
  [TX_VALID]: { status: '0x1', blockNumber: '0x2b6affe' },      // 3 confs when latest = ...b000
  [TX_LOW_VALUE]: { status: '0x1', blockNumber: '0x2b6affe' },
  [TX_WRONG_TO]: { status: '0x1', blockNumber: '0x2b6affe' },
  [TX_CONFIRMING]: { status: '0x1', blockNumber: '0x2b6b000' },
  [TX_WRONG_FROM]: { status: '0x1', blockNumber: '0x2b6affe' },
  [TX_REVERTED]: { status: '0x0', blockNumber: '0x2b6affe' },
  [TX_PRECREATED]: { status: '0x1', blockNumber: '0x2b6affe' },
  [TX_AUTO]: { status: '0x1', blockNumber: '0x2b6affe' },
  [TX_CONCURRENT]: { status: '0x1', blockNumber: '0x2b6affe' }
};

function startMockRpc() {
  return new Promise((resolve) => {
    const rpc = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const msg = JSON.parse(body || '{}');
        let result = null;
        if (msg.method === 'eth_chainId') result = mockChainHex;
        else if (msg.method === 'eth_blockNumber') result = mockLatestBlockHex;
        else if (msg.method === 'eth_getTransactionByHash') result = mockTxs[String(msg.params?.[0] || '').toLowerCase()] || null;
        else if (msg.method === 'eth_getTransactionReceipt') result = mockReceipts[String(msg.params?.[0] || '').toLowerCase()] || null;
        else if (msg.method === 'eth_getBlockByNumber') result = { timestamp: '0x' + mockBlockTimestampSeconds.toString(16), transactions: msg.params?.[1] === true ? [mockTxs[TX_AUTO] && Object.assign({ hash: TX_AUTO }, mockTxs[TX_AUTO])] : [] };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }));
      });
    });
    rpc.listen(0, '127.0.0.1', () => resolve({ rpc, url: `http://127.0.0.1:${rpc.address().port}` }));
  });
}

async function waitForHealth(baseUrl) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${baseUrl}/health`);
      if (r.ok) return await r.json();
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not start in time');
}

async function api(baseUrl, method, p, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(`${baseUrl}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  return { status: resp.status, data: await resp.json() };
}

async function main() {
  const onlineClient = fs.readFileSync(ONLINE_CLIENT_PATH, 'utf8');
  const roninMountGuard = onlineClient.split('function ensureRoninShopMount() {')[1]?.split('function setRoninNotice')[0] || '';
  assert.match(roninMountGuard, /if \(isNativeApp\(\)\)/, 'Ronin shop mount must retain native consumption-only guard');
  assert.match(roninMountGuard, /nunca renderiza botão, carteira, texto ou link de compra externa/i);
  console.log('PASS: APK Ronin checkout remains strictly web-only');

  const hadDb = fs.existsSync(DB_FILE);
  const prevDb = hadDb ? fs.readFileSync(DB_FILE) : null;
  if (hadDb) fs.rmSync(DB_FILE);

  const { rpc, url: rpcUrl } = await startMockRpc();
  const port = 18080 + Math.floor(Math.random() * 900);
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(port),
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      PAYMENTS_RONIN_ENABLED: 'true',
      RONIN_RPC_URL: rpcUrl,
      RONIN_CHAIN_ID: '202601',
      RONIN_TREASURY_ADDRESS: TREASURY,
      RONIN_MIN_CONFIRMATIONS: '2',
      RONIN_PRICE_MAP_JSON: JSON.stringify({
        ron_1000: { label: '1.000 Ouro Real (Saigon)', priceWei: PRICE_WEI, gold: 1000, vip: false }
      })
    },
    stdio: 'pipe'
  });

  try {
    const health = await waitForHealth(baseUrl);
    assert.equal(health.ronin.ready, true, 'Ronin should be ready');
    assert.equal(health.ronin.chainId, 202601);
    assert.equal(health.ronin.chainHex, '0x31769');
    console.log('PASS: /health exposes Ronin Saigon L2 (202601 / 0x31769)');

    // Register test user
    const reg = await api(baseUrl, 'POST', '/api/auth/register', null, {
      username: 'ronintester',
      password: 'Password123!'
    });
    assert.equal(reg.status, 201);
    const token = reg.data.token;
    const startGold = reg.data.user.gold;

    // 1) Reject non-web channel
    const badCh = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'android'
    });
    assert.equal(badCh.status, 403);
    console.log('PASS: channel=android rejected (403)');

    // Create Order 1
    const o1 = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'web'
    });
    assert.equal(o1.status, 200);
    const ref1 = o1.data.refId;

    // 2) Wrong chain_id (legacy 2021 = 0x7e5) rejected
    mockChainHex = '0x7e5';
    const wrongChain = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_VALID
    });
    assert.equal(wrongChain.status, 400);
    assert.equal(wrongChain.data.code, 'WRONG_CHAIN_ID');
    console.log('PASS: legacy chain_id=2021 rejected (WRONG_CHAIN_ID)');

    // Switch back to Saigon L2 (202601 = 0x31769)
    mockChainHex = '0x31769';

    // 3) Lower wei rejected (1 wei short)
    const lowWei = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_LOW_VALUE
    });
    assert.equal(lowWei.status, 400);
    assert.equal(lowWei.data.code, 'UNDERPAID');
    console.log('PASS: value 1 wei below expected rejected (UNDERPAID)');

    // 4) Wrong recipient rejected
    const wrongTo = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_WRONG_TO
    });
    assert.equal(wrongTo.status, 400);
    assert.equal(wrongTo.data.code, 'WRONG_RECIPIENT');
    console.log('PASS: wrong recipient rejected (WRONG_RECIPIENT)');

    // Sender mismatch and reverted receipt are rejected on the server.
    const wrongFrom = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, { refId: ref1, txHash: TX_WRONG_FROM });
    assert.equal(wrongFrom.status, 400);
    assert.equal(wrongFrom.data.code, 'WRONG_SENDER');
    console.log('PASS: wrong sender rejected (WRONG_SENDER)');

    const reverted = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, { refId: ref1, txHash: TX_REVERTED });
    assert.equal(reverted.status, 400);
    assert.equal(reverted.data.code, 'TX_REVERTED');
    console.log('PASS: receipt status != 1 rejected (TX_REVERTED)');

    // 5) Insufficient confirmations -> 'confirming'
    const conf = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_CONFIRMING
    });
    assert.equal(conf.status, 200);
    assert.equal(conf.data.status, 'confirming');
    assert.equal(conf.data.paid, false);
    assert.equal(conf.data.confirmations, 1);
    console.log('PASS: insufficient confirmations returns confirming (1/2)');

    // Repeated create with same username/wallet/package reuses the active confirming order.
    const confirmingReuse = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'web'
    });
    assert.equal(confirmingReuse.status, 200);
    assert.equal(confirmingReuse.data.refId, ref1);
    assert.equal(confirmingReuse.data.reused, true);
    console.log('PASS: active confirming order is reused instead of creating a duplicate');

    // 6) Valid payment -> PAID and credited ONCE (idempotent)
    const paid1 = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_VALID
    });
    assert.equal(paid1.status, 200);
    assert.equal(paid1.data.paid, true);
    assert.equal(paid1.data.status, 'PAID');
    assert.equal(paid1.data.user.gold, startGold + 1000);
    assert.equal(paid1.data.explorerUrl, `https://saigon-explorer.roninchain.com/tx/${TX_VALID}`);

    const paid2 = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: ref1, txHash: TX_VALID
    });
    assert.equal(paid2.status, 200);
    assert.equal(paid2.data.alreadyPaid, true);
    assert.equal(paid2.data.user.gold, startGold + 1000);
    console.log('PASS: valid payment credited exactly once (idempotent)');

    // 7) Reuse of txHash on Order 2 rejected (409)
    const o2 = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'web'
    });
    assert.equal(o2.status, 200);
    const reuse = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: o2.data.refId, txHash: TX_VALID
    });
    assert.equal(reuse.status, 409);
    console.log('PASS: txHash reuse rejected (409)');

    // Automatic detection: transfer is in the block scan and credits without manual txHash.
    mockBlockTimestampSeconds = Math.floor(Date.now() / 1000);
    const autoOrder = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'web'
    });
    assert.equal(autoOrder.status, 200);
    const goldBeforeAuto = (await api(baseUrl, 'GET', '/api/state', token)).data.user?.gold ?? paid2.data.user.gold;
    const simultaneous = await Promise.all([
      api(baseUrl, 'GET', '/api/payments/ronin/status/' + encodeURIComponent(autoOrder.data.refId), token),
      api(baseUrl, 'GET', '/api/payments/ronin/status/' + encodeURIComponent(autoOrder.data.refId), token)
    ]);
    assert.ok(simultaneous.every(x => x.status === 200), 'parallel automatic checks return HTTP 200');
    const autoFinal = await api(baseUrl, 'GET', '/api/payments/ronin/status/' + encodeURIComponent(autoOrder.data.refId), token);
    assert.equal(autoFinal.status, 200);
    assert.equal(autoFinal.data.paid, true, 'auto status response: ' + JSON.stringify(autoFinal.data) + '; concurrent responses: ' + JSON.stringify(simultaneous.map(x => x.data)));
    assert.equal(autoFinal.data.txHash, TX_AUTO);
    assert.equal(autoFinal.data.user.gold, goldBeforeAuto + 1000);
    console.log('PASS: auto-detected transfer credits once under simultaneous status checks');

    // Two concurrent manual verification requests for the same order/hash must credit once.
    const concurrentOrder = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: BUYER, channel: 'web'
    });
    assert.equal(concurrentOrder.status, 200);
    const goldBeforeConcurrent = (await api(baseUrl, 'GET', '/api/state', token)).data.user.gold;
    const concurrentChecks = await Promise.all([
      api(baseUrl, 'POST', '/api/payments/ronin/verify', token, { refId: concurrentOrder.data.refId, txHash: TX_CONCURRENT }),
      api(baseUrl, 'POST', '/api/payments/ronin/verify', token, { refId: concurrentOrder.data.refId, txHash: TX_CONCURRENT })
    ]);
    assert.ok(concurrentChecks.every(x => x.status === 200 && x.data.paid === true), 'parallel verification should be successful and idempotent');
    const afterConcurrent = (await api(baseUrl, 'GET', '/api/state', token)).data.user.gold;
    assert.equal(afterConcurrent, goldBeforeConcurrent + 1000);
    console.log('PASS: concurrent txHash verifications credit gold exactly once');

    // A transfer mined more than 30 seconds before order creation is rejected.
    const oldBlockTime = mockBlockTimestampSeconds;
    mockBlockTimestampSeconds = Math.floor((Date.now() - 60000) / 1000);
    const earlyOrder = await api(baseUrl, 'POST', '/api/payments/ronin/create', token, {
      itemId: 'ron_1000', walletAddress: OTHER, channel: 'web'
    });
    assert.equal(earlyOrder.status, 200);
    const precreated = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: earlyOrder.data.refId, txHash: TX_PRECREATED
    });
    assert.equal(precreated.status, 400);
    assert.equal(precreated.data.code, 'TX_OUTSIDE_ORDER_WINDOW');
    mockBlockTimestampSeconds = oldBlockTime;
    console.log('PASS: transaction mined before created_at - 30s rejected');

    // Case-insensitive hash replay guard.
    const upperReuse = await api(baseUrl, 'POST', '/api/payments/ronin/verify', token, {
      refId: earlyOrder.data.refId, txHash: TX_VALID.toUpperCase()
    });
    assert.equal(upperReuse.status, 409);
    console.log('PASS: txHash replay rejected case-insensitively (409)');

    // Status endpoint check
    const st = await api(baseUrl, 'GET', `/api/payments/ronin/status/${ref1}`, token);
    assert.equal(st.status, 200);
    assert.equal(st.data.paid, true);
    assert.equal(st.data.explorerUrl, `https://saigon-explorer.roninchain.com/tx/${TX_VALID}`);
    console.log('PASS: GET /api/payments/ronin/status/:refId verified');

    console.log('ALL_RONIN_RPC_TESTS_PASSED');
  } finally {
    child.kill('SIGTERM');
    rpc.close();
    if (hadDb && prevDb) {
      fs.mkdirSync(DB_BACKUP_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, prevDb);
    } else if (fs.existsSync(DB_FILE)) {
      fs.rmSync(DB_FILE);
    }
  }
}

main().catch((err) => {
  console.error('TEST_FAILED:', err);
  process.exit(1);
});
