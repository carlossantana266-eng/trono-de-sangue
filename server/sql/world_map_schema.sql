-- Trono de Sangue — Esquema de Referência do Mapa Mundial Contínuo 100x100
-- Arquivo de documentação/migração para futura sincronização multiplayer no Supabase/PostgreSQL.
-- NÃO altera nem executa código em server/server.js neste PR.

-- 1) Castelos dos jogadores e NPCs na grade (0..99, 0..99)
CREATE TABLE IF NOT EXISTS public.world_castles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL UNIQUE,
  player_name text NOT NULL,
  alliance_tag text NOT NULL DEFAULT '',
  avatar_type text NOT NULL DEFAULT 'hero',
  hero_id text NOT NULL DEFAULT 'alaric',
  avatar_url text DEFAULT '',
  fortress_lv integer NOT NULL DEFAULT 1 CHECK (fortress_lv >= 1),
  power bigint NOT NULL DEFAULT 1200 CHECK (power >= 0),
  x integer NOT NULL CHECK (x >= 0 AND x <= 99),
  y integer NOT NULL CHECK (y >= 0 AND y <= 99),
  shield_until timestamptz,
  relocated_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT world_castles_unique_coord UNIQUE (x, y)
);

CREATE INDEX IF NOT EXISTS idx_world_castles_xy
  ON public.world_castles (x, y);

-- Garante distância mínima entre castelos (ex.: distância Euclidiana >= 3 células)
CREATE OR REPLACE FUNCTION public.enforce_world_castle_spacing()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.world_castles c
    WHERE c.player_id <> NEW.player_id
      AND ((c.x - NEW.x) * (c.x - NEW.x) + (c.y - NEW.y) * (c.y - NEW.y)) < 9
  ) THEN
    RAISE EXCEPTION 'Coordenada (%, %) muito próxima de outro castelo (distância mínima: 3 células).', NEW.x, NEW.y;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_world_castles_spacing ON public.world_castles;
CREATE TRIGGER trg_world_castles_spacing
BEFORE INSERT OR UPDATE OF x, y ON public.world_castles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_world_castle_spacing();

-- 2) Spawns de recursos, monstros, feras, saqueadores e chefes por célula e bioma
CREATE TABLE IF NOT EXISTS public.world_spawns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spawn_key text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('resource', 'beast', 'raider', 'boss', 'caravan')),
  creature_id text NOT NULL,
  biome text NOT NULL CHECK (biome IN ('plains', 'forest', 'desert', 'swamp', 'mountain')),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  hp integer NOT NULL DEFAULT 100 CHECK (hp >= 0),
  max_hp integer NOT NULL DEFAULT 100 CHECK (max_hp >= 1),
  rich_vein boolean NOT NULL DEFAULT false,
  x integer NOT NULL CHECK (x >= 0 AND x <= 99),
  y integer NOT NULL CHECK (y >= 0 AND y <= 99),
  respawn_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_world_spawns_xy
  ON public.world_spawns (x, y);

-- 3) Marchas ativas visíveis por viewport (viewport culling no backend)
CREATE TABLE IF NOT EXISTS public.world_marches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL,
  player_name text NOT NULL,
  alliance_tag text NOT NULL DEFAULT '',
  target_type text NOT NULL,
  target_id text NOT NULL,
  from_x integer NOT NULL CHECK (from_x >= 0 AND from_x <= 99),
  from_y integer NOT NULL CHECK (from_y >= 0 AND from_y <= 99),
  to_x integer NOT NULL CHECK (to_x >= 0 AND to_x <= 99),
  to_y integer NOT NULL CHECK (to_y >= 0 AND to_y <= 99),
  heroes jsonb NOT NULL DEFAULT '[]'::jsonb,
  troops jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'going' CHECK (status IN ('going', 'gathering', 'fighting', 'returning', 'completed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_world_marches_bounds
  ON public.world_marches (from_x, from_y, to_x, to_y, ends_at);

-- 4) RPC para consulta paginada por viewport (bounds minX..maxX, minY..maxY)
CREATE OR REPLACE FUNCTION public.get_world_viewport(
  min_x integer,
  max_x integer,
  min_y integer,
  max_y integer
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'bounds', jsonb_build_object('minX', min_x, 'maxX', max_x, 'minY', min_y, 'maxY', max_y),
    'castles', COALESCE((
      SELECT jsonb_agg(to_jsonb(c))
      FROM public.world_castles c
      WHERE c.x BETWEEN min_x AND max_x
        AND c.y BETWEEN min_y AND max_y
    ), '[]'::jsonb),
    'spawns', COALESCE((
      SELECT jsonb_agg(to_jsonb(s))
      FROM public.world_spawns s
      WHERE s.x BETWEEN min_x AND max_x
        AND s.y BETWEEN min_y AND max_y
    ), '[]'::jsonb),
    'marches', COALESCE((
      SELECT jsonb_agg(to_jsonb(m))
      FROM public.world_marches m
      WHERE m.status <> 'completed'
        AND (
          (m.from_x BETWEEN min_x AND max_x AND m.from_y BETWEEN min_y AND max_y) OR
          (m.to_x BETWEEN min_x AND max_x AND m.to_y BETWEEN min_y AND max_y)
        )
    ), '[]'::jsonb)
  );
$$;
