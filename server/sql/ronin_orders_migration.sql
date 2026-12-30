-- =============================================================================
-- Trono de Sangue — Migração aditiva para Checkout Ronin Saigon Testnet L2
-- Tabela alvo: public.tds_orders (preserva 100% dos pedidos PagBank existentes)
-- Rede: Ronin Saigon Testnet L2 (chain_id = 202601 / 0x31769, desde bloco 45.528.550)
-- =============================================================================

-- 1) Adiciona apenas colunas que ainda não existirem em public.tds_orders
ALTER TABLE IF EXISTS public.tds_orders
  ADD COLUMN IF NOT EXISTS provider       TEXT NOT NULL DEFAULT 'pagbank',
  ADD COLUMN IF NOT EXISTS channel        TEXT NOT NULL DEFAULT 'web',
  ADD COLUMN IF NOT EXISTS chain_id       INTEGER,
  ADD COLUMN IF NOT EXISTS wallet_address TEXT,
  ADD COLUMN IF NOT EXISTS expected_wei   TEXT,
  ADD COLUMN IF NOT EXISTS tx_hash        TEXT,
  ADD COLUMN IF NOT EXISTS confirmations  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expires_at     BIGINT,
  ADD COLUMN IF NOT EXISTS paid_at        BIGINT;

-- 2) Índices de integridade e consulta (idempotentes)
-- Impede reuso/replay do mesmo tx_hash (case-insensitive) em mais de um pedido Ronin
CREATE UNIQUE INDEX IF NOT EXISTS idx_tds_orders_tx_hash_unique
  ON public.tds_orders (LOWER(tx_hash))
  WHERE tx_hash IS NOT NULL AND tx_hash <> '';

CREATE INDEX IF NOT EXISTS idx_tds_orders_provider_status
  ON public.tds_orders (provider, status);

CREATE INDEX IF NOT EXISTS idx_tds_orders_username_provider
  ON public.tds_orders (username, provider);

-- 3) Consulta rápida de verificação (somente leitura)
-- SELECT column_name, data_type, is_nullable, column_default
-- FROM information_schema.columns
-- WHERE table_schema = 'public' AND table_name = 'tds_orders'
-- ORDER BY ordinal_position;
