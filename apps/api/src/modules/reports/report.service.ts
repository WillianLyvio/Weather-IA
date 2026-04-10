import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import dayjs from "dayjs";
import { getObservationHistory, ObservationHistoryRow } from "../weather/weather.service";

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  eventType?: string;
  segmentId?: string;
}

export async function buildReportData(filters: ReportFilters) {
  const rows = await getObservationHistory(filters);

  const stats = {
    totalRecords: rows.length,
    avgRain: rows.length
      ? Number(
          (rows.reduce((sum: number, row: ObservationHistoryRow) => sum + Number(row.precipitationMm), 0) /
            rows.length).toFixed(2)
        )
      : 0,
    highRiskRecords: rows.filter((row: ObservationHistoryRow) => ["ALTO", "CRITICO"].includes(row.riskLevel))
      .length
  };

  return { rows, stats };
}

export async function generateReportPdf(filters: ReportFilters): Promise<Buffer> {
  const { rows, stats } = await buildReportData(filters);
  const chunks: Buffer[] = [];

  const doc = new PDFDocument({ margin: 30, size: "A4" });
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  doc.fontSize(16).text("Relatório Climático - BR-163 (MT)", { align: "left" });
  doc.moveDown(0.5);
  doc.fontSize(10).text(`Gerado em: ${dayjs().format("DD/MM/YYYY HH:mm")}`);
  doc.text(`Período: ${filters.startDate ?? "início"} até ${filters.endDate ?? "agora"}`);
  doc.text(`Tipo de evento: ${filters.eventType ?? "todos"}`);
  doc.moveDown(0.5);
  doc.text(`Registros: ${stats.totalRecords}`);
  doc.text(`Chuva média (mm): ${stats.avgRain}`);
  doc.text(`Ocorrências de alto risco: ${stats.highRiskRecords}`);
  doc.moveDown();

  doc.fontSize(12).text("Histórico recente", { underline: true });
  doc.moveDown(0.5);

  const limitedRows = rows.slice(0, 120);
  for (const row of limitedRows) {
    const line = `${dayjs(row.observedAt).format("DD/MM HH:mm")} | KM ${row.kmMarker ?? "-"} | ${
      row.pointName ?? "Sem ponto"
    } | Chuva: ${row.precipitationMm} mm | Risco: ${row.riskLevel}`;
    doc.fontSize(9).text(line);
  }

  doc.end();

  await new Promise<void>((resolve) => doc.on("end", () => resolve()));

  return Buffer.concat(chunks);
}

export async function generateReportExcel(filters: ReportFilters): Promise<Buffer> {
  const { rows, stats } = await buildReportData(filters);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Relatório Climático");

  worksheet.columns = [
    { header: "Data/Hora", key: "observedAt", width: 20 },
    { header: "Ponto", key: "pointName", width: 30 },
    { header: "KM", key: "kmMarker", width: 12 },
    { header: "Temperatura (°C)", key: "temperatureC", width: 18 },
    { header: "Umidade (%)", key: "humidity", width: 12 },
    { header: "Precipitação (mm)", key: "precipitationMm", width: 18 },
    { header: "Vento (km/h)", key: "windKmh", width: 14 },
    { header: "Visibilidade (km)", key: "visibilityKm", width: 16 },
    { header: "Condição", key: "condition", width: 20 },
    { header: "Risco", key: "riskLevel", width: 12 },
    { header: "Resumo insight", key: "summary", width: 60 }
  ];

  worksheet.addRows(
    rows.map((row: ObservationHistoryRow) => ({
      observedAt: dayjs(row.observedAt).format("DD/MM/YYYY HH:mm"),
      pointName: row.pointName ?? "Sem ponto",
      kmMarker: row.kmMarker ?? "-",
      temperatureC: row.temperatureC,
      humidity: row.humidity,
      precipitationMm: row.precipitationMm,
      windKmh: row.windKmh,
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
    { metric: "Chuva média (mm)", value: stats.avgRain },
    { metric: "Ocorrências alto risco", value: stats.highRiskRecords }
  ]);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
