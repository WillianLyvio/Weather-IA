import type { DroughtFireRiskMetrics, EnvironmentalRiskLevel } from "@nro-weather/shared";

export type DroughtFireRiskCalculationInput = {
  temperatureC: number;
  humidity: number;
  precipitationMm?: number;
  rainProbabilityPct?: number;
  windKmh: number;
  observedAt: string;
  shortwaveRadiationWm2?: number | null;
  vapourPressureDeficitKpa?: number | null;
  evapotranspirationMm?: number | null;
  et0FaoEvapotranspirationMm?: number | null;
  soilMoisture0To1Cm?: number | null;
  soilMoisture1To3Cm?: number | null;
  soilMoisture3To9Cm?: number | null;
  soilMoisture9To27Cm?: number | null;
  soilMoisture27To81Cm?: number | null;
  soilMoisture0To7Cm?: number | null;
  soilMoisture7To28Cm?: number | null;
  soilMoisture28To100Cm?: number | null;
  soilMoisture100To255Cm?: number | null;
  precipitationLast7DaysMm?: number;
  daysWithoutRain?: number;
};

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 2): number {
  return Number(value.toFixed(digits));
}

function toFiniteNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function scale(value: number, min: number, max: number): number {
  if (max === min) {
    return 0;
  }
  return clamp(((value - min) / (max - min)) * 100);
}

function normalizeSoilMoisturePct(value: number | null | undefined): number | null {
  const finite = toFiniteNumber(value);
  if (finite === null) {
    return null;
  }

  // Open-Meteo returns volumetric soil water as m3/m3. Values below 1.2 are
  // treated as a fraction and converted to percent for easier interpretation.
  return round(clamp(finite <= 1.2 ? finite * 100 : finite));
}

function pickSurfaceSoilMoisturePct(input: DroughtFireRiskCalculationInput): number | null {
  const candidates = [
    input.soilMoisture0To7Cm,
    input.soilMoisture0To1Cm,
    input.soilMoisture1To3Cm,
    input.soilMoisture3To9Cm,
    input.soilMoisture7To28Cm,
    input.soilMoisture9To27Cm,
    input.soilMoisture27To81Cm,
    input.soilMoisture28To100Cm,
    input.soilMoisture100To255Cm
  ];

  for (const candidate of candidates) {
    const normalized = normalizeSoilMoisturePct(candidate);
    if (normalized !== null) {
      return normalized;
    }
  }

  return null;
}

export function estimateVapourPressureDeficitKpa(temperatureC: number, humidity: number): number {
  const safeHumidity = clamp(humidity, 0, 100);
  const saturationVapourPressure = 0.6108 * Math.exp((17.27 * temperatureC) / (temperatureC + 237.3));
  return round(saturationVapourPressure * (1 - safeHumidity / 100));
}

export function classifyEnvironmentalRisk(index: number): EnvironmentalRiskLevel {
  if (index >= 75) {
    return "CRITICO";
  }
  if (index >= 50) {
    return "ALTO";
  }
  if (index >= 25) {
    return "MODERADO";
  }
  return "BAIXO";
}

export function calculateDroughtFireRisk(input: DroughtFireRiskCalculationInput): DroughtFireRiskMetrics {
  const precipitationMm = Math.max(0, input.precipitationMm ?? 0);
  const rainProbabilityPct = clamp(input.rainProbabilityPct ?? 0);
  const precipitationLast7DaysMm = round(Math.max(0, input.precipitationLast7DaysMm ?? precipitationMm));
  const daysWithoutRain = Math.max(0, Math.trunc(input.daysWithoutRain ?? (precipitationLast7DaysMm > 0 ? 0 : 7)));
  const soilMoisturePct = pickSurfaceSoilMoisturePct(input);
  const vapourPressureDeficitKpa = round(
    toFiniteNumber(input.vapourPressureDeficitKpa) ?? estimateVapourPressureDeficitKpa(input.temperatureC, input.humidity)
  );
  const et0FaoEvapotranspirationMm =
    toFiniteNumber(input.et0FaoEvapotranspirationMm) ?? toFiniteNumber(input.evapotranspirationMm);
  const shortwaveRadiationWm2 = toFiniteNumber(input.shortwaveRadiationWm2);

  const soilDrynessStress = soilMoisturePct === null ? 55 : scale(35 - soilMoisturePct, 0, 25);
  const rainDeficitStress = scale(35 - precipitationLast7DaysMm, 0, 35);
  const noRainStress = scale(daysWithoutRain, 0, 14);
  const vpdStress = scale(vapourPressureDeficitKpa, 0.4, 2.4);
  const et0Stress = et0FaoEvapotranspirationMm === null ? 45 : scale(et0FaoEvapotranspirationMm, 0.05, 0.55);

  const droughtIndex = round(
    soilDrynessStress * 0.3 +
      rainDeficitStress * 0.25 +
      noRainStress * 0.2 +
      vpdStress * 0.15 +
      et0Stress * 0.1
  );

  const temperatureStress = scale(input.temperatureC, 24, 40);
  const humidityStress = scale(70 - input.humidity, 0, 55);
  const windStress = scale(input.windKmh, 10, 45);
  const radiationStress = shortwaveRadiationWm2 === null ? 45 : scale(shortwaveRadiationWm2, 250, 850);
  const rainRelief = clamp(precipitationMm * 12 + (rainProbabilityPct >= 70 ? 10 : 0), 0, 35);

  const fireRiskIndex = round(
    clamp(
      droughtIndex * 0.35 +
        temperatureStress * 0.18 +
        humidityStress * 0.15 +
        windStress * 0.15 +
        vpdStress * 0.1 +
        radiationStress * 0.07 -
        rainRelief
    )
  );

  const droughtRiskLevel = classifyEnvironmentalRisk(droughtIndex);
  const fireRiskLevel = classifyEnvironmentalRisk(fireRiskIndex);
  const soilText = soilMoisturePct === null ? "umidade do solo indisponivel" : `umidade do solo ${soilMoisturePct}%`;

  return {
    droughtIndex,
    droughtRiskLevel,
    fireRiskIndex,
    fireRiskLevel,
    soilMoisturePct,
    vapourPressureDeficitKpa,
    precipitationLast7DaysMm,
    daysWithoutRain,
    temperatureC: round(input.temperatureC, 1),
    humidity: round(input.humidity, 1),
    windKmh: round(input.windKmh, 1),
    shortwaveRadiationWm2: shortwaveRadiationWm2 === null ? null : round(shortwaveRadiationWm2, 1),
    et0FaoEvapotranspirationMm: et0FaoEvapotranspirationMm === null ? null : round(et0FaoEvapotranspirationMm, 3),
    observedAt: input.observedAt,
    summary: `Risco de incendio ${fireRiskLevel.toLowerCase()} e seca ${droughtRiskLevel.toLowerCase()}: ${daysWithoutRain} dia(s) sem chuva relevante, ${precipitationLast7DaysMm.toFixed(
      1
    )} mm em 7 dias, ${soilText}, VPD ${vapourPressureDeficitKpa.toFixed(2)} kPa.`
  };
}
