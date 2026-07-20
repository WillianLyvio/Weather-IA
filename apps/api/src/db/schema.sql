CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'SUPERVISOR', 'VISUALIZADOR')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  auth_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS road_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  description TEXT,
  highway_code VARCHAR(20) NOT NULL DEFAULT 'CENTRO_OESTE',
  km_start NUMERIC(10,3) NOT NULL DEFAULT 0,
  km_end NUMERIC(10,3) NOT NULL DEFAULT 0,
  geom GEOMETRY(LINESTRING, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'road_segments' AND column_name = 'highway_code'
  ) THEN
    ALTER TABLE road_segments
      ADD COLUMN highway_code VARCHAR(20) NOT NULL DEFAULT 'CENTRO_OESTE';
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'road_segments' AND column_name = 'km_start'
  ) THEN
    ALTER TABLE road_segments
      ADD COLUMN km_start NUMERIC(10,3) NOT NULL DEFAULT 0;
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'road_segments' AND column_name = 'km_end'
  ) THEN
    ALTER TABLE road_segments
      ADD COLUMN km_end NUMERIC(10,3) NOT NULL DEFAULT 0;
  END IF;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE road_segments DROP CONSTRAINT IF EXISTS chk_road_segments_highway_code;
UPDATE road_segments SET highway_code = 'CENTRO_OESTE'
WHERE highway_code NOT IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL');
ALTER TABLE road_segments ALTER COLUMN highway_code SET DEFAULT 'CENTRO_OESTE';
ALTER TABLE road_segments
  ADD CONSTRAINT chk_road_segments_highway_code
  CHECK (highway_code IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL'));

CREATE TABLE IF NOT EXISTS road_axis_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_id UUID NOT NULL REFERENCES road_segments(id) ON DELETE CASCADE,
  sequence_index INTEGER NOT NULL,
  km_marker NUMERIC(10,3) NOT NULL,
  highway_code VARCHAR(20) NOT NULL,
  location GEOMETRY(POINT, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE road_axis_points DROP CONSTRAINT IF EXISTS chk_road_axis_points_highway_code;
UPDATE road_axis_points SET highway_code = 'CENTRO_OESTE'
WHERE highway_code NOT IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL');
ALTER TABLE road_axis_points
  ADD CONSTRAINT chk_road_axis_points_highway_code
  CHECK (highway_code IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL'));

CREATE TABLE IF NOT EXISTS road_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  km_marker NUMERIC(8,2) NOT NULL,
  segment_id UUID REFERENCES road_segments(id) ON DELETE SET NULL,
  is_critical BOOLEAN NOT NULL DEFAULT FALSE,
  point_type VARCHAR(20) NOT NULL DEFAULT 'POLO_AGRO',
  highway_code VARCHAR(20) NOT NULL DEFAULT 'CENTRO_OESTE',
  location GEOMETRY(POINT, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'road_points' AND column_name = 'point_type'
  ) THEN
    ALTER TABLE road_points
      ADD COLUMN point_type VARCHAR(20) NOT NULL DEFAULT 'POLO_AGRO';
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'road_points' AND column_name = 'highway_code'
  ) THEN
    ALTER TABLE road_points
      ADD COLUMN highway_code VARCHAR(20) NOT NULL DEFAULT 'CENTRO_OESTE';
  END IF;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE road_points DROP CONSTRAINT IF EXISTS chk_road_points_point_type;
UPDATE road_points SET point_type = 'POLO_AGRO'
WHERE point_type NOT IN ('POLO_AGRO', 'COOPERATIVA', 'ARMAZEM', 'TERMINAL');
ALTER TABLE road_points ALTER COLUMN point_type SET DEFAULT 'POLO_AGRO';
ALTER TABLE road_points
  ADD CONSTRAINT chk_road_points_point_type
  CHECK (point_type IN ('POLO_AGRO', 'COOPERATIVA', 'ARMAZEM', 'TERMINAL'));

ALTER TABLE road_points DROP CONSTRAINT IF EXISTS chk_road_points_highway_code;
UPDATE road_points SET highway_code = 'CENTRO_OESTE'
WHERE highway_code NOT IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL');
ALTER TABLE road_points ALTER COLUMN highway_code SET DEFAULT 'CENTRO_OESTE';
ALTER TABLE road_points
  ADD CONSTRAINT chk_road_points_highway_code
  CHECK (highway_code IN ('NORTE', 'NORDESTE', 'CENTRO_OESTE', 'SUDESTE', 'SUL'));

CREATE TABLE IF NOT EXISTS weather_observations (
  id BIGSERIAL PRIMARY KEY,
  road_point_id UUID REFERENCES road_points(id) ON DELETE SET NULL,
  location GEOMETRY(POINT, 4326) NOT NULL,
  source VARCHAR(50) NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL,
  temperature_c NUMERIC(5,2) NOT NULL,
  humidity INTEGER NOT NULL,
  precipitation_mm NUMERIC(8,2) NOT NULL,
  rain_probability_pct NUMERIC(5,2),
  drought_index NUMERIC(5,2),
  fire_risk_index NUMERIC(5,2),
  wind_kmh NUMERIC(6,2) NOT NULL,
  visibility_km NUMERIC(6,2) NOT NULL,
  condition TEXT NOT NULL,
  hourly_forecast JSONB NOT NULL DEFAULT '[]'::jsonb,
  environmental_risk JSONB NOT NULL DEFAULT '{}'::jsonb,
  insight JSONB NOT NULL DEFAULT '{}'::jsonb,
  risk_level VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'weather_observations' AND column_name = 'rain_probability_pct'
  ) THEN
    ALTER TABLE weather_observations
      ADD COLUMN rain_probability_pct NUMERIC(5,2);
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'weather_observations' AND column_name = 'drought_index'
  ) THEN
    ALTER TABLE weather_observations
      ADD COLUMN drought_index NUMERIC(5,2);
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'weather_observations' AND column_name = 'fire_risk_index'
  ) THEN
    ALTER TABLE weather_observations
      ADD COLUMN fire_risk_index NUMERIC(5,2);
  END IF;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'weather_observations' AND column_name = 'environmental_risk'
  ) THEN
    ALTER TABLE weather_observations
      ADD COLUMN environmental_risk JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS weather_alerts (
  id BIGSERIAL PRIMARY KEY,
  observation_id BIGINT REFERENCES weather_observations(id) ON DELETE CASCADE,
  road_point_id UUID REFERENCES road_points(id) ON DELETE SET NULL,
  alert_type VARCHAR(80) NOT NULL,
  risk_level VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_logs (
  id BIGSERIAL PRIMARY KEY,
  level VARCHAR(20) NOT NULL,
  module VARCHAR(80) NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_road_points_location ON road_points USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_road_points_point_type ON road_points (point_type);
CREATE INDEX IF NOT EXISTS idx_road_points_highway_code ON road_points (highway_code);
CREATE INDEX IF NOT EXISTS idx_road_segments_geom ON road_segments USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_road_segments_highway_code ON road_segments (highway_code);
CREATE INDEX IF NOT EXISTS idx_road_axis_points_location ON road_axis_points USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_road_axis_points_segment_seq ON road_axis_points (segment_id, sequence_index);
CREATE INDEX IF NOT EXISTS idx_road_axis_points_km_marker ON road_axis_points (km_marker);
CREATE INDEX IF NOT EXISTS idx_weather_observations_location ON weather_observations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_weather_observations_observed_at ON weather_observations (observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_weather_observations_rain_probability ON weather_observations (rain_probability_pct);
CREATE INDEX IF NOT EXISTS idx_weather_observations_drought_index ON weather_observations (drought_index);
CREATE INDEX IF NOT EXISTS idx_weather_observations_fire_risk_index ON weather_observations (fire_risk_index);
CREATE UNIQUE INDEX IF NOT EXISTS idx_weather_observations_historical_unique
  ON weather_observations (road_point_id, source, observed_at)
  WHERE road_point_id IS NOT NULL AND source = 'Open-Meteo Historical Weather API';
CREATE INDEX IF NOT EXISTS idx_weather_alerts_created_at ON weather_alerts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_weather_alerts_risk_level ON weather_alerts (risk_level);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
