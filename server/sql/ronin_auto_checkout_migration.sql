-- Trono de Sangue: additive, idempotent Ronin Saigon auto-checkout security.
-- Requires the existing public.tds_orders table and service-role backend access.

UPDATE public.tds_orders SET tx_hash = NULL WHERE tx_hash IS NOT NULL AND pg_catalog.btrim(tx_hash) = '';

ALTER TABLE public.tds_orders
  ADD COLUMN IF NOT EXISTS treasury_address text,
  ADD COLUMN IF NOT EXISTS created_block bigint,
  ADD COLUMN IF NOT EXISTS last_scanned_block bigint;

CREATE UNIQUE INDEX IF NOT EXISTS tds_orders_tx_hash_unique_idx
  ON public.tds_orders (lower(tx_hash))
  WHERE tx_hash IS NOT NULL;

-- Serialize creation per user/wallet/package, and reuse a still-active web Ronin order.
-- The backend calls this RPC with the service-role key; no end-user EXECUTE grant is added.
CREATE OR REPLACE FUNCTION public.tds_create_ronin_order(
  p_reference_id text,
  p_username text,
  p_package_id text,
  p_chain_id integer,
  p_wallet_address text,
  p_expected_wei text,
  p_expires_at bigint,
  p_created_at bigint,
  p_treasury_address text,
  p_created_block bigint
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing public.tds_orders;
  v_inserted public.tds_orders;
  v_lock_key bigint;
BEGIN
  v_lock_key := pg_catalog.hashtextextended(
    pg_catalog.lower(p_username) || '|' || pg_catalog.lower(p_wallet_address) || '|' || p_package_id,
    0
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(v_lock_key);

  SELECT * INTO v_existing
  FROM public.tds_orders
  WHERE provider = 'ronin'
    AND channel = 'web'
    AND pg_catalog.upper(status) IN ('PENDING', 'CONFIRMING')
    AND expires_at >= p_created_at
    AND pg_catalog.lower(username) = pg_catalog.lower(p_username)
    AND pg_catalog.lower(wallet_address) = pg_catalog.lower(p_wallet_address)
    AND package_id = p_package_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    RETURN pg_catalog.to_jsonb(v_existing) || pg_catalog.jsonb_build_object('reused', true);
  END IF;

  INSERT INTO public.tds_orders (
    reference_id, username, package_id, status, provider, channel, chain_id,
    wallet_address, expected_wei, tx_hash, confirmations, expires_at, created_at,
    treasury_address, created_block, last_scanned_block
  ) VALUES (
    p_reference_id, p_username, p_package_id, 'PENDING', 'ronin', 'web', p_chain_id,
    pg_catalog.lower(p_wallet_address), p_expected_wei, NULL, 0, p_expires_at, p_created_at,
    pg_catalog.lower(p_treasury_address), p_created_block, NULL
  )
  RETURNING * INTO v_inserted;

  RETURN pg_catalog.to_jsonb(v_inserted) || pg_catalog.jsonb_build_object('reused', false);
END;
$$;

REVOKE ALL ON FUNCTION public.tds_create_ronin_order(text,text,text,integer,text,text,bigint,bigint,text,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tds_create_ronin_order(text,text,text,integer,text,text,bigint,bigint,text,bigint) TO service_role;
