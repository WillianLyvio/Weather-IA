import PDFDocument from "pdfkit";
import dayjs from "dayjs";
import fs from "node:fs";
import path from "node:path";
import type { RoadAxisReference, WeatherPointResponse } from "@nro-weather/shared";

type WeatherPointPdfInput = {
  lat: number;
  lon: number;
  weather: WeatherPointResponse;
  pointName?: string | null;
  kmMarker?: number | null;
  roadReference?: RoadAxisReference;
};

const COLORS = {
  navy: "#283272",
  blue: "#2F509F",
  text: "#1E2C5A",
  muted: "#5E6C94",
  border: "#D8E1F2",
  panel: "#F5F8FF",
  panelStrong: "#EEF4FF",
  riskLowBg: "#DDF7E8",
  riskLowText: "#1F7B4D",
  riskModerateBg: "#FFF2D6",
  riskModerateText: "#9E6A00",
  riskHighBg: "#FFE4D6",
  riskHighText: "#9B3E00",
  riskCriticalBg: "#FFE0E0",
  riskCriticalText: "#9A1F1F"
} as const;

function formatDateTime(date: string) {
  return dayjs(date).format("DD/MM/YYYY HH:mm");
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
    const maxWidth = width - imagePaddingX * 2;
    const maxHeight = height - imagePaddingY * 2;
    doc.image(logoPath, x + imagePaddingX, y + imagePaddingY, {
      fit: [maxWidth, maxHeight],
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

function riskColors(riskLevel: WeatherPointResponse["insight"]["riskLevel"]) {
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

function ensurePageSpace(doc: PDFKit.PDFDocument, requiredHeight: number, margin: number) {
  const limit = doc.page.height - margin;
  if (doc.y + requiredHeight > limit) {
    doc.addPage();
    doc.y = margin;
  }
}

function drawHourlyTable(
  doc: PDFKit.PDFDocument,
  hours: WeatherPointResponse["hourlyForecast"],
  margin: number,
  contentWidth: number
) {
  const limitedHours = hours.slice(0, 12);
  const columns = [
    { label: "Horario", width: 88 },
    { label: "Temp C", width: 58 },
    { label: "Chuva mm", width: 64 },
    { label: "Chance %", width: 62 },
    { label: "Umidade %", width: 66 },
    { label: "Vento km/h", width: 72 }
  ];
  const rowHeight = 18;

  const drawHeader = () => {
    const headerY = doc.y;
    doc.roundedRect(margin, headerY, contentWidth, rowHeight, 4).fill(COLORS.panelStrong);
    let currentX = margin + 6;
    for (const column of columns) {
      doc
        .fillColor(COLORS.navy)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(column.label, currentX, headerY + 5, { width: column.width - 4, align: "left" });
      currentX += column.width;
    }
    doc.y = headerY + rowHeight + 1;
  };

  if (!limitedHours.length) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(9).text("Sem previsao horaria disponivel.");
    return;
  }

  drawHeader();

  limitedHours.forEach((hour, index) => {
    ensurePageSpace(doc, rowHeight + 4, margin);
    if (doc.y === margin) {
      drawHeader();
    }

    const rowY = doc.y;
    if (index % 2 === 0) {
      doc.rect(margin, rowY, contentWidth, rowHeight).fill("#FAFCFF");
    }

    const values = [
      dayjs(hour.timestamp).format("DD/MM HH:mm"),
      hour.temperatureC.toFixed(1),
      hour.precipitationMm.toFixed(1),
      String(hour.rainProbabilityPct),
      String(hour.humidity),
      hour.windKmh.toFixed(1)
    ];

    let currentX = margin + 6;
    values.forEach((value, valueIndex) => {
      doc
        .fillColor(COLORS.text)
        .font("Helvetica")
        .fontSize(8.5)
        .text(value, currentX, rowY + 5, { width: columns[valueIndex].width - 4, align: "left" });
      currentX += columns[valueIndex].width;
    });

    doc
      .moveTo(margin, rowY + rowHeight)
      .lineTo(margin + contentWidth, rowY + rowHeight)
      .lineWidth(0.5)
      .strokeColor(COLORS.border)
      .stroke();
    doc.y = rowY + rowHeight;
  });
}

export async function generateWeatherPointPdf(input: WeatherPointPdfInput): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const pageMargin = 32;
  const doc = new PDFDocument({ margin: pageMargin, size: "A4" });
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - pageMargin * 2;
  const logoPath = resolveLogoPath();
  const nroWeatherLogoPath = resolveNroWeatherLogoPath();
  const headerHeight = 116;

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
    .text(`Boletim Meteorologico do Ponto | Gerado em ${dayjs().format("DD/MM/YYYY HH:mm")} | Fonte ${input.weather.source}`, pageMargin + 14, pageMargin + 88, {
      width: contentWidth - 28,
      align: "center"
    });

  if (input.weather.agent) {
    doc
      .font("Helvetica")
      .fillColor("white")
      .fontSize(8.5)
      .text(
        `Agente ${input.weather.agent.name} | Provedor ${input.weather.agent.selectedProvider}`,
        pageMargin + 14,
        pageMargin + 102,
        {
          width: contentWidth - 28,
          align: "center"
        }
      );
  }

  doc.y = pageMargin + headerHeight + 12;
  const referenceLabel = input.roadReference
    ? `${input.roadReference.kmDisplay} (${input.roadReference.highwayCode})`
    : `KM ${typeof input.kmMarker === "number" ? input.kmMarker.toFixed(3) : "-"}`;
  doc
    .font("Helvetica")
    .fillColor(COLORS.muted)
    .fontSize(8)
    .text(
      `Referencia: ${input.pointName ?? "Ponto nao identificado"} | Coordenadas: ${input.lat.toFixed(
        6
      )}, ${input.lon.toFixed(6)} | ${referenceLabel}${input.roadReference ? ` | Distancia ao eixo ${input.roadReference.distanceToAxisM.toFixed(1)} m` : ""}`,
      pageMargin + 2,
      doc.y,
      { width: contentWidth - 4 }
    );

  doc.y += 1;
  doc
    .moveTo(pageMargin, doc.y + 2)
    .lineTo(pageMargin + contentWidth, doc.y + 2)
    .lineWidth(0.8)
    .strokeColor(COLORS.border)
    .stroke();
  doc.y += 7;

  const infoPanelHeight = 58;
  doc.roundedRect(pageMargin, doc.y, contentWidth, infoPanelHeight, 6).fill(COLORS.panel);
  const infoY = doc.y + 8;
  const infoColWidth = (contentWidth - 20) / 2;
  drawLabelValue(doc, "Ponto de referencia", input.pointName ?? "Ponto nao identificado", pageMargin + 10, infoY, infoColWidth);
  drawLabelValue(
    doc,
    "KM / Coordenadas",
    `${referenceLabel} | ${input.lat.toFixed(6)}, ${input.lon.toFixed(6)}`,
    pageMargin + 12 + infoColWidth,
    infoY,
    infoColWidth
  );
  doc.y += infoPanelHeight + 4;

  drawSectionTitle(doc, "Condicao atual", pageMargin);
  const currentStartY = doc.y;
  const currentColWidth = (contentWidth - 24) / 3;
  drawLabelValue(doc, "Observacao", formatDateTime(input.weather.current.observedAt), pageMargin, currentStartY, currentColWidth);
  drawLabelValue(doc, "Condicao", input.weather.current.condition, pageMargin + currentColWidth + 12, currentStartY, currentColWidth);
  drawLabelValue(
    doc,
    "Temperatura / Umidade",
    `${input.weather.current.temperatureC.toFixed(1)} C | ${input.weather.current.humidity}%`,
    pageMargin + (currentColWidth + 12) * 2,
    currentStartY,
    currentColWidth
  );
  drawLabelValue(
    doc,
    "Chuva / Chance",
    `${input.weather.current.precipitationMm.toFixed(1)} mm | ${input.weather.current.rainProbabilityPct}%`,
    pageMargin,
    currentStartY + 28,
    currentColWidth
  );
  drawLabelValue(
    doc,
    "Vento",
    `${input.weather.current.windKmh.toFixed(1)} km/h`,
    pageMargin + currentColWidth + 12,
    currentStartY + 28,
    currentColWidth
  );
  drawLabelValue(
    doc,
    "Visibilidade",
    `${input.weather.current.visibilityKm.toFixed(1)} km`,
    pageMargin + (currentColWidth + 12) * 2,
    currentStartY + 28,
    currentColWidth
  );
  doc.y = currentStartY + 58;

  drawSectionTitle(doc, "Insight operacional", pageMargin);
  const risk = riskColors(input.weather.insight.riskLevel);
  const riskBadgeY = doc.y;
  doc.roundedRect(pageMargin, riskBadgeY, 112, 20, 10).fill(risk.bg);
  doc
    .fillColor(risk.text)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text(`Risco ${input.weather.insight.riskLevel}`, pageMargin + 10, riskBadgeY + 5, { width: 90, align: "center" });
  doc.y = riskBadgeY + 24;

  const insightWidth = contentWidth - 20;
  doc.font("Helvetica").fontSize(9);
  const summaryHeight = doc.heightOfString(input.weather.insight.summary, { width: insightWidth });
  const details = [
    `Chuva intensa: ${input.weather.insight.rainRisk}`,
    `Frio: ${input.weather.insight.coldRisk}`,
    `Alagamento: ${input.weather.insight.floodRisk}`,
    `Pista: ${input.weather.insight.trackCondition}`,
    `Visibilidade: ${input.weather.insight.visibilityRisk}`,
    `Janela sugerida: ${input.weather.insight.trafficWindowSuggestion}`
  ];
  doc.font("Helvetica").fontSize(8.7);
  const detailsHeight = details.reduce(
    (total, line) => total + doc.heightOfString(line, { width: insightWidth, lineGap: 1 }) + 1.5,
    0
  );
  const insightBoxHeight = Math.max(116, 24 + summaryHeight + 8 + detailsHeight + 8);
  ensurePageSpace(doc, insightBoxHeight + 6, pageMargin);
  const insightBoxY = doc.y;

  doc.roundedRect(pageMargin, insightBoxY, contentWidth, insightBoxHeight, 6).fill(COLORS.panel);
  let insightY = insightBoxY + 9;
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(9.5).text("Resumo da condicao", pageMargin + 10, insightY);
  insightY = doc.y + 3;

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(COLORS.text)
    .text(input.weather.insight.summary, pageMargin + 10, insightY, { width: insightWidth });
  insightY = doc.y + 5;

  doc.font("Helvetica").fontSize(8.7).fillColor(COLORS.muted);
  for (const line of details) {
    doc.text(line, pageMargin + 10, insightY, { width: insightWidth, lineGap: 1 });
    insightY = doc.y + 1.5;
  }
  doc.y = insightBoxY + insightBoxHeight + 2;

  drawSectionTitle(doc, "Previsao proximas horas", pageMargin);
  drawHourlyTable(doc, input.weather.hourlyForecast, pageMargin, contentWidth);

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
