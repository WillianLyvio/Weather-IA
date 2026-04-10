import type { RoadAxisReference } from "@nro-weather/shared";
import { pool } from "../../db/pool";

type RoadReferenceRow = {
  segmentId: string;
  segmentName: string;
  highwayCode: RoadAxisReference["highwayCode"];
  kmStart: number;
  kmEnd: number;
  locateRatio: number;
  distanceToAxisM: number;
  snappedLat: number;
  snappedLon: number;
};

function normalizeReference(
  kmReference: number,
  segmentName: string,
  highwayCode: RoadAxisReference["highwayCode"],
  segmentId: string,
  distanceToAxisM: number,
  snappedLat: number,
  snappedLon: number
): RoadAxisReference {
  const safeReference = Number.isFinite(kmReference) ? kmReference : 0;
  let kmMarker = Math.floor(safeReference);
  let meterMarker = Math.round((safeReference - kmMarker) * 1000);

  if (meterMarker >= 1000) {
    kmMarker += 1;
    meterMarker = 0;
  }

  return {
    segmentId,
    segmentName,
    highwayCode,
    kmReference: Number(safeReference.toFixed(3)),
    kmMarker,
    meterMarker,
    kmDisplay: `KM ${kmMarker.toString().padStart(3, "0")}+${meterMarker
      .toString()
      .padStart(3, "0")}`,
    distanceToAxisM: Number(distanceToAxisM.toFixed(1)),
    snappedLat: Number(snappedLat.toFixed(6)),
    snappedLon: Number(snappedLon.toFixed(6)),
    isExactPoint: distanceToAxisM <= 10
  };
}

export async function getRoadReferenceByLocation(
  lat: number,
  lon: number
): Promise<RoadAxisReference | null> {
  const result = await pool.query<RoadReferenceRow>(
    `WITH input AS (
      SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326) AS geom
    ),
    nearest AS (
      SELECT
        rs.id AS "segmentId",
        rs.name AS "segmentName",
        rs.highway_code AS "highwayCode",
        rs.km_start::double precision AS "kmStart",
        rs.km_end::double precision AS "kmEnd",
        ST_LineLocatePoint(rs.geom, i.geom) AS "locateRatio",
        ST_Distance(rs.geom::geography, i.geom::geography) AS "distanceToAxisM",
        ST_Y(ST_LineInterpolatePoint(rs.geom, ST_LineLocatePoint(rs.geom, i.geom))) AS "snappedLat",
        ST_X(ST_LineInterpolatePoint(rs.geom, ST_LineLocatePoint(rs.geom, i.geom))) AS "snappedLon"
      FROM road_segments rs
      CROSS JOIN input i
      ORDER BY rs.geom <-> i.geom
      LIMIT 1
    )
    SELECT * FROM nearest`,
    [lon, lat]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const ratio = Number(row.locateRatio);
  const boundedRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const kmStart = Number(row.kmStart);
  const kmEnd = Number(row.kmEnd);
  const kmReference = kmStart + (kmEnd - kmStart) * boundedRatio;

  return normalizeReference(
    kmReference,
    row.segmentName,
    row.highwayCode,
    row.segmentId,
    Number(row.distanceToAxisM),
    Number(row.snappedLat),
    Number(row.snappedLon)
  );
}

