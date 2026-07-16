import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import dayjs from "dayjs";
import fs from "node:fs";
import path from "node:path";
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

const COLORS = {
  navy: "#283272",
  blue: "#2F509F",
  text: "#1E2C5A",
  muted: "#5E6C94",
  border: "#D8E1F2",
  panel: "#F5F8FF",
  panelStrong: "#EEF4FF",
  rowAlt: "#FAFCFF",
  riskLowBg: "#DDF7E8",
  riskLowText: "#1F7B4D",
  riskModerateBg: "#FFF2D6",
  riskModerateText: "#9E6A00",
  riskHighBg: "#FFE4D6",
  riskHighText: "#9B3E00",
  riskCriticalBg: "#FFE0E0",
  riskCriticalText: "#9A1F1F"
} as const;

function formatDateTime(value: string): string {
  return dayjs(value).format("DD/MM/YYYY HH:mm");
}

function formatDate(value?: string): string {
  return value ? dayjs(value).format("DD/MM/YYYY") : "-";
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function formatNumber(value: unknown, digits = 1): string {
  const numberValue = toFiniteNumber(value);
  return numberValue === null ? "-" : numberValue.toFixed(digits);
}

function formatFilterSummary(filters: ReportFilters): string {
  const period = `${filters.startDate ? formatDate(filters.startDate) : "inicio"} ate ${
    filters.endDate ? formatDate(filters.endDate) : "agora"
  }`;
  const eventType = filters.eventType ?? "todos";
  const segment = filters.segmentId ?? "todos";
  return `Periodo: ${period} | Evento: ${eventType} | Trecho: ${segment}`;
}

function resolveAssetPath(fileNames: string[]) {
  const candidates = [
    ...fileNames.map((fileName) => path.resolve(process.cwd(), "src/assets", fileName)),
    ...fileNames.map((fileName) => path.resolve(process.cwd(), "apps/api/src/assets", fileName)),
    ...fileNames.map((fileName) => path.resolve(__dirname, "../../assets", fileName)),
    ...fileNames.map((fileName) => path.resolve(__dirname, "../../../src/assets", fileName))
  ];

  for (const assetPath of candidates) {
    if (fs.existsSync(assetPath)) {
      return assetPath;
    }
  }

  return null;
}

function resolveLogoPath() {
  return resolveAssetPath(["logo-nova-rota.png", "logo-nova-rota-white.png", "logo-nova-rota-alt.png"]);
}

function resolveNroWeatherLogoPath() {
  return resolveAssetPath(["logo-nro-weather-ia.png", "logo-nro-weather.png"]);
}

function drawLogoInCard(
  doc: PDFKit.PDFDocument,
  logoPath: string | null,
  x: number,
  y: number,
  width: number,
  height: number,
  fallbackText: string,
  fallbackFontSize: number
) {
  doc.roundedRect(x, y, width, height, 6).fill("white");

  if (!logoPath) {
    doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(fallbackFontSize).text(fallbackText, x + 10, y + height / 2 - 8, {
      width: width - 20,
      align: "center"
    });
    return;
  }

  try {
    const imagePaddingX = 10;
    const imagePaddingY = 8;
    doc.image(logoPath, x + imagePaddingX, y + imagePaddingY, {
      fit: [width - imagePaddingX * 2, height - imagePaddingY * 2],
      align: "center",
      valign: "center"
    });
  } catch {
    doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(fallbackFontSize).text(fallbackText, x + 10, y + height / 2 - 8, {
      width: width - 20,
      align: "center"
    });
  }
}

function drawSectionTitle(doc: PDFKit.PDFDocument, title: string, pageMargin: number) {
  doc.moveDown(0.8);
  doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(12).text(title);
  const underlineY = doc.y + 2;
  doc
    .moveTo(pageMargin, underlineY)
    .lineTo(doc.page.width - pageMargin, underlineY)
    .lineWidth(1)
    .strokeColor(COLORS.border)
    .stroke();
  doc.moveDown(0.5);
}

function drawLabelValue(
  doc: PDFKit.PDFDocument,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number
) {
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(9).text(label, x, y, { width });
  doc.fillColor(COLORS.text).font("Helvetica").fontSize(9).text(value, x, y + 11, { width });
}

function riskColors(riskLevel: string | null | undefined) {
  if (riskLevel === "CRITICO") {
    return { bg: COLORS.riskCriticalBg, text: COLORS.riskCriticalText };
  }
  if (riskLevel === "ALTO") {
    return { bg: COLORS.riskHighBg, text: COLORS.riskHighText };
  }
  if (riskLevel === "MODERADO") {
    return { bg: COLORS.riskModerateBg, text: COLORS.riskModerateText };
  }
  return { bg: COLORS.riskLowBg, text: COLORS.riskLowText };
}

function ensurePageSpace(doc: PDFKit.PDFDocument, requiredHeight: number, margin: number): boolean {
  const limit = doc.page.height - margin - 18;
  if (doc.y + requiredHeight > limit) {
    doc.addPage();
    doc.y = margin;
    return true;
  }
  return false;
}

function truncateText(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, Math.max(0, maxLength - 3))}...` : value;
}

function drawMetricCard(
  doc: PDFKit.PDFDocument,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  doc.roundedRect(x, y, width, height, 6).fill(COLORS.panel);
  doc.fillColor(COLORS.muted).font("Helvetica-Bold").fontSize(7.5).text(label.toUpperCase(), x + 8, y + 8, {
    width: width - 16
  });
  doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(15).text(value, x + 8, y + 22, {
    width: width - 16
  });
}

function drawReportHeader(
  doc: PDFKit.PDFDocument,
  filters: ReportFilters,
  stats: { totalRecords: number },
  generatedAt: string,
  pageMargin: number,
  contentWidth: number
) {
  const headerHeight = 116;
  const logoPath = resolveLogoPath();
  const nroWeatherLogoPath = resolveNroWeatherLogoPath();

  doc.roundedRect(pageMargin, pageMargin, contentWidth, headerHeight, 8).fill(COLORS.blue);

  const topCardY = pageMargin + 10;
  const topCardHeight = 68;
  const leftCardX = pageMargin + 12;
  const leftCardWidth = 188;
  const rightCardX = leftCardX + leftCardWidth + 10;
  const rightCardWidth = contentWidth - (rightCardX - pageMargin) - 12;

  drawLogoInCard(doc, logoPath, leftCardX, topCardY, leftCardWidth, topCardHeight, "Nova Rota do Oeste", 12);
  drawLogoInCard(doc, nroWeatherLogoPath, rightCardX, topCardY, rightCardWidth, topCardHeight, "NRO Weather IA", 17);

  doc
    .font("Helvetica")
    .fillColor("white")
    .fontSize(9.5)
    .text(`Relatorio Climatico | Gerado em ${generatedAt} | Registros ${stats.totalRecords}`, pageMargin + 14, pageMargin + 88, {
      width: contentWidth - 28,
      align: "center"
    });

  doc
    .font("Helvetica")
    .fillColor("white")
    .fontSize(8.5)
    .text(formatFilterSummary(filters), pageMargin + 14, pageMargin + 102, {
      width: contentWidth - 28,
      align: "center"
    });

  doc.y = pageMargin + headerHeight + 12;
}

function drawFilterPanel(
  doc: PDFKit.PDFDocument,
  filters: ReportFilters,
  pageMargin: number,
  contentWidth: number
) {
  const panelHeight = 52;
  const panelY = doc.y;
  const columnWidth = (contentWidth - 30) / 3;

  doc.roundedRect(pageMargin, panelY, contentWidth, panelHeight, 6).fill(COLORS.panel);
  drawLabelValue(
    doc,
    "Periodo",
    `${filters.startDate ? formatDate(filters.startDate) : "inicio"} ate ${filters.endDate ? formatDate(filters.endDate) : "agora"}`,
    pageMargin + 10,
    panelY + 9,
    columnWidth
  );
  drawLabelValue(doc, "Evento", filters.eventType ?? "Todos", pageMargin + 20 + columnWidth, panelY + 9, columnWidth);
  drawLabelValue(doc, "Trecho", filters.segmentId ?? "Todos", pageMargin + 30 + columnWidth * 2, panelY + 9, columnWidth);

  doc.y = panelY + panelHeight + 2;
}

function drawReportTable(
  doc: PDFKit.PDFDocument,
  rows: ReportRow[],
  pageMargin: number,
  contentWidth: number
) {
  type Column = { label: string; width: number; align: "left" | "right" | "center" };
  const columns: Column[] = [
    { label: "Data", width: 64, align: "left" },
    { label: "Ponto", width: 98, align: "left" },
    { label: "KM", width: 35, align: "right" },
    { label: "Temp", width: 38, align: "right" },
    { label: "Chuva", width: 44, align: "right" },
    { label: "Vento", width: 48, align: "right" },
    { label: "Rajada", width: 48, align: "right" },
    { label: "Radiac.", width: 51, align: "right" },
    { label: "Solo", width: 48, align: "right" },
    { label: "Risco", width: 57, align: "center" }
  ];
  const headerHeight = 20;
  const rowHeight = 22;

  const drawHeader = () => {
    const headerY = doc.y;
    doc.roundedRect(pageMargin, headerY, contentWidth, headerHeight, 4).fill(COLORS.panelStrong);
    let currentX = pageMargin + 5;
    for (const column of columns) {
      doc
        .fillColor(COLORS.navy)
        .font("Helvetica-Bold")
        .fontSize(7.6)
        .text(column.label, currentX, headerY + 6, { width: column.width - 4, align: column.align });
      currentX += column.width;
    }
    doc.y = headerY + headerHeight + 1;
  };

  if (!rows.length) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(9).text("Sem registros para os filtros selecionados.");
    return;
  }

  drawHeader();

  rows.forEach((row, index) => {
    if (ensurePageSpace(doc, rowHeight + 3, pageMargin)) {
      drawHeader();
    }

    const historical = row.historicalClimate;
    const wind = historical?.windKmh ?? row.windKmh;
    const gust = historical?.windGustKmh ?? historical?.windGust10mMaxKmh;
    const radiation = historical?.shortwaveRadiationWm2 ?? historical?.shortwaveRadiationSumMjM2;
    const soil = historical?.soilTemperature0To7Cm ?? historical?.soilTemperature0To7CmMean;
    const temperature = historical?.temperatureC ?? row.temperatureC;
    const riskLevel = row.riskLevel ?? "-";
    const values = [
      dayjs(row.observedAt).format("DD/MM HH:mm"),
      truncateText(row.pointName ?? "-", 29),
      formatNumber(row.kmMarker, 1),
      formatNumber(temperature, 1),
      formatNumber(row.precipitationMm, 1),
      formatNumber(wind, 1),
      formatNumber(gust, 1),
      formatNumber(radiation, 1),
      formatNumber(soil, 1),
      riskLevel
    ];

    const rowY = doc.y;
    if (index % 2 === 0) {
      doc.rect(pageMargin, rowY, contentWidth, rowHeight).fill(COLORS.rowAlt);
    }

    let currentX = pageMargin + 5;
    values.forEach((value, valueIndex) => {
      const column = columns[valueIndex];
      if (valueIndex === columns.length - 1) {
        const risk = riskColors(riskLevel);
        doc.roundedRect(currentX + 3, rowY + 5, column.width - 8, 13, 6.5).fill(risk.bg);
        doc
          .fillColor(risk.text)
          .font("Helvetica-Bold")
          .fontSize(6.2)
          .text(truncateText(value, 9), currentX + 5, rowY + 8, { width: column.width - 12, align: "center" });
      } else {
        doc
          .fillColor(COLORS.text)
          .font("Helvetica")
          .fontSize(7.3)
          .text(value, currentX, rowY + 7, { width: column.width - 4, align: column.align });
      }
      currentX += column.width;
    });

    doc
      .moveTo(pageMargin, rowY + rowHeight)
      .lineTo(pageMargin + contentWidth, rowY + rowHeight)
      .lineWidth(0.4)
      .strokeColor(COLORS.border)
      .stroke();
    doc.y = rowY + rowHeight;
  });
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
  const generatedAt = dayjs().format("DD/MM/YYYY HH:mm");
  const pageMargin = 32;

  const doc = new PDFDocument({ margin: pageMargin, size: "A4", bufferPages: true });
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  const contentWidth = doc.page.width - pageMargin * 2;

  drawReportHeader(doc, filters, stats, generatedAt, pageMargin, contentWidth);
  drawFilterPanel(doc, filters, pageMargin, contentWidth);

  const metricGap = 8;
  const metricHeight = 52;
  const metricWidth = (contentWidth - metricGap * 3) / 4;
  const metricY = doc.y + 8;
  drawMetricCard(doc, "Registros", String(stats.totalRecords), pageMargin, metricY, metricWidth, metricHeight);
  drawMetricCard(
    doc,
    "Chuva media",
    `${formatNumber(stats.avgRain, 1)} mm`,
    pageMargin + metricWidth + metricGap,
    metricY,
    metricWidth,
    metricHeight
  );
  drawMetricCard(
    doc,
    "Vento medio",
    `${formatNumber(stats.avgWind, 1)} km/h`,
    pageMargin + (metricWidth + metricGap) * 2,
    metricY,
    metricWidth,
    metricHeight
  );
  drawMetricCard(
    doc,
    "Alto risco",
    String(stats.highRiskRecords),
    pageMargin + (metricWidth + metricGap) * 3,
    metricY,
    metricWidth,
    metricHeight
  );
  doc.y = metricY + metricHeight;

  drawSectionTitle(doc, "Historico do periodo", pageMargin);

  const limitedRows = rows.slice(0, 120);
  const recordsLabel =
    rows.length > limitedRows.length
      ? `Exibindo ${limitedRows.length} de ${rows.length} registros no PDF. Exportacao completa disponivel em Excel.`
      : `Exibindo ${limitedRows.length} registros no PDF.`;
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8.5).text(recordsLabel, {
    width: contentWidth
  });
  doc.moveDown(0.5);
  drawReportTable(doc, limitedRows, pageMargin, contentWidth);

  const pageRange = doc.bufferedPageRange();
  for (let index = 0; index < pageRange.count; index += 1) {
    doc.switchToPage(index);
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text("Copyright Equipe de Eficiencia Operacional NRO, by Willian Gregorio.", doc.page.margins.left, doc.page.height - 34, {
        width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        align: "center"
      });
    doc
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(
        `NRO Weather IA | Pagina ${index + 1} de ${pageRange.count}`,
        doc.page.margins.left,
        doc.page.height - 22,
        {
          width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
          align: "right"
        }
      );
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
      observedAt: formatDateTime(row.observedAt),
      pointName: row.pointName ?? "Sem ponto",
      kmMarker: row.kmMarker ?? null,
      temperatureC: row.historicalClimate?.temperatureC ?? row.temperatureC,
      humidity: row.humidity,
      precipitationMm: row.precipitationMm,
      windKmh: row.historicalClimate?.windKmh ?? row.windKmh,
      windGustKmh: row.historicalClimate?.windGustKmh ?? row.historicalClimate?.windGust10mMaxKmh ?? null,
      shortwaveRadiationWm2:
        row.historicalClimate?.shortwaveRadiationWm2 ?? row.historicalClimate?.shortwaveRadiationSumMjM2 ?? null,
      directRadiationWm2: row.historicalClimate?.directRadiationWm2 ?? null,
      diffuseRadiationWm2: row.historicalClimate?.diffuseRadiationWm2 ?? null,
      dniWm2: row.historicalClimate?.directNormalIrradianceWm2 ?? null,
      soil0To7Cm:
        row.historicalClimate?.soilTemperature0To7Cm ?? row.historicalClimate?.soilTemperature0To7CmMean ?? null,
      soil7To28Cm:
        row.historicalClimate?.soilTemperature7To28Cm ?? row.historicalClimate?.soilTemperature7To28CmMean ?? null,
      soil28To100Cm:
        row.historicalClimate?.soilTemperature28To100Cm ?? row.historicalClimate?.soilTemperature28To100CmMean ?? null,
      soil100To255Cm:
        row.historicalClimate?.soilTemperature100To255Cm ?? row.historicalClimate?.soilTemperature100To255CmMean ?? null,
      visibilityKm: row.visibilityKm,
      condition: row.condition,
      riskLevel: row.riskLevel,
      summary: row.insight?.summary ?? ""
    }))
  );

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FF1E3A8A" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8EEF9" }
  };
  headerRow.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  headerRow.height = 24;

  worksheet.autoFilter = {
    from: "A1",
    to: "T1"
  };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  const decimalColumns = [
    "D",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "Q"
  ];
  for (const column of decimalColumns) {
    worksheet.getColumn(column).numFmt = "0.00";
  }
  worksheet.getColumn("C").numFmt = "0.00";
  worksheet.getColumn("E").numFmt = "0";

  for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex += 1) {
    worksheet.getCell(`A${rowIndex}`).alignment = { horizontal: "center", vertical: "top" };
    worksheet.getCell(`B${rowIndex}`).alignment = { horizontal: "left", vertical: "top" };
    worksheet.getCell(`C${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`D${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`E${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`F${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`G${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`H${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`I${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`J${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`K${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`L${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`M${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`N${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`O${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`P${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`Q${rowIndex}`).alignment = { horizontal: "right", vertical: "top" };
    worksheet.getCell(`R${rowIndex}`).alignment = { horizontal: "left", vertical: "top" };
    worksheet.getCell(`S${rowIndex}`).alignment = { horizontal: "center", vertical: "top" };
    worksheet.getCell(`T${rowIndex}`).alignment = { horizontal: "left", vertical: "top", wrapText: true };
  }

  const summarySheet = workbook.addWorksheet("Indicadores");
  summarySheet.columns = [
    { header: "Indicador", key: "metric", width: 32 },
    { header: "Valor", key: "value", width: 80 }
  ];
  summarySheet.addRows([
    { metric: "Gerado em", value: dayjs().format("DD/MM/YYYY HH:mm") },
    { metric: "Filtros aplicados", value: formatFilterSummary(filters) },
    { metric: "Total de registros", value: stats.totalRecords },
    { metric: "Chuva media (mm)", value: stats.avgRain },
    { metric: "Vento medio (km/h)", value: stats.avgWind },
    { metric: "Ocorrencias alto risco", value: stats.highRiskRecords }
  ]);

  const summaryHeader = summarySheet.getRow(1);
  summaryHeader.font = { bold: true, color: { argb: "FF1E3A8A" } };
  summaryHeader.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8EEF9" }
  };
  summarySheet.getColumn("B").alignment = { horizontal: "left", vertical: "top", wrapText: true };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
