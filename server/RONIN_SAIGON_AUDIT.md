# Auditoria de Backend — Restauração de `server/server.js` e Ronin Saigon Testnet (`chain_id=2021`)

## 1. Restauração realizada
- `git show --stat 83c3ba3 -- server/` confirmou que o PR #12 (`83c3ba3`) **apenas criou** `server/sql/world_map_schema.sql` (129 linhas), sem tocar em `server/server.js`.
- `server/server.js` foi restaurado integralmente a partir de `a678201` (3.039 linhas), preservando **PagBank, OAuth, Supabase e moderação**.
- Reaplicado de forma limpa (sem marcadores de diff) o patch de OAuth Capacitor de `c2f49cd` (total final: **3.066 linhas**):
  - `APP_OAUTH_SCHEME = 'br.com.tronodesangue.app:'`, `APP_OAUTH_HOST = 'oauth'`, `APP_OAUTH_PATH = '/callback'`
  - `isAllowedReturnUrl(parsed)` aceitando `http:`/`https:` permitidos em `ALLOWED_ORIGINS`, `capacitor://localhost` e `br.com.tronodesangue.app://oauth/callback`
  - `targetOrigin` seguro em `renderOAuthCallbackPage` (sem `'*'` nem `'null'`, com guard `if (targetOrigin && window.opener && !window.opener.closed)`)
  - timeout de fallback ajustado de `350` ms para `250` ms
- Adicionado workflow `.github/workflows/check-server.yml` validando `node --check server/server.js`, tamanho mínimo (>= 1.000 linhas) e ausência de marcadores `@@ -x,y +x,y @@`.

## 2. Rotas reais de `server/server.js` vs chamadas de `online-client.js`

| Método | Rota no `server/server.js` | Chamada em `online-client.js` |
|---|---|---|
| `GET` | `/` e `/health` | — (health check) |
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
| `POST` | `/api/payments/pagbank/create` | `apiFetch('/api/payments/pagbank/create', { method: 'POST' })` |
| `GET` | `/api/payments/pagbank/status/:refId` | `apiFetch('/api/payments/pagbank/status/:refId')` |
| `POST` | `/api/payments/pagbank/webhook` e `/api/pb/:token` | Webhook PagBank |
| `POST` | `/api/admin/grant` | `apiFetch('/api/admin/grant', { method: 'POST' })` |

## 3. O que falta para suportar Ronin Saigon Testnet (`chain_id=2021`)

Atualmente **não existe nenhuma rota ou código Ronin/Web3** em `server/server.js`, `online-client.js`, `loja-extra.js` ou `heroes-gacha.js`. A tabela `tds_orders` já é usada por `createOrder`, `setOrderStatus`, `getOrder` e `completeOrder` em `server/server.js` (linhas 1468–1540) com as colunas `reference_id`, `username`, `package_id`, `status` e `created_at`.

Para adicionar suporte à **Ronin Saigon Testnet (`chain_id=2021`)** usando apenas variáveis de ambiente e reaproveitando `tds_orders`:

1. **Variáveis de ambiente (nunca hardcoded):**
   - `RONIN_RPC_URL` (endpoint RPC da Saigon Testnet, `chain_id=2021`)
   - `RONIN_CHAIN_ID=2021`
   - `RONIN_TREASURY_ADDRESS` (endereço recebedor dos pagamentos)
   - `RONIN_MIN_CONFIRMATIONS` (ex.: `1` ou `3`)
   - `RONIN_PRICE_MAP_JSON` (mapa opcional de `package_id` -> valor esperado em wei/RON)
2. **Extensão aditiva em `tds_orders` (Supabase):**
   - Colunas opcionais para manter compatibilidade total com PagBank: `provider` (`'pagbank' | 'ronin'`), `chain_id` (`integer`), `tx_hash` (`text unique`), `wallet_address` (`text`), `amount_wei` (`text`), `paid_at` (`bigint`).
   - Constraint única em `tx_hash` (quando não nulo) para impedir replay/crédito duplicado.
3. **Novas rotas no backend (`server/server.js`):**
   - `POST /api/payments/ronin/create`: valida sessão e `package_id`, cria registro `PENDING` em `tds_orders` com `reference_id`, `amount_wei`, `chain_id: 2021` e `to: RONIN_TREASURY_ADDRESS`.
   - `POST /api/payments/ronin/verify`: recebe `{ referenceId, txHash }`, consulta `eth_chainId` (`=== 2021`), `eth_getTransactionReceipt` (`status === 0x1`), `eth_getTransactionByHash` (confirma `to === RONIN_TREASURY_ADDRESS` e `value >= amount_wei`), checa confirmações (`latestBlock - receiptBlock + 1 >= RONIN_MIN_CONFIRMATIONS`), vincula `tx_hash` de forma única e reutiliza `completeOrder(refId, goldAmount, grantVip)` para creditar de forma idempotente.
   - `GET /api/payments/ronin/status/:refId`: retorna o status (`PENDING` / `PAID`) lido de `tds_orders` (mesmo contrato de segurança do status PagBank).
4. **Integração no frontend (em PR futuro):**
   - Botão opcional de checkout Ronin Testnet no fluxo da loja chamando as 3 rotas acima e exibindo confirmação apenas quando `paid === true`.
