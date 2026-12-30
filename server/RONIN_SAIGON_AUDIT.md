# Auditoria de Backend — Restauração de `server/server.js` e Ronin Saigon Testnet L2 (`chain_id=202601`)

## 1. Restauração realizada (PR #14)
- `git show --stat 83c3ba3 -- server/` confirmou que o PR #12 (`83c3ba3`) **apenas criou** `server/sql/world_map_schema.sql` (129 linhas), sem tocar em `server/server.js`.
- `server/server.js` foi restaurado integralmente a partir de `a678201` (3.039 linhas), preservando **PagBank, OAuth, Supabase e moderação**.
- Reaplicado de forma limpa (sem marcadores de diff) o patch de OAuth Capacitor de `c2f49cd` (`APP_OAUTH_SCHEME`, `isAllowedReturnUrl`, `targetOrigin` seguro e timeout de `250` ms).
- Workflow `.github/workflows/check-server.yml` valida `node --check server/server.js`, tamanho mínimo (>= 1.000 linhas) e ausência de marcadores `@@ -x,y +x,y @@`.

## 2. Rotas reais de `server/server.js` vs chamadas de `online-client.js`

| Método | Rota no `server/server.js` | Chamada em `online-client.js` |
|---|---|---|
| `GET` | `/` e `/health` | — (health check + flag `ronin`) |
| `GET` | `/api/ranking` | `apiFetch('/api/ranking')` |
| `GET` | `/api/chat` | `apiFetch('/api/chat')` |
| `POST` | `/api/chat` | `apiFetch('/api/chat', { method: 'POST' })` |
| `GET` | `/api/users/search` | `apiFetch('/api/users/search?q=...')` |
| `GET` | `/api/profile/:username` | `apiFetch('/api/profile/:username')` |
| `POST` | `/api/profile/update` | `apiFetch('/api/profile/update', { method: 'POST' })` |
| `GET` | `/api/auth/oauth/(google\|discord\|github)/start` | `startUrl` com `return_url` |
| `GET` | `/api/auth/oauth/(google\|discord\|github)/callback` | redirect OAuth |
| `POST` | `/api/auth/register` | `apiFetch('/api/auth/register', { method: 'POST' })` |
| `POST` | `/api/auth/login` | `apiFetch('/api/auth/login', { method: 'POST' })` |
| `GET` | `/api/state` | `apiFetch('/api/state')` |
| `POST` | `/api/army/train` | `apiFetch('/api/army/train', { method: 'POST' })` |
| `GET` | `/api/friends` | `apiFetch('/api/friends')` |
| `POST` | `/api/friends/request` | `apiFetch('/api/friends/request', { method: 'POST' })` |
| `POST` | `/api/friends/accept` | `apiFetch('/api/friends/accept', { method: 'POST' })` |
| `POST` | `/api/friends/remove` | `apiFetch('/api/friends/remove', { method: 'POST' })` |
| `GET` | `/api/dm/conversations` | `apiFetch('/api/dm/conversations')` |
| `GET`/`POST` | `/api/dm/:peer` | `apiFetch('/api/dm/:peer')` |
| `GET` | `/api/territories` | `apiFetch('/api/territories')` |
| `POST` | `/api/territories/attack` | `apiFetch('/api/territories/attack', { method: 'POST' })` |
| `POST` | `/api/territories/reinforce` | `apiFetch('/api/territories/reinforce', { method: 'POST' })` |
| `POST` | `/api/territories/collect` | `apiFetch('/api/territories/collect', { method: 'POST' })` |
| `GET` | `/api/castle/targets` | `apiFetch('/api/castle/targets')` |
| `GET` | `/api/castle/log` | — (exposta no servidor) |
| `POST` | `/api/castle/upgrade-wall` | `apiFetch('/api/castle/upgrade-wall', { method: 'POST' })` |
| `POST` | `/api/castle/shield` | `apiFetch('/api/castle/shield', { method: 'POST' })` |
| `POST` | `/api/castle/attack` | `apiFetch('/api/castle/attack', { method: 'POST' })` |
| `POST` | `/api/shop/buy` | — (exposta no servidor) |
| `POST` | `/api/payments/pagbank/create` | Legado (mantido intacto no backend) |
| `GET` | `/api/payments/pagbank/status/:refId` | Legado (mantido intacto no backend) |
| `POST` | `/api/payments/pagbank/webhook` e `/api/pb/:token` | Webhook PagBank |
| `POST` | `/api/payments/ronin/create` | `apiFetch('/api/payments/ronin/create', { method: 'POST' })` (web-only) |
| `POST` | `/api/payments/ronin/verify` | `apiFetch('/api/payments/ronin/verify', { method: 'POST' })` (web-only) |
| `GET` | `/api/payments/ronin/status/:refId` | `apiFetch('/api/payments/ronin/status/:refId')` (web-only) |
| `POST` | `/api/admin/grant` | `apiFetch('/api/admin/grant', { method: 'POST' })` |

## 3. Arquitetura Ronin Saigon Testnet L2 (`chain_id=202601` / `0x31769`)

A rede **Ronin Saigon Testnet L2** opera com `chain_id=202601` (`0x31769`) desde o bloco `45.528.550` (**não** usar o `chain_id` legado `2021`). Explorador oficial de transações:

`https://saigon-explorer.roninchain.com/tx/<hash>`

### Variáveis de ambiente (zero chave privada no backend)
- `PAYMENTS_RONIN_ENABLED` — flag liga/desliga (`'true'` para habilitar)
- `RONIN_RPC_URL` — endpoint JSON-RPC da Saigon Testnet L2
- `RONIN_CHAIN_ID` — padrão `202601` (`0x31769`)
- `RONIN_TREASURY_ADDRESS` — endereço `0x` + 40 hex recebedor dos pagamentos
- `RONIN_MIN_CONFIRMATIONS` — padrão `2`
- `RONIN_PRICE_MAP_JSON` — mapa JSON `itemId -> { label, priceWei, gold, vip? }` (preço em wei como string, validado com `BigInt`, sem ponto flutuante)

### Migração SQL em `tds_orders`
Arquivo idempotente: [`server/sql/ronin_orders_migration.sql`](sql/ronin_orders_migration.sql).

Colunas aditivas (compatíveis com pedidos PagBank existentes): `provider`, `channel`, `chain_id`, `wallet_address`, `expected_wei`, `tx_hash` (índice único case-insensitive quando não nulo), `confirmations`, `expires_at` e `paid_at`.

### Rotas web-only implementadas
1. `POST /api/payments/ronin/create`: exige autenticação, `PAYMENTS_RONIN_ENABLED === 'true'`, `channel === 'web'`, `itemId` válido em `RONIN_PRICE_MAP_JSON` e `walletAddress` no formato `0x` + 40 hex. Cria pedido `PENDING` com expiração em `tds_orders`.
2. `POST /api/payments/ronin/verify`: exige dono do `refId`, impede reuso de `txHash` e duplo crédito. Consulta via JSON-RPC nativo `eth_chainId` (`=== 202601`), `eth_getTransactionByHash`, `eth_getTransactionReceipt` e `eth_blockNumber`. Valida `status === '0x1'`, confirmações `>= RONIN_MIN_CONFIRMATIONS`, `tx.to === RONIN_TREASURY_ADDRESS`, `tx.from === order.wallet_address` e `BigInt(tx.value) >= BigInt(order.expected_wei)`. Retorna `confirming` enquanto faltar confirmação e só então marca como `PAID` e credita via `completeOrder`.
3. `GET /api/payments/ronin/status/:refId`: exige dono do pedido e retorna `status`, `paid`, `confirming`, `txHash`, `confirmations`, `minConfirmations`, `explorerUrl` e detalhes do pacote.

### Separação estrita de canal no frontend
- Na **Web** (navegador desktop/mobile), a aba **Loja** exibe o checkout Ronin Saigon L2 usando `window.ronin?.provider` (EIP-1193) ou envio manual com colagem de `txHash`.
- No **APK Android (Capacitor)** (`window.Capacitor?.isNativePlatform?.()` ou protocolo `capacitor:`), **nenhum** botão, modal de carteira, texto ou link de compra externa é renderizado (modo *consumption-only*).
