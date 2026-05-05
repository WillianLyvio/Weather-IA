export type UserRole = "ADMIN" | "SUPERVISOR" | "VISUALIZADOR";
export type RoadPointType = "CIDADE" | "SAU" | "PEDAGIO" | "PPV";
export type HighwayCode = "BR163" | "BR364" | "BR070";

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
  soilTemperature0Cm?: number;
  soilTemperature6Cm?: number;
  soilTemperature18Cm?: number;
  soilTemperature54Cm?: number;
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
  soilTemperature0Cm?: number;
  soilTemperature6Cm?: number;
  soilTemperature18Cm?: number;
  soilTemperature54Cm?: number;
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
  floodRisk: string;
  trackCondition: "SECA" | "MOLHADA" | "PERIGOSA";
  visibilityRisk: string;
  trafficWindowSuggestion: string;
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
