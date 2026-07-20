import { pool } from "./pool";
import { hashPassword } from "../utils/password";

type PointType = "POLO_AGRO" | "COOPERATIVA" | "ARMAZEM" | "TERMINAL";
type RegionCode = "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";

type AgroPoint = {
  name: string;
  state: string;
  lat: number;
  lon: number;
  critical: boolean;
  pointType: PointType;
};

type AgroRegion = {
  code: RegionCode;
  name: string;
  description: string;
  points: AgroPoint[];
};

const defaultAdminEmail = process.env.DEFAULT_ADMIN_EMAIL?.trim() || null;
const defaultAdminPassword = process.env.DEFAULT_ADMIN_PASSWORD?.trim() || null;

const agroRegions: AgroRegion[] = [
  {
    code: "NORTE",
    name: "Região Norte",
    description: "Polos agropecuários e logísticos monitorados na Região Norte",
    points: [
      { name: "Polo de grãos de Santarém", state: "PA", lat: -2.4385, lon: -54.6996, critical: true, pointType: "TERMINAL" },
      { name: "Polo agropecuário de Paragominas", state: "PA", lat: -2.9956, lon: -47.3549, critical: false, pointType: "POLO_AGRO" },
      { name: "Polo de grãos de Porto Nacional", state: "TO", lat: -10.7081, lon: -48.4172, critical: true, pointType: "ARMAZEM" },
      { name: "Polo agropecuário de Vilhena", state: "RO", lat: -12.7406, lon: -60.1458, critical: false, pointType: "POLO_AGRO" }
    ]
  },
  {
    code: "NORDESTE",
    name: "Região Nordeste",
    description: "Polos de grãos, frutas e fibras monitorados na Região Nordeste",
    points: [
      { name: "Polo de grãos de Luís Eduardo Magalhães", state: "BA", lat: -12.0956, lon: -45.7866, critical: true, pointType: "POLO_AGRO" },
      { name: "Polo agrícola de Barreiras", state: "BA", lat: -12.1528, lon: -44.9903, critical: false, pointType: "COOPERATIVA" },
      { name: "Polo de grãos de Balsas", state: "MA", lat: -7.5321, lon: -46.0356, critical: true, pointType: "ARMAZEM" },
      { name: "Polo de fruticultura de Petrolina", state: "PE", lat: -9.3891, lon: -40.503, critical: true, pointType: "POLO_AGRO" }
    ]
  },
  {
    code: "CENTRO_OESTE",
    name: "Região Centro-Oeste",
    description: "Polos de grãos, fibras e pecuária monitorados na Região Centro-Oeste",
    points: [
      { name: "Polo de grãos de Sorriso", state: "MT", lat: -12.5459, lon: -55.7118, critical: true, pointType: "POLO_AGRO" },
      { name: "Polo agroindustrial de Rio Verde", state: "GO", lat: -17.7923, lon: -50.9192, critical: true, pointType: "COOPERATIVA" },
      { name: "Polo agrícola de Dourados", state: "MS", lat: -22.2231, lon: -54.812, critical: false, pointType: "ARMAZEM" },
      { name: "Polo de fibras de Campo Verde", state: "MT", lat: -15.545, lon: -55.1626, critical: false, pointType: "POLO_AGRO" }
    ]
  },
  {
    code: "SUDESTE",
    name: "Região Sudeste",
    description: "Polos de café, cana, citros e pecuária monitorados na Região Sudeste",
    points: [
      { name: "Polo de café de Patrocínio", state: "MG", lat: -18.937, lon: -46.993, critical: true, pointType: "COOPERATIVA" },
      { name: "Polo sucroenergético de Ribeirão Preto", state: "SP", lat: -21.1775, lon: -47.8103, critical: true, pointType: "POLO_AGRO" },
      { name: "Polo citrícola de Bebedouro", state: "SP", lat: -20.9491, lon: -48.4791, critical: false, pointType: "ARMAZEM" },
      { name: "Polo agropecuário de Uberaba", state: "MG", lat: -19.7472, lon: -47.9392, critical: false, pointType: "POLO_AGRO" }
    ]
  },
  {
    code: "SUL",
    name: "Região Sul",
    description: "Polos de grãos, proteínas e arroz monitorados na Região Sul",
    points: [
      { name: "Polo de grãos de Cascavel", state: "PR", lat: -24.9578, lon: -53.4595, critical: true, pointType: "COOPERATIVA" },
      { name: "Polo agroindustrial de Chapecó", state: "SC", lat: -27.1004, lon: -52.6152, critical: true, pointType: "POLO_AGRO" },
      { name: "Polo de grãos de Passo Fundo", state: "RS", lat: -28.2628, lon: -52.4067, critical: false, pointType: "ARMAZEM" },
      { name: "Polo orizícola de Pelotas", state: "RS", lat: -31.7654, lon: -52.3376, critical: true, pointType: "TERMINAL" }
    ]
  }
];

async function ensureAdmin() {
  if (!defaultAdminEmail || !defaultAdminPassword) {
    console.warn("Admin inicial não criado. Defina DEFAULT_ADMIN_EMAIL e DEFAULT_ADMIN_PASSWORD para habilitá-lo.");
    return;
  }

  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [defaultAdminEmail]);
  if (existing.rowCount) {
    return;
  }

  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'ADMIN')`,
    ["Administrador AgroClima Brasil", defaultAdminEmail, await hashPassword(defaultAdminPassword)]
  );
}

async function ensureAgroData() {
  await pool.query("BEGIN");
  try {
    await pool.query("DELETE FROM road_axis_points");
    await pool.query("DELETE FROM road_points");
    await pool.query("DELETE FROM road_segments");

    let pointCount = 0;
    for (const region of agroRegions) {
      const lineWkt = region.points.map((point) => `${point.lon} ${point.lat}`).join(", ");
      const segmentResult = await pool.query<{ id: string }>(
        `INSERT INTO road_segments (name, description, highway_code, km_start, km_end, geom)
         VALUES ($1, $2, $3, 0, $4, ST_GeomFromText($5, 4326)) RETURNING id`,
        [region.name, region.description, region.code, region.points.length - 1, `LINESTRING(${lineWkt})`]
      );
      const segmentId = segmentResult.rows[0].id;

      for (const [index, point] of region.points.entries()) {
        await pool.query(
          `INSERT INTO road_axis_points (segment_id, sequence_index, km_marker, highway_code, location)
           VALUES ($1, $2, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326))`,
          [segmentId, index, region.code, point.lon, point.lat]
        );
        await pool.query(
          `INSERT INTO road_points (name, km_marker, segment_id, is_critical, point_type, highway_code, location)
           VALUES ($1, $2, $3, $4, $5, $6, ST_SetSRID(ST_MakePoint($7, $8), 4326))`,
          [`${point.name} (${point.state})`, index, segmentId, point.critical, point.pointType, region.code, point.lon, point.lat]
        );
        pointCount += 1;
      }
    }

    await pool.query("COMMIT");
    return { regions: agroRegions.length, points: pointCount };
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

async function runSeed() {
  try {
    await ensureAdmin();
    const summary = await ensureAgroData();
    console.log(`Seed agroclimático concluído: ${summary.regions} regiões e ${summary.points} polos nacionais.`);
  } finally {
    await pool.end();
  }
}

runSeed().catch((error) => {
  console.error("Falha ao executar seed agroclimático:", error);
  process.exitCode = 1;
});
