import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import dayjs from "dayjs";
import { getObservationHistory, ObservationHistoryRow } from "../weather/weather.service";
import { enrichRowsWithHistoricalClimate, HistoricalClimateSnapshot } from "./report-historical-climate.service";

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  eventType?: string;
  segmentId?: string;
}

export interface ReportRow extends ObservationHistoryRow {
  historicalClimate?: HistoricalClimateSnapshot;
}

export async function buildReportData(filters: ReportFilters) {
  const rows = await getObservationHistory(filters);
  const historicalClimateById = await enrichRowsWithHistoricalClimate(rows);

  const enrichedRows: ReportRow[] = rows.map((row) => ({
    ...row,
    historicalClimate: historicalClimateById.get(row.id)
  }));

  const stats = {
    totalRecords: enrichedRows.length,
    avgRain: enrichedRows.length
      ? Number(
          (enrichedRows.reduce((sum: number, row: ReportRow) => sum + Number(row.precipitationMm), 0) /
            enrichedRows.length).toFixed(2)
        )
      : 0,
    avgWind: enrichedRows.length
      ? Number(
          (enrichedRows.reduce((sum: number, row: ReportRow) => sum + Number(row.windKmh), 0) / enrichedRows.length).toFixed(
            2
          )
        )
      : 0,
    highRiskRecords: enrichedRows.filter((row: ReportRow) => ["ALTO", "CRITICO"].includes(row.riskLevel)).length
  };

  return { rows: enrichedRows, stats };
}

export async function generateReportPdf(filters: ReportFilters): Promise<Buffer> {
  const { rows, stats } = await buildReportData(filters);
  const chunks: Buffer[] = [];

  const doc = new PDFDocument({ margin: 30, size: "A4" });
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  doc.fontSize(16).text("Relatorio Climatico - BR-163 (MT)", { align: "left" });
  doc.moveDown(0.5);
  doc.fontSize(10).text(`Gerado em: ${dayjs().format("DD/MM/YYYY HH:mm")}`);
  doc.text(`Periodo: ${filters.startDate ?? "inicio"} ate ${filters.endDate ?? "agora"}`);
  doc.text(`Tipo de evento: ${filters.eventType ?? "todos"}`);
  doc.moveDown(0.5);
  doc.text(`Registros: ${stats.totalRecords}`);
  doc.text(`Chuva media (mm): ${stats.avgRain}`);
  doc.text(`Vento medio (km/h): ${stats.avgWind}`);
  doc.text(`Ocorrencias de alto risco: ${stats.highRiskRecords}`);
  doc.moveDown();

  doc.fontSize(12).text("Historico recente", { underline: true });
  doc.moveDown(0.5);

  const limitedRows = rows.slice(0, 120);
  for (const row of limitedRows) {
    const historical = row.historicalClimate;
    const line = `${dayjs(row.observedAt).format("DD/MM HH:mm")} | KM ${row.kmMarker ?? "-"} | ${
      row.pointName ?? "Sem ponto"
    } | Chuva: ${row.precipitationMm} mm | Vento: ${historical?.windKmh ?? row.windKmh} km/h | Rajada: ${
      historical?.windGustKmh ?? historical?.windGust10mMaxKmh ?? "-"
    } km/h | Radiacao: ${historical?.shortwaveRadiationWm2 ?? "-"} W/m2 | Solo(0-7cm): ${
      historical?.soilTemperature0To7Cm ?? historical?.soilTemperature0To7CmMean ?? "-"
    } C | Risco: ${row.riskLevel}`;
    doc.fontSize(9).text(line);
  }

  doc.end();

  await new Promise<void>((resolve) => doc.on("end", () => resolve()));

  return Buffer.concat(chunks);
}

export async function generateReportExcel(filters: ReportFilters): Promise<Buffer> {
  const { rows, stats } = await buildReportData(filters);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Relatorio Climatico");

  worksheet.columns = [
    { header: "Data/Hora", key: "observedAt", width: 20 },
    { header: "Ponto", key: "pointName", width: 30 },
    { header: "KM", key: "kmMarker", width: 12 },
    { header: "Temperatura (C)", key: "temperatureC", width: 18 },
    { header: "Umidade (%)", key: "humidity", width: 12 },
    { header: "Precipitacao (mm)", key: "precipitationMm", width: 18 },
    { header: "Vento (km/h)", key: "windKmh", width: 14 },
    { header: "Rajada vento (km/h)", key: "windGustKmh", width: 18 },
    { header: "Radiacao solar (W/m2)", key: "shortwaveRadiationWm2", width: 22 },
    { header: "Rad. direta (W/m2)", key: "directRadiationWm2", width: 18 },
    { header: "Rad. difusa (W/m2)", key: "diffuseRadiationWm2", width: 18 },
    { header: "DNI (W/m2)", key: "dniWm2", width: 14 },
    { header: "Solo 0-7cm (C)", key: "soil0To7Cm", width: 16 },
    { header: "Solo 7-28cm (C)", key: "soil7To28Cm", width: 18 },
    { header: "Solo 28-100cm (C)", key: "soil28To100Cm", width: 20 },
    { header: "Solo 100-255cm (C)", key: "soil100To255Cm", width: 22 },
    { header: "Visibilidade (km)", key: "visibilityKm", width: 16 },
    { header: "Condicao", key: "condition", width: 20 },
    { header: "Risco", key: "riskLevel", width: 12 },
    { header: "Resumo insight", key: "summary", width: 60 }
  ];

  worksheet.addRows(
    rows.map((row: ReportRow) => ({
      observedAt: dayjs(row.observedAt).format("DD/MM/YYYY HH:mm"),
      pointName: row.pointName ?? "Sem ponto",
      kmMarker: row.kmMarker ?? "-",
      temperatureC: row.historicalClimate?.temperatureC ?? row.temperatureC,
      humidity: row.humidity,
      precipitationMm: row.precipitationMm,
      windKmh: row.historicalClimate?.windKmh ?? row.windKmh,
      windGustKmh: row.historicalClimate?.windGustKmh ?? row.historicalClimate?.windGust10mMaxKmh ?? "",
      shortwaveRadiationWm2:
        row.historicalClimate?.shortwaveRadiationWm2 ?? row.historicalClimate?.shortwaveRadiationSumMjM2 ?? "",
      directRadiationWm2: row.historicalClimate?.directRadiationWm2 ?? "",
      diffuseRadiationWm2: row.historicalClimate?.diffuseRadiationWm2 ?? "",
      dniWm2: row.historicalClimate?.directNormalIrradianceWm2 ?? "",
      soil0To7Cm: row.historicalClimate?.soilTemperature0To7Cm ?? row.historicalClimate?.soilTemperature0To7CmMean ?? "",
      soil7To28Cm:
        row.historicalClimate?.soilTemperature7To28Cm ?? row.historicalClimate?.soilTemperature7To28CmMean ?? "",
      soil28To100Cm:
        row.historicalClimate?.soilTemperature28To100Cm ?? row.historicalClimate?.soilTemperature28To100CmMean ?? "",
      soil100To255Cm:
        row.historicalClimate?.soilTemperature100To255Cm ?? row.historicalClimate?.soilTemperature100To255CmMean ?? "",
      visibilityKm: row.visibilityKm,
      condition: row.condition,
      riskLevel: row.riskLevel,
      summary: row.insight?.summary ?? ""
    }))
  );

  const summarySheet = workbook.addWorksheet("Indicadores");
  summarySheet.columns = [
    { header: "Indicador", key: "metric", width: 32 },
    { header: "Valor", key: "value", width: 16 }
  ];
  summarySheet.addRows([
    { metric: "Total de registros", value: stats.totalRecords },
    { metric: "Chuva media (mm)", value: stats.avgRain },
    { metric: "Vento medio (km/h)", value: stats.avgWind },
    { metric: "Ocorrencias alto risco", value: stats.highRiskRecords }
  ]);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
