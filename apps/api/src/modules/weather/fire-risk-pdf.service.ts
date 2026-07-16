import PDFDocument from "pdfkit";
import dayjs from "dayjs";
import fs from "node:fs";
import path from "node:path";
import type { FireRiskCorridorMapResponse, FireRiskCorridorSegment } from "@nro-weather/shared";

type FireRiskCorridorPdfInput = {
  map: FireRiskCorridorMapResponse;
  segmentId?: string | null;
};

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

function formatDateTime(value: string | Date = new Date()): string {
  return dayjs(value).format("DD/MM/YYYY HH:mm");
}

function formatHighwayLabel(highwayCode: FireRiskCorridorSegment["highwayCode"]) {
  if (highwayCode === "BR364") {
    return "BR-364";
  }
  if (highwayCode === "BR070") {
    return "BR-070";
  }
  return "BR-163";
}

function formatBufferDistance(bufferKm: number) {
  if (bufferKm < 1) {
    return `${Math.round(bufferKm * 1000)} m`;
  }

  return `${bufferKm.toFixed(1)} km`;
}

function formatNumber(value: number | null | undefined, digits = 1) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "-";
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
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(8.5).text(label, x, y, { width });
  doc.fillColor(COLORS.text).font("Helvetica").fontSize(9).text(value, x, y + 11, { width });
}

function riskColors(riskLevel: FireRiskCorridorSegment["riskLevel"]) {
  if (riskLevel === "EXTREMO") {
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

function ensurePageSpace(doc: PDFKit.PDFDocument, requiredHeight: number, margin: number) {
  const limit = doc.page.height - margin - 18;
  if (doc.y + requiredHeight > limit) {
    doc.addPage();
    doc.y = margin;
  }
}

function resolveSelectedSegment(input: FireRiskCorridorPdfInput) {
  const selected = input.segmentId
    ? input.map.segments.find((segment) => segment.id === input.segmentId)
    : null;

  if (selected) {
    return selected;
  }

  return [...input.map.segments].sort((a, b) => {
    if (b.fireRiskIndex !== a.fireRiskIndex) {
      return b.fireRiskIndex - a.fireRiskIndex;
    }
    return b.droughtIndex - a.droughtIndex;
  })[0] ?? null;
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  map: FireRiskCorridorMapResponse,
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
    .text(
      `Boletim de Risco de Queimadas | Gerado em ${formatDateTime()} | Janela ${map.lookbackDays} dias | Faixa ${formatBufferDistance(map.bufferKm)}`,
      pageMargin + 14,
      pageMargin + 88,
      {
        width: contentWidth - 28,
        align: "center"
      }
    );

  doc
    .font("Helvetica")
    .fillColor("white")
    .fontSize(8.5)
    .text("Indice operacional NRO para apoio a priorizacao de trechos", pageMargin + 14, pageMargin + 102, {
      width: contentWidth - 28,
      align: "center"
    });

  doc.y = pageMargin + headerHeight + 12;
}

function drawSegmentSummary(
  doc: PDFKit.PDFDocument,
  segment: FireRiskCorridorSegment,
  pageMargin: number,
  contentWidth: number
) {
  drawSectionTitle(doc, "Trecho avaliado", pageMargin);

  const risk = riskColors(segment.riskLevel);
  const boxHeight = 94;
  ensurePageSpace(doc, boxHeight + 8, pageMargin);
  const boxY = doc.y;

  doc.roundedRect(pageMargin, boxY, contentWidth, boxHeight, 6).fill(COLORS.panel);
  doc.roundedRect(pageMargin + 10, boxY + 12, 118, 24, 12).fill(risk.bg);
  doc
    .fillColor(risk.text)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text(segment.riskLevel, pageMargin + 20, boxY + 19, { width: 98, align: "center" });

  const colWidth = (contentWidth - 156) / 3;
  drawLabelValue(doc, "Trecho", segment.name, pageMargin + 142, boxY + 12, colWidth);
  drawLabelValue(
    doc,
    "Rodovia / KM",
    `${formatHighwayLabel(segment.highwayCode)} | ${segment.kmStart.toFixed(1)} ao ${segment.kmEnd.toFixed(1)}`,
    pageMargin + 142 + colWidth,
    boxY + 12,
    colWidth
  );
  drawLabelValue(
    doc,
    "Faixa",
    `${formatBufferDistance(segment.bufferKm)} em ambos os lados do eixo`,
    pageMargin + 142 + colWidth * 2,
    boxY + 12,
    colWidth
  );
  drawLabelValue(doc, "Indice de incendio", formatNumber(segment.fireRiskIndex, 0), pageMargin + 10, boxY + 52, colWidth);
  drawLabelValue(doc, "Indice de seca", formatNumber(segment.droughtIndex, 0), pageMargin + 142, boxY + 52, colWidth);
  drawLabelValue(
    doc,
    "Classificacao",
    segment.riskLevel,
    pageMargin + 142 + colWidth,
    boxY + 52,
    colWidth
  );

  doc.y = boxY + boxHeight + 4;
}

function drawDominantPoint(
  doc: PDFKit.PDFDocument,
  segment: FireRiskCorridorSegment,
  pageMargin: number,
  contentWidth: number
) {
  drawSectionTitle(doc, "Ponto dominante", pageMargin);

  const point = segment.dominantPoint;
  if (!point) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(9).text("Sem ponto meteorologico associado ao trecho.");
    return;
  }

  const summaryWidth = contentWidth - 20;
  doc.font("Helvetica").fontSize(8.8);
  const summaryHeight = doc.heightOfString(point.summary, { width: summaryWidth });
  const boxHeight = Math.max(118, 86 + summaryHeight);
  ensurePageSpace(doc, boxHeight + 8, pageMargin);
  const boxY = doc.y;

  doc.roundedRect(pageMargin, boxY, contentWidth, boxHeight, 6).fill("#FFF8F1");
  const colWidth = (contentWidth - 26) / 3;

  drawLabelValue(doc, "Ponto", point.pointName, pageMargin + 10, boxY + 10, colWidth);
  drawLabelValue(doc, "KM", point.kmMarker.toFixed(1), pageMargin + 13 + colWidth, boxY + 10, colWidth);
  drawLabelValue(doc, "Atualizado em", formatDateTime(point.observedAt), pageMargin + 16 + colWidth * 2, boxY + 10, colWidth);
  drawLabelValue(doc, "Dias sem chuva", `${point.daysWithoutRain} dia(s)`, pageMargin + 10, boxY + 42, colWidth);
  drawLabelValue(
    doc,
    "Umidade do solo",
    point.soilMoisturePct === null ? "-" : `${point.soilMoisturePct.toFixed(1)}%`,
    pageMargin + 13 + colWidth,
    boxY + 42,
    colWidth
  );
  drawLabelValue(
    doc,
    "Indices",
    `Incendio ${point.fireRiskIndex.toFixed(0)} | Seca ${point.droughtIndex.toFixed(0)}`,
    pageMargin + 16 + colWidth * 2,
    boxY + 42,
    colWidth
  );

  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(8.5).text("Leitura operacional", pageMargin + 10, boxY + 76);
  doc
    .fillColor(COLORS.text)
    .font("Helvetica")
    .fontSize(8.8)
    .text(point.summary, pageMargin + 10, boxY + 90, { width: summaryWidth });

  doc.y = boxY + boxHeight + 4;
}

function drawSegmentsTable(
  doc: PDFKit.PDFDocument,
  segments: FireRiskCorridorSegment[],
  pageMargin: number,
  contentWidth: number
) {
  drawSectionTitle(doc, "Resumo dos segmentos", pageMargin);

  const columns = [
    { label: "Trecho", width: 170 },
    { label: "Rodovia", width: 62 },
    { label: "KM", width: 88 },
    { label: "Risco", width: 70 },
    { label: "Inc.", width: 46 },
    { label: "Seca", width: 46 }
  ];
  const rowHeight = 20;

  const drawHeader = () => {
    const headerY = doc.y;
    doc.roundedRect(pageMargin, headerY, contentWidth, rowHeight, 4).fill(COLORS.panelStrong);
    let currentX = pageMargin + 6;
    for (const column of columns) {
      doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(8).text(column.label, currentX, headerY + 6, {
        width: column.width - 4
      });
      currentX += column.width;
    }
    doc.y = headerY + rowHeight + 1;
  };

  drawHeader();

  segments.forEach((segment, index) => {
    ensurePageSpace(doc, rowHeight + 6, pageMargin);
    if (doc.y === pageMargin) {
      drawHeader();
    }

    const rowY = doc.y;
    if (index % 2 === 0) {
      doc.rect(pageMargin, rowY, contentWidth, rowHeight).fill(COLORS.rowAlt);
    }

    const values = [
      segment.name,
      formatHighwayLabel(segment.highwayCode),
      `${segment.kmStart.toFixed(1)}-${segment.kmEnd.toFixed(1)}`,
      segment.riskLevel,
      segment.fireRiskIndex.toFixed(0),
      segment.droughtIndex.toFixed(0)
    ];

    let currentX = pageMargin + 6;
    values.forEach((value, valueIndex) => {
      doc.fillColor(COLORS.text).font("Helvetica").fontSize(8.3).text(value, currentX, rowY + 6, {
        width: columns[valueIndex].width - 4
      });
      currentX += columns[valueIndex].width;
    });

    doc
      .moveTo(pageMargin, rowY + rowHeight)
      .lineTo(pageMargin + contentWidth, rowY + rowHeight)
      .lineWidth(0.5)
      .strokeColor(COLORS.border)
      .stroke();
    doc.y = rowY + rowHeight;
  });
}

function drawSources(
  doc: PDFKit.PDFDocument,
  map: FireRiskCorridorMapResponse,
  pageMargin: number,
  contentWidth: number
) {
  drawSectionTitle(doc, "Fontes e metodo", pageMargin);
  ensurePageSpace(doc, 96, pageMargin);

  doc.fillColor(COLORS.text).font("Helvetica").fontSize(8.8).text(map.source, { width: contentWidth });
  doc.moveDown(0.4);
  doc
    .fillColor(COLORS.muted)
    .font("Helvetica")
    .fontSize(8.2)
    .text(
      `O corredor e gerado com ST_Buffer sobre o eixo rodoviario. A faixa exibida neste boletim e de ${formatBufferDistance(
        map.bufferKm
      )} em ambos os lados do eixo.`,
      { width: contentWidth }
    );
  doc.moveDown(0.5);

  for (const reference of map.references) {
    ensurePageSpace(doc, 22, pageMargin);
    doc.fillColor(COLORS.navy).font("Helvetica-Bold").fontSize(8.3).text(reference.name, { width: contentWidth });
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.8).text(reference.url, { width: contentWidth });
  }
}

export async function generateFireRiskCorridorPdf(input: FireRiskCorridorPdfInput): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const pageMargin = 32;
  const doc = new PDFDocument({ margin: pageMargin, size: "A4" });
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  const contentWidth = doc.page.width - pageMargin * 2;
  const selectedSegment = resolveSelectedSegment(input);

  drawHeader(doc, input.map, pageMargin, contentWidth);

  if (!selectedSegment) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(10).text("Nenhum segmento disponivel para emissao do boletim.");
  } else {
    drawSegmentSummary(doc, selectedSegment, pageMargin, contentWidth);
    drawDominantPoint(doc, selectedSegment, pageMargin, contentWidth);
  }

  drawSegmentsTable(doc, input.map.segments, pageMargin, contentWidth);
  drawSources(doc, input.map, pageMargin, contentWidth);

  doc.moveDown(0.6);
  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text("Copyright Equipe de Eficiencia Operacional NRO, by Willian Gregorio.", {
      align: "center"
    });

  doc.end();
  await new Promise<void>((resolve) => doc.on("end", () => resolve()));
  return Buffer.concat(chunks);
}
