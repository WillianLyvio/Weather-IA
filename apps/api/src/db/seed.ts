import fs from "node:fs";
import path from "node:path";
import { pool } from "./pool";
import { hashPassword } from "../utils/password";

type PointType = "CIDADE" | "SAU" | "PEDAGIO" | "PPV";
type HighwayCode = "BR163" | "BR364" | "BR070";

type SeedPoint = {
  name: string;
  km: number;
  lat: number;
  lon: number;
  critical: boolean;
  pointType: PointType;
  highwayCode: HighwayCode;
};

type AxisPoint = {
  sequenceIndex: number;
  segmentKey: string;
  segmentLabel: string;
  highwayCode: HighwayCode;
  kmMarker: number;
  lat: number;
  lon: number;
};

type AxisSegment = {
  segmentKey: string;
  segmentLabel: string;
  highwayCode: HighwayCode;
  points: AxisPoint[];
  kmStart: number;
  kmEnd: number;
};

// Gerar senha aleatória segura ao invés de hardcoded
function generateSecurePassword(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let password = '';
  for (let i = 0; i < 16; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

const defaultAdminEmail = process.env.DEFAULT_ADMIN_EMAIL?.trim() || null;
const defaultAdminPassword = process.env.DEFAULT_ADMIN_PASSWORD?.trim() || null;
const defaultAdmin =
  defaultAdminEmail && defaultAdminPassword
    ? {
        name: "Administrador NRO",
        email: defaultAdminEmail,
        password: defaultAdminPassword
      }
    : null;

if (!defaultAdmin) {
  console.warn(
    "\n⚠️ Usuário admin inicial NÃO será criado automaticamente.\n" +
      "Defina DEFAULT_ADMIN_EMAIL e DEFAULT_ADMIN_PASSWORD em .env se quiser criar o admin durante o seed.\n"
  );
}

const csvPathCandidates = [
  process.env.ROAD_AXIS_CSV_PATH,
  "c:\\Users\\williangregorio\\OneDrive - Rota do Oeste\\10 - KMZ\\KMZ Manutec- MARCO-NRO.csv",
  path.resolve(process.cwd(), "infrastructure", "data", "KMZ Manutec- MARCO-NRO.csv")
].filter((value): value is string => Boolean(value));

const cityReferencePoints: SeedPoint[] = [
  { name: "Itiquira", km: 0, lat: -17.2145, lon: -54.1425, critical: false, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Rondonopolis", km: 117.1, lat: -16.4703, lon: -54.6356, critical: true, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Campo Verde", km: 328, lat: -15.816018, lon: -55.41004, critical: false, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Cuiaba", km: 402, lat: -15.6014, lon: -56.0979, critical: true, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Rosario Oeste", km: 450.54, lat: -14.8428, lon: -56.4271, critical: false, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Nobres", km: 503.7, lat: -14.7198, lon: -56.3273, critical: false, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Diamantino", km: 546.9, lat: -14.4017, lon: -56.4459, critical: false, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Nova Mutum", km: 592.3, lat: -13.8361, lon: -56.0803, critical: true, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Lucas do Rio Verde", km: 640.7, lat: -13.0588, lon: -55.9042, critical: true, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Sorriso", km: 743.4, lat: -12.5459, lon: -55.7118, critical: true, pointType: "CIDADE", highwayCode: "BR163" },
  { name: "Sinop", km: 834.9, lat: -11.8604, lon: -55.5091, critical: true, pointType: "CIDADE", highwayCode: "BR163" }
];

const sauHighwayByCode: Record<string, HighwayCode> = {
  "01": "BR163",
  "02": "BR163",
  "03": "BR163",
  "04": "BR364",
  "05": "BR364",
  "06": "BR364",
  "07": "BR364",
  "08": "BR070",
  "09": "BR364",
  "10": "BR364",
  "11": "BR364",
  "12": "BR163",
  "13": "BR163",
  "14": "BR163",
  "15": "BR163",
  "16": "BR163",
  "17": "BR163",
  "18": "BR163"
};

const sauByKm = [
  { code: "01", km: 23.1, municipality: "Itiquira" },
  { code: "02", km: 73.0, municipality: "Rondonopolis" },
  { code: "03", km: 117.1, municipality: "Rondonopolis" },
  { code: "04", km: 162.9, municipality: "Juscimeira" },
  { code: "05", km: 206.8, municipality: "Jaciara" },
  { code: "06", km: 257.6, municipality: "Santo Antonio de Leverger" },
  { code: "07", km: 305.7, municipality: "Santo Antonio de Leverger" },
  { code: "08", km: 353.5, municipality: "Varzea Grande" },
  { code: "09", km: 406.8, municipality: "Acorizal" },
  { code: "10", km: 460.7, municipality: "Rosario Oeste" },
  { code: "11", km: 502.0, municipality: "Nobres" },
  { code: "12", km: 546.9, municipality: "Diamantino" },
  { code: "13", km: 592.3, municipality: "Nova Mutum" },
  { code: "14", km: 640.7, municipality: "Lucas do Rio Verde" },
  { code: "15", km: 685.0, municipality: "Lucas do Rio Verde" },
  { code: "16", km: 743.4, municipality: "Sorriso" },
  { code: "17", km: 784.7, municipality: "Sorriso" },
  { code: "18", km: 834.9, municipality: "Sinop" }
];

const tollByKm = [
  { code: "01", km: 33.6, municipality: "Itiquira" },
  { code: "02", km: 133.3, municipality: "Rondonopolis" },
  { code: "03", km: 235.4, municipality: "Campo Verde" },
  { code: "04", km: 302.0, municipality: "Santo Antonio de Leverger" },
  { code: "05", km: 398.0, municipality: "Jangada" },
  { code: "06", km: 498.0, municipality: "Diamantino" },
  { code: "07", km: 505.8, municipality: "Nova Mutum" },
  { code: "08", km: 664.4, municipality: "Lucas do Rio Verde" },
  { code: "09", km: 766.7, municipality: "Sorriso" }
];

const ppvByKm = [{ code: "01", km: 108.5, municipality: "Rondonopolis" }];

function parseHighwayCode(value: string): HighwayCode | null {
  const normalized = value.toUpperCase().replace(/\s+/g, "");
  if (normalized.includes("BR163")) {
    return "BR163";
  }
  if (normalized.includes("BR364")) {
    return "BR364";
  }
  if (normalized.includes("BR070")) {
    return "BR070";
  }
  return null;
}

function findAxisCsvPath() {
  return csvPathCandidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function parseAxisPoints(filePath: string): AxisPoint[] {
  const text = fs.readFileSync(filePath, "utf8");
  const pattern = /"POINT \(([-0-9.]+) ([-0-9.]+)\)",Km\s*(\d{3})\+(\d{3}),([^\r\n,]+)/g;
  const points: AxisPoint[] = [];
  let sequenceIndex = 0;
  let match = pattern.exec(text);

  while (match) {
    const lon = Number(match[1]);
    const lat = Number(match[2]);
    const km = Number(match[3]);
    const meter = Number(match[4]);
    const segmentLabel = match[5].trim();
    const highwayCode = parseHighwayCode(segmentLabel);

    if (
      Number.isFinite(lon) &&
      Number.isFinite(lat) &&
      Number.isFinite(km) &&
      Number.isFinite(meter) &&
      highwayCode &&
      segmentLabel.includes("/MT")
    ) {
      points.push({
        sequenceIndex,
        segmentKey: segmentLabel.toUpperCase(),
        segmentLabel,
        highwayCode,
        kmMarker: km + meter / 1000,
        lat,
        lon
      });
      sequenceIndex += 1;
    }

    match = pattern.exec(text);
  }

  return points;
}

function groupAxisSegments(axisPoints: AxisPoint[]): AxisSegment[] {
  const bySegment = new Map<string, AxisPoint[]>();

  for (const point of axisPoints) {
    const list = bySegment.get(point.segmentKey) ?? [];
    list.push(point);
    bySegment.set(point.segmentKey, list);
  }

  const segments: AxisSegment[] = [];
  for (const [segmentKey, points] of bySegment.entries()) {
    const ordered = [...points].sort((a, b) => a.sequenceIndex - b.sequenceIndex);
    if (ordered.length < 2) {
      continue;
    }

    const kmStart = ordered[0].kmMarker;
    const kmEnd = ordered[ordered.length - 1].kmMarker;

    segments.push({
      segmentKey,
      segmentLabel: ordered[0].segmentLabel,
      highwayCode: ordered[0].highwayCode,
      points: ordered,
      kmStart,
      kmEnd
    });
  }

  return segments.sort((a, b) => a.points[0].sequenceIndex - b.points[0].sequenceIndex);
}

function interpolateCoordinatesFallback(km: number): { lat: number; lon: number } {
  const sorted = [...cityReferencePoints].sort((a, b) => a.km - b.km);

  if (km <= sorted[0].km) {
    return { lat: sorted[0].lat, lon: sorted[0].lon };
  }

  if (km >= sorted[sorted.length - 1].km) {
    const last = sorted[sorted.length - 1];
    return { lat: last.lat, lon: last.lon };
  }

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const start = sorted[index];
    const end = sorted[index + 1];

    if (km >= start.km && km <= end.km) {
      const ratio = (km - start.km) / (end.km - start.km);
      return {
        lat: Number((start.lat + (end.lat - start.lat) * ratio).toFixed(6)),
        lon: Number((start.lon + (end.lon - start.lon) * ratio).toFixed(6))
      };
    }
  }

  return { lat: sorted[0].lat, lon: sorted[0].lon };
}

function buildRoadPoints() {
  const operationalPoints: SeedPoint[] = [
    ...sauByKm.map((item) => {
      const highwayCode = sauHighwayByCode[item.code] ?? "BR163";
      const position = interpolateCoordinatesFallback(item.km);
      return {
        name: `Base SAU ${item.code} - ${item.municipality}`,
        km: item.km,
        lat: position.lat,
        lon: position.lon,
        critical: false,
        pointType: "SAU" as const,
        highwayCode
      };
    }),
    ...tollByKm.map((item) => {
      const position = interpolateCoordinatesFallback(item.km);
      return {
        name: `Pedagio PP ${item.code} - ${item.municipality}`,
        km: item.km,
        lat: position.lat,
        lon: position.lon,
        critical: false,
        pointType: "PEDAGIO" as const,
        highwayCode: "BR163" as const
      };
    }),
    ...ppvByKm.map((item) => {
      const position = interpolateCoordinatesFallback(item.km);
      return {
        name: `PPV ${item.code} - ${item.municipality}`,
        km: item.km,
        lat: position.lat,
        lon: position.lon,
        critical: false,
        pointType: "PPV" as const,
        highwayCode: "BR163" as const
      };
    })
  ];

  return [...cityReferencePoints, ...operationalPoints].sort((a, b) =>
    a.km === b.km ? a.name.localeCompare(b.name) : a.km - b.km
  );
}

function resolveSegmentIdForPoint(
  point: SeedPoint,
  segments: Array<{ id: string; highwayCode: HighwayCode; kmStart: number; kmEnd: number }>
) {
  const sameHighway = segments.filter((segment) => segment.highwayCode === point.highwayCode);
  if (!sameHighway.length) {
    return null;
  }

  const insideRange = sameHighway.filter(
    (segment) => point.km >= Math.min(segment.kmStart, segment.kmEnd) && point.km <= Math.max(segment.kmStart, segment.kmEnd)
  );
  if (insideRange.length) {
    const chosen = insideRange.reduce((best, current) => {
      const bestMid = (best.kmStart + best.kmEnd) / 2;
      const currentMid = (current.kmStart + current.kmEnd) / 2;
      return Math.abs(point.km - currentMid) < Math.abs(point.km - bestMid) ? current : best;
    });
    return chosen.id;
  }

  const nearest = sameHighway.reduce((best, current) => {
    const bestDistance = Math.min(Math.abs(point.km - best.kmStart), Math.abs(point.km - best.kmEnd));
    const currentDistance = Math.min(Math.abs(point.km - current.kmStart), Math.abs(point.km - current.kmEnd));
    return currentDistance < bestDistance ? current : best;
  });

  return nearest.id;
}

async function ensureAdmin() {
  if (!defaultAdmin) {
    return;
  }

  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [defaultAdmin.email]);
  if (existing.rowCount && existing.rowCount > 0) {
    return;
  }

  const passwordHash = await hashPassword(defaultAdmin.password);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')`,
    [defaultAdmin.name, defaultAdmin.email, passwordHash]
  );
}

async function ensureRoadData() {
  const csvPath = findAxisCsvPath();
  const axisPoints = csvPath ? parseAxisPoints(csvPath) : [];
  const axisSegments = groupAxisSegments(axisPoints);
  const roadPoints = buildRoadPoints();

  await pool.query("BEGIN");
  try {
    await pool.query("DELETE FROM road_axis_points");
    await pool.query("DELETE FROM road_points");
    await pool.query("DELETE FROM road_segments");

    const insertedSegments: Array<{ id: string; highwayCode: HighwayCode; kmStart: number; kmEnd: number }> = [];

    if (axisSegments.length) {
      for (const segment of axisSegments) {
        const lineWkt = segment.points.map((point) => `${point.lon} ${point.lat}`).join(", ");
        const segmentResult = await pool.query<{ id: string }>(
          `INSERT INTO road_segments (name, description, highway_code, km_start, km_end, geom)
           VALUES ($1, $2, $3, $4, $5, ST_GeomFromText($6, 4326))
           RETURNING id`,
          [
            segment.segmentLabel.replace(/^BR\/UF:\s*/i, "").trim(),
            `Eixo rodoviario calibrado por marcadores de KM (${segment.segmentLabel})`,
            segment.highwayCode,
            segment.kmStart,
            segment.kmEnd,
            `LINESTRING(${lineWkt})`
          ]
        );

        const segmentId = segmentResult.rows[0].id;
        insertedSegments.push({
          id: segmentId,
          highwayCode: segment.highwayCode,
          kmStart: segment.kmStart,
          kmEnd: segment.kmEnd
        });

        for (const point of segment.points) {
          await pool.query(
            `INSERT INTO road_axis_points (segment_id, sequence_index, km_marker, highway_code, location)
             VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326))`,
            [segmentId, point.sequenceIndex, point.kmMarker, point.highwayCode, point.lon, point.lat]
          );
        }
      }
    } else {
      const fallbackLine = [...cityReferencePoints]
        .sort((a, b) => a.km - b.km)
        .map((point) => `${point.lon} ${point.lat}`)
        .join(", ");

      const fallbackSegment = await pool.query<{ id: string }>(
        `INSERT INTO road_segments (name, description, highway_code, km_start, km_end, geom)
         VALUES (
           'BR-163 MT - Corredor Principal',
           'Trecho monitorado da BR-163 em Mato Grosso',
           'BR163',
           0,
           854.900,
           ST_GeomFromText($1, 4326)
         )
         RETURNING id`,
        [`LINESTRING(${fallbackLine})`]
      );

      insertedSegments.push({
        id: fallbackSegment.rows[0].id,
        highwayCode: "BR163",
        kmStart: 0,
        kmEnd: 854.9
      });
    }

    for (const point of roadPoints) {
      const segmentId = resolveSegmentIdForPoint(point, insertedSegments);
      await pool.query(
        `INSERT INTO road_points (name, km_marker, segment_id, is_critical, point_type, highway_code, location)
         VALUES ($1, $2, $3, $4, $5, $6, ST_SetSRID(ST_MakePoint($7, $8), 4326))`,
        [point.name, point.km, segmentId, point.critical, point.pointType, point.highwayCode, point.lon, point.lat]
      );
    }

    await pool.query("COMMIT");

    return {
      csvPath,
      axisPoints: axisPoints.length,
      axisSegments: axisSegments.length,
      roadPoints: roadPoints.length
    };
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

async function runSeed() {
  try {
    await ensureAdmin();
    const summary = await ensureRoadData();

    console.log("Seed concluido com sucesso.");
    if (defaultAdmin) {
      console.log(`Admin inicial criado: ${defaultAdmin.email}`);
    } else {
      console.log(
        "Nenhum admin inicial foi criado. Defina DEFAULT_ADMIN_EMAIL e DEFAULT_ADMIN_PASSWORD para criar o usuário administrador." 
      );
    }
    console.log(
      `Pontos cadastrados: ${summary.roadPoints} (CIDADE: ${cityReferencePoints.length}, SAU: ${sauByKm.length}, PEDAGIO: ${tollByKm.length}, PPV: ${ppvByKm.length})`
    );
    if (summary.csvPath) {
      console.log(
        `Eixo rodoviario carregado de: ${summary.csvPath} (marcadores: ${summary.axisPoints}, segmentos: ${summary.axisSegments})`
      );
    } else {
      console.log("CSV de eixo rodoviario nao encontrado. Foi aplicado fallback com eixo simplificado.");
    }
  } catch (error) {
    console.error("Falha no seed:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runSeed();
