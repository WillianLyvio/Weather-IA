export type UserRole = "ADMIN" | "SUPERVISOR" | "VISUALIZADOR";
export type RoadPointType = "POLO_AGRO" | "COOPERATIVA" | "ARMAZEM" | "TERMINAL";
export type HighwayCode = "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface WeatherCurrent {
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  windKmh: number;
  windGustKmh?: number;
  visibilityKm: number;
  shortwaveRadiationWm2?: number;
  directRadiationWm2?: number;
  diffuseRadiationWm2?: number;
  directNormalIrradianceWm2?: number;
  vapourPressureDeficitKpa?: number;
  evapotranspirationMm?: number;
  et0FaoEvapotranspirationMm?: number;
  soilTemperature0Cm?: number;
  soilTemperature6Cm?: number;
  soilTemperature18Cm?: number;
  soilTemperature54Cm?: number;
  soilMoisture0To1Cm?: number;
  soilMoisture1To3Cm?: number;
  soilMoisture3To9Cm?: number;
  soilMoisture9To27Cm?: number;
  soilMoisture27To81Cm?: number;
  soilMoisture0To7Cm?: number;
  soilMoisture7To28Cm?: number;
  soilMoisture28To100Cm?: number;
  soilMoisture100To255Cm?: number;
  airQuality?: AirQualitySnapshot;
  condition: string;
  observedAt: string;
}

export interface WeatherForecastHour {
  timestamp: string;
  temperatureC: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  windKmh: number;
  windGustKmh?: number;
  humidity: number;
  shortwaveRadiationWm2?: number;
  directRadiationWm2?: number;
  diffuseRadiationWm2?: number;
  directNormalIrradianceWm2?: number;
  vapourPressureDeficitKpa?: number;
  evapotranspirationMm?: number;
  et0FaoEvapotranspirationMm?: number;
  soilTemperature0Cm?: number;
  soilTemperature6Cm?: number;
  soilTemperature18Cm?: number;
  soilTemperature54Cm?: number;
  soilMoisture0To1Cm?: number;
  soilMoisture1To3Cm?: number;
  soilMoisture3To9Cm?: number;
  soilMoisture9To27Cm?: number;
  soilMoisture27To81Cm?: number;
  soilMoisture0To7Cm?: number;
  soilMoisture7To28Cm?: number;
  soilMoisture28To100Cm?: number;
  soilMoisture100To255Cm?: number;
  airQuality?: AirQualitySnapshot;
}

export interface AirQualitySnapshot {
  usAqi?: number;
  europeanAqi?: number;
  pm2_5UgM3?: number;
  pm10UgM3?: number;
  ozoneUgM3?: number;
  nitrogenDioxideUgM3?: number;
  sulphurDioxideUgM3?: number;
  carbonMonoxideUgM3?: number;
  uvIndex?: number;
}

export interface RoadInsight {
  riskLevel: "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
  rainRisk: string;
  coldRisk: string;
  floodRisk: string;
  trackCondition: "SECA" | "MOLHADA" | "PERIGOSA";
  visibilityRisk: string;
  trafficWindowSuggestion: string;
  summary: string;
}

export type EnvironmentalRiskLevel = "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
export type FireRiskMapLevel = "BAIXO" | "MODERADO" | "ALTO" | "EXTREMO";

export interface DroughtFireRiskMetrics {
  droughtIndex: number;
  droughtRiskLevel: EnvironmentalRiskLevel;
  fireRiskIndex: number;
  fireRiskLevel: EnvironmentalRiskLevel;
  soilMoisturePct: number | null;
  vapourPressureDeficitKpa: number;
  precipitationLast7DaysMm: number;
  daysWithoutRain: number;
  temperatureC: number;
  humidity: number;
  windKmh: number;
  shortwaveRadiationWm2: number | null;
  et0FaoEvapotranspirationMm: number | null;
  observedAt: string;
  summary: string;
}

export interface RoadAxisReference {
  segmentId: string;
  segmentName: string;
  highwayCode: HighwayCode;
  kmReference: number;
  kmMarker: number;
  meterMarker: number;
  kmDisplay: string;
  distanceToAxisM: number;
  snappedLat: number;
  snappedLon: number;
  isExactPoint: boolean;
}

export interface WeatherPointResponse {
  lat: number;
  lon: number;
  source: string;
  current: WeatherCurrent;
  hourlyForecast: WeatherForecastHour[];
  insight: RoadInsight;
  roadReference?: RoadAxisReference;
  agent?: {
    name: string;
    mode: "REALTIME_MULTI_SOURCE";
    checkedAt: string;
    selectedProvider: string;
    attempts: Array<{
      provider: string;
      status: "ok" | "error";
      latencyMs: number;
      error?: string;
    }>;
  };
}

export interface DashboardKpi {
  totalAlerts: number;
  criticalAlerts: number;
  avgRainMm: number;
  riskPoints: number;
}

export interface RainChartItem {
  date: string;
  precipitationMm: number;
}

export interface CriticalPoint {
  pointId: string;
  pointName: string;
  kmMarker: number;
  lat: number;
  lon: number;
  riskLevel: string;
  lastObservedAt: string;
}

export interface OperationalRealtimePoint {
  pointId: string;
  pointName: string;
  pointType: RoadPointType;
  highwayCode: HighwayCode;
  kmMarker: number;
  lat: number;
  lon: number;
  source: string;
  observedAt: string;
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  windKmh: number;
  condition: string;
  riskLevel: "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
}

export interface DroughtFireRiskLocation {
  pointId: string;
  pointName: string;
  highwayCode: HighwayCode;
  kmMarker: number;
  lat: number;
  lon: number;
  source: string;
  metrics: DroughtFireRiskMetrics;
}

export interface DroughtFireRisksResponse {
  generatedAt: string;
  lookbackDays: number;
  totalPoints: number;
  highRiskPoints: number;
  criticalRiskPoints: number;
  locations: DroughtFireRiskLocation[];
}

export interface FireRiskCorridorSegment {
  id: string;
  name: string;
  highwayCode: HighwayCode;
  kmStart: number;
  kmEnd: number;
  bufferKm: number;
  riskLevel: FireRiskMapLevel;
  fireRiskIndex: number;
  droughtIndex: number;
  fillColor: string;
  strokeColor: string;
  corridorGeometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
  axisGeometry: {
    type: "LineString" | "MultiLineString";
    coordinates: number[][] | number[][][];
  };
  dominantPoint?: {
    pointId: string;
    pointName: string;
    kmMarker: number;
    fireRiskIndex: number;
    droughtIndex: number;
    daysWithoutRain: number;
    soilMoisturePct: number | null;
    observedAt: string;
    summary: string;
  };
}

export interface FireRiskCorridorMapResponse {
  generatedAt: string;
  lookbackDays: number;
  bufferKm: number;
  source: string;
  segments: FireRiskCorridorSegment[];
  legend: Array<{
    riskLevel: FireRiskMapLevel;
    color: string;
    label: string;
  }>;
  references: Array<{
    name: string;
    url: string;
    usage: string;
  }>;
}

export interface MonthlyForecastItem {
  month: string;
  temperatureMeanC: number;
  precipitationSumMm: number;
  windMeanKmh: number;
  humidityMean: number;
  riskLevel: "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
  summary: string;
  days: DailyForecastItem[];
}

export interface DailyForecastItem {
  date: string;
  temperatureMeanC: number;
  precipitationSumMm: number;
  windMeanKmh: number;
  humidityMean: number;
  riskLevel: "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";
  summary: string;
}

export interface FutureForecastResponse {
  source: string;
  model: string;
  monthsRequested: number;
  generatedAt: string;
  location: {
    lat: number;
    lon: number;
    municipality: string;
    pointName?: string;
    kmMarker?: number;
  };
  airQuality?: {
    source: string;
    generatedAt: string;
    hours: number;
    usAqiMean: number;
    usAqiMax: number;
    europeanAqiMean: number;
    europeanAqiMax: number;
    pm2_5MeanUgM3: number;
    pm10MeanUgM3: number;
    outlook: "BOA" | "MODERADA" | "RUIM" | "MUITO_RUIM";
  };
  forecast: MonthlyForecastItem[];
}

export interface ProviderConsensusMetrics {
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  windKmh: number;
  rainProbabilityPct: number;
  visibilityKm: number;
}

export interface ProviderComparisonDiff {
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  windKmh: number;
  rainProbabilityPct: number;
  visibilityKm: number;
}

export interface ProviderComparisonItem {
  provider: string;
  status: "ok" | "error";
  latencyMs: number;
  accuracyPct: number | null;
  error?: string;
  current?: WeatherCurrent;
  diffFromConsensus?: ProviderComparisonDiff;
}

export interface WeatherProvidersComparisonResponse {
  generatedAt: string;
  agent: {
    name: string;
    mode: "REALTIME_MULTI_SOURCE";
    checkedAt: string;
    internetDataOnly: boolean;
  };
  location: {
    lat: number;
    lon: number;
    roadPointId?: string;
    roadPointName?: string;
    kmMarker?: number;
  };
  consensus: ProviderConsensusMetrics;
  providers: ProviderComparisonItem[];
}

export interface HistoricalWeatherImportSummary {
  source: "Open-Meteo Historical Weather API";
  period: {
    startDate: string;
    endDate: string;
    month: string;
  };
  totalPoints: number;
  processedPoints: number;
  failedPoints: number;
  upsertedRows: number;
  errors: string[];
}

export interface PreviousMonthHistoricalSummary {
  source: "Open-Meteo Historical Weather API";
  period: {
    startDate: string;
    endDate: string;
    month: string;
  };
  totalRows: number;
  pointsWithData: number;
  avgRainMm: number;
  maxRainProbabilityPct: number;
  firstObservedAt: string | null;
  lastObservedAt: string | null;
}

export interface RainProbabilityIncreaseAlert {
  observationId: number;
  pointId: string;
  pointName: string;
  highwayCode: HighwayCode;
  kmMarker: number;
  lat: number;
  lon: number;
  observedAt: string;
  rainProbabilityPct: number;
  previousRainProbabilityPct: number;
  deltaPct: number;
  precipitationMm: number;
  condition: string;
}

export interface RainProbabilityAlertsResponse {
  generatedAt: string;
  thresholdPct: number;
  lookbackHours: number;
  alerts: RainProbabilityIncreaseAlert[];
}

export type SynopticRiskLevel = "SEM_DADO" | "BAIXO" | "MODERADO" | "ALTO" | "CRITICO";

export interface RoadSynopticSegment {
  id: string;
  name: string;
  highwayCode: HighwayCode;
  kmStart: number;
  kmEnd: number;
  strokeColor: string;
  riskLevel: SynopticRiskLevel;
  geometry: {
    type: "LineString";
    coordinates: number[][];
  };
  weather?: {
    source: string;
    observedAt: string;
    temperatureC: number;
    humidity: number;
    precipitationMm: number;
    windKmh: number;
    condition: string;
    distanceToSegmentKm: number;
  };
}

export interface RoadSynopticLegendItem {
  riskLevel: SynopticRiskLevel;
  color: string;
  label: string;
}

export interface RoadSynopticResponse {
  generatedAt: string;
  segments: RoadSynopticSegment[];
  legend: RoadSynopticLegendItem[];
}

export interface ApiInfrastructureStatusResponse {
  generatedAt: string;
  api: {
    status: "online";
    uptimeSeconds: number;
    nodeVersion: string;
    port: number;
  };
  database: {
    status: "online" | "offline";
    latencyMs: number | null;
    error?: string;
  };
}
