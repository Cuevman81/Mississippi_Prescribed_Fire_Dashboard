// ============================================================
// Core Data Types for Prescribed Fire Weather Dashboard
// ============================================================

// --- Forecast & Weather ---

export interface HourlyForecast {
  time: string; // ISO string
  localTime: string;
  temp: number; // °F
  humidity: number; // %
  windSpeed: number; // mph
  // null in any field below means NWS gave no value for that hour. It is never
  // filled in: a guessed mixing height once produced a false "Within Prescription"
  windGust: number | null; // mph
  windDirection: number | null; // degrees
  windDirectionCardinal: string;
  skyCover: number | null; // %
  skyCoverAbbr: string;
  weatherCode: string;
  weatherAbbr: string;
  thunder: ThunderRisk;
  rainLikely: boolean; // NWS words the hour "likely" or stronger
  mixingHeight: number | null; // ft
  transportWindSpeed: number | null; // mph
  transportWindSpeedMs: number | null; // m/s
  transportWindDirection: number | null; // degrees
  transportWindDirectionCardinal: string;
  hainesIndex: number | null;
  precipChance: number | null; // %
  ventilationIndex: number | null;
  mfcPermit: MFCPermitCheck;
  ffwi: number; // Fosberg Fire Weather Index (0-100)
  fuelMoisture1hr: number; // %
  fuelMoisture10hr: number; // %
  fuelMoisture100hr: number; // %
  dispersionCategory: string;
  dispersionDescription: string;
  stabilityClass: number | null; // Turner class 1-7
  adi: number | null; // Lavdas Atmospheric Dispersion Index
  adiCategory: string;
  lvori: number | null; // Low Visibility Occurrence Risk Index 1-10
  isDay: boolean;
  burnQuality: string;
  burnScore: number | null;
  ignitionProbability: number; // %, NWCG table (steps of 10; 10 means 10 or less)
}

/** 'slight' = slight chance / isolated only; 'unknown' = NWS gave no weather for the hour */
export type ThunderRisk = 'none' | 'slight' | 'yes' | 'unknown';

/** MFC daytime smoke-permit minimums (see mfc-criteria.ts) */
export type MFCPermitCheck =
  | 'met'
  | 'borderline' // meets the 3.5 m/s on MFC's plan form, not the 4 m/s in its guidelines
  | 'not-met'
  | 'night' // the daytime minimums don't apply; MFC uses the Stagnation Index
  | 'unknown' // mixing height or transport wind missing
  | 'n/a'; // outside Mississippi

export interface ForecastResult {
  forecast: HourlyForecast[];
  nwsOffice: string;
  narrativeForecast: NarrativePeriod[];
  fireDiscussion: string;
  zoneForecast: string;
  timezone: string;
  gridDataUrl: string;
}

export interface NarrativePeriod {
  name: string;
  detailedForecast: string;
  shortForecast: string;
  temperature: number;
  temperatureUnit: string;
  windSpeed: string;
  windDirection: string;
  isDaytime: boolean;
}

export interface PointMetadata {
  cwa: string;
  forecastGridData: string;
  timeZone: string;
  forecastUrl: string;
  county: string;
  state: string;
}

// --- Real-time Station Data ---

export interface StationObservation {
  stationId: string;
  stationName: string;
  lat: number;
  lon: number;
  temp: number | null; // °F
  humidity: number | null; // %
  windSpeed: number | null; // mph
  windDirection: number | null;
  windDirectionCardinal: string;
  windGust: number | null; // mph
  visibility: number | null; // miles
  /** METAR present-weather codes, e.g. "-RA" or "TSRA" */
  weatherCodes?: string;
  time: string;
  distanceMiles: number;
}

export interface WeatherStation {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
}

// --- Alerts ---

export interface AlertInfo {
  event: string;
  headline: string;
  description: string;
  severity: string;
  onset: string;
  expires: string;
  /** End of the hazard (NWS `ends`); null when NWS gives none */
  ends?: string | null;
}

// --- Air Quality ---

export interface AQIObservation {
  dateObserved: string;
  hourObserved: number;
  localTimeZone: string;
  /** Start of the observation hour in UTC (ISO), when the time zone is known */
  observedAt?: string | null;
  reportingArea: string;
  stateCode: string;
  latitude: number;
  longitude: number;
  parameterName: string;
  aqi: number;
  category: AQICategory;
}

export interface AQICategory {
  number: number;
  name: string;
}

export interface AQIForecast {
  dateIssue: string;
  dateForecast: string;
  reportingArea: string;
  stateCode: string;
  latitude: number;
  longitude: number;
  parameterName: string;
  aqi: number;
  category: AQICategory;
  actionDay: boolean;
  discussion: string;
}

export interface AQIMonitor {
  latitude: number;
  longitude: number;
  utc: string;
  parameter: string;
  aqi: number;
  category: number;
  siteName: string;
}

// --- HMS Fire & Smoke ---

export interface HMSFirePoint {
  lat: number;
  lon: number;
  satellite: string;
  method: string;
  frp: number; // Fire Radiative Power (MW)
  time: string;
}

export interface HMSSmokePolygon {
  geometry: GeoJSON.Geometry;
  density: string; // Light, Medium, Heavy
  satellite: string;
  start: string;
  end: string;
}

export interface HMSData {
  fires: HMSFirePoint[];
  smoke: GeoJSON.FeatureCollection | null;
  date: string;
  region?: string;
  /** Total detections in the region before the render cap was applied */
  totalFires?: number;
  /** Set when the day's HMS fire file is missing or unreadable */
  error?: string;
  /** Set when the day's HMS smoke file is missing or unreadable */
  smokeError?: string;
}

// --- MFC Permits ---

export interface MFCPermit {
  objectId: number;
  permitDate: string;
  county: string;
  windDirection: string;
  windSpeed: number | null; // transport wind, mph (MFC records m/s)
  mixingHeight: number | null; // ft (MFC records metres)
  burnAcresEstimate: number;
  longitude: number;
  latitude: number;
  ventilationIndex: number | null;
  dispersionQuality: string;
  windDeg: number | null;
  year: number;
  burnPurpose?: string;
  burnType?: string;
  certBurnManager?: string;
  burnPermitId?: string;
  dayNight?: string;
}

export interface PermitStats {
  totalPermits: number;
  totalAcres: number;
  todayPermits: number;
  todayAcres: number;
  avgVentilationIndex: number;
}

// --- Drought ---

export interface DroughtFeature {
  dm: number; // 0-4
  label: string;
  geometry: GeoJSON.Geometry;
}

// --- Burn Windows ---

export interface BurnWindow {
  date: string;
  /** ISO time the window's first hour starts */
  start: string;
  startTime: string;
  endTime: string;
  hours: number;
  avgTemp: number;
  avgHumidity: number;
  avgWindSpeed: number;
  avgVentilationIndex: number;
  prevailingSurfaceWind: string;
  prevailingTransportWind: string;
  dispersionCategory: string;
  burnQuality: string;
  avgBurnScore: number;
}

// --- Prescription Parameters ---

export interface PrescriptionParams {
  humidityMin: number;
  humidityMax: number;
  windSpeedMin: number;
  windSpeedMax: number;
  windGustMax: number;
  tempMin: number;
  tempMax: number;
  minVentilationIndex: number;
  daysSinceRain: number;
}

// --- Burn Restrictions ---

export interface BurnRestrictions {
  status: 'clear' | 'advisory' | 'restricted';
  message: string;
  permitRequired: boolean;
  links: { label: string; url: string }[];
}

// --- Geocoding ---

export interface GeocodedLocation {
  lat: number;
  lon: number;
  displayName: string;
  city: string;
  state: string;
  stateAbbr: string;
}

// --- Fuel Moisture ---

export interface FuelMoisture {
  oneHour: number;
  tenHour: number;
  hundredHour: number;
}

// --- Dispersion Result ---

export interface DispersionResult {
  category: string;
  description: string;
  ventilationIndex: number;
}

// --- Real KBDI (from /api/kbdi, computed from observed climate data) ---

export interface KBDIData {
  kbdi: number; // 0-800
  category: string;
  description: string;
  asOfDate: string;
  annualRainfallIn: number;
  /** '30-year normal', or 'last 365 days' when the normal could not be read */
  rainfallBasis?: string;
  source: string;
}

// --- Burn Assessment ---

export interface BurnAssessment {
  quality: string;
  score: number;
}
