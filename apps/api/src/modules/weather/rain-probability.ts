function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (value < 0) {
    return 0;
  }
  if (value > 100) {
    return 100;
  }
  return Math.round(value);
}

export function normalizeRainProbabilityPct(value: number | undefined | null): number {
  if (typeof value !== "number") {
    return 0;
  }
  return clampPercentage(value);
}

export function estimateRainProbabilityPct(
  precipitationMm: number | undefined | null,
  humidity: number | undefined | null,
  condition?: string
): number {
  const precipitation = typeof precipitationMm === "number" ? Math.max(0, precipitationMm) : 0;
  const humidityPct = typeof humidity === "number" ? Math.max(0, humidity) : 0;

  let probability = 0;

  if (precipitation >= 10) {
    probability = 98;
  } else if (precipitation >= 6) {
    probability = 90;
  } else if (precipitation >= 3) {
    probability = 78;
  } else if (precipitation >= 1) {
    probability = 62;
  } else if (precipitation >= 0.2) {
    probability = 42;
  } else if (humidityPct >= 95) {
    probability = 34;
  } else if (humidityPct >= 85) {
    probability = 26;
  } else if (humidityPct >= 75) {
    probability = 18;
  } else {
    probability = 8;
  }

  const normalizedCondition = (condition ?? "").toLowerCase();
  if (/(chuva|garoa|pancada|trovoada|tempestade)/.test(normalizedCondition)) {
    probability = Math.max(probability, 70);
  }

  return clampPercentage(probability);
}
