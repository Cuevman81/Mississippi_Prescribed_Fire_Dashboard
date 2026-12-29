import type { PrescriptionParams } from './types';

// Default prescription parameters
export const DEFAULT_PRESCRIPTION: PrescriptionParams = {
  humidityMin: 30,
  humidityMax: 55,
  windSpeedMin: 4,
  windSpeedMax: 15,
  windGustMax: 25,
  tempMin: 40,
  tempMax: 80,
  minVentilationIndex: 20000,
  daysSinceRain: 3,
};

export const PRESCRIPTION_PRESETS: Record<string, PrescriptionParams> = {
  'Grassland / Fuel Model 1': {
    humidityMin: 25,
    humidityMax: 45,
    windSpeedMin: 4,
    windSpeedMax: 15,
    windGustMax: 25,
    tempMin: 35,
    tempMax: 75,
    minVentilationIndex: 20000,
    daysSinceRain: 2,
  },
  'Pine Understory': {
    humidityMin: 30,
    humidityMax: 50,
    windSpeedMin: 3,
    windSpeedMax: 12,
    windGustMax: 25,
    tempMin: 40,
    tempMax: 85,
    minVentilationIndex: 30000,
    daysSinceRain: 3,
  },
  'Site Prep / High Fuel': {
    humidityMin: 40,
    humidityMax: 60,
    windSpeedMin: 2,
    windSpeedMax: 10,
    windGustMax: 25,
    tempMin: 40,
    tempMax: 90,
    minVentilationIndex: 40000,
    daysSinceRain: 5,
  },
  'Default': DEFAULT_PRESCRIPTION,
};

// Burn quality thresholds
export const BURN_QUALITY = {
  EXCELLENT: { min: 90, label: 'Excellent', color: '#16a34a' },
  GOOD: { min: 70, label: 'Good', color: '#22c55e' },
  FAIR: { min: 50, label: 'Fair', color: '#eab308' },
  MARGINAL: { min: 30, label: 'Marginal', color: '#f97316' },
  POOR: { min: 0, label: 'Poor', color: '#dc2626' },
} as const;

export function getBurnQualityColor(score: number | null): string {
  if (score === null) return '#94a3b8'; // no score: NWS data missing
  if (score >= 90) return BURN_QUALITY.EXCELLENT.color;
  if (score >= 70) return BURN_QUALITY.GOOD.color;
  if (score >= 50) return BURN_QUALITY.FAIR.color;
  if (score >= 30) return BURN_QUALITY.MARGINAL.color;
  return BURN_QUALITY.POOR.color;
}

/**
 * Text colour for labels drawn on getBurnQualityColor(). Black meets WCAG
 * AA (4.5:1) on every band but Poor red, where white does: Excellent 6.4,
 * Good 9.2, Fair 11.0, Marginal 7.5 with black; Poor 4.8 with white.
 */
export function getBurnQualityTextColor(score: number | null): string {
  if (score === null) return '#000000';
  return score >= BURN_QUALITY.MARGINAL.min ? '#000000' : '#ffffff';
}

export function getBurnQualityLabel(score: number): string {
  if (score >= 90) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 50) return 'Fair';
  if (score >= 30) return 'Marginal';
  return 'Poor';
}

// Dispersion category thresholds
export const DISPERSION = {
  EXCELLENT: { min: 60000, label: 'Excellent', color: '#16a34a', description: 'Rapid smoke dispersal expected. Excellent conditions for burning.' },
  GOOD: { min: 40000, label: 'Good', color: '#22c55e', description: 'Good smoke dispersal. Favorable conditions for prescribed burning.' },
  FAIR: { min: 20000, label: 'Fair', color: '#eab308', description: 'Moderate dispersion. Monitor smoke carefully during burn operations.' },
  POOR: { min: 10000, label: 'Poor', color: '#f97316', description: 'Limited smoke dispersal. Consider postponing burn operations.' },
  VERY_POOR: { min: 0, label: 'Very Poor', color: '#dc2626', description: 'Smoke trapping likely. Do NOT burn under these conditions.' },
} as const;

export function getDispersionColor(category: string): string {
  switch (category) {
    case 'Excellent': return DISPERSION.EXCELLENT.color;
    case 'Good': return DISPERSION.GOOD.color;
    case 'Fair': return DISPERSION.FAIR.color;
    case 'Poor': return DISPERSION.POOR.color;
    case 'Very Poor': return DISPERSION.VERY_POOR.color;
    default: return '#6b7280';
  }
}

// AQI category colors (EPA standard)
export const AQI_COLORS: Record<string, string> = {
  'Good': '#00e400',
  'Moderate': '#eab308',
  'Unhealthy for Sensitive Groups': '#ff7e00',
  'USG': '#ff7e00',
  'Unhealthy': '#ff0000',
  'Very Unhealthy': '#8f3f97',
  'Hazardous': '#7e0023',
};

export const AQI_TEXT_COLORS: Record<string, string> = {
  'Good': '#000000',
  'Moderate': '#000000',
  'Unhealthy for Sensitive Groups': '#000000',
  'USG': '#000000',
  'Unhealthy': '#ffffff',
  'Very Unhealthy': '#ffffff',
  'Hazardous': '#ffffff',
};

// Drought Monitor colors
export const DROUGHT_COLORS: Record<number, { label: string; color: string }> = {
  0: { label: 'D0 - Abnormally Dry', color: '#FFFF00' },
  1: { label: 'D1 - Moderate Drought', color: '#FCD37F' },
  2: { label: 'D2 - Severe Drought', color: '#FFAA00' },
  3: { label: 'D3 - Extreme Drought', color: '#E60000' },
  4: { label: 'D4 - Exceptional Drought', color: '#730000' },
};

// HMS viewing regions — bounding boxes for server-side filtering plus
// map center/zoom for the client. The HMS feed is hemisphere-wide
// (~80k detections on a summer day); filtering keeps the map renderable.
export interface HMSRegion {
  label: string;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  center: [number, number];
  zoom: number;
}

export const HMS_REGIONS: Record<string, HMSRegion> = {
  southeast: {
    label: 'Gulf South / Southeast',
    minLat: 23, maxLat: 40, minLon: -100, maxLon: -75,
    center: [33, -88], zoom: 5,
  },
  northeast: {
    label: 'Northeast / Mid-Atlantic',
    minLat: 36, maxLat: 48, minLon: -83, maxLon: -66,
    center: [42, -74], zoom: 5,
  },
  midwest: {
    label: 'Midwest / Plains',
    minLat: 36, maxLat: 50, minLon: -105, maxLon: -80,
    center: [43, -93], zoom: 5,
  },
  southwest: {
    label: 'Rockies / Southwest',
    minLat: 28, maxLat: 49, minLon: -117, maxLon: -100,
    center: [38, -108], zoom: 5,
  },
  westcoast: {
    label: 'West Coast',
    minLat: 32, maxLat: 49, minLon: -125, maxLon: -113,
    center: [41, -120], zoom: 5,
  },
  alaska: {
    label: 'Alaska',
    minLat: 51, maxLat: 72, minLon: -170, maxLon: -129,
    center: [63, -150], zoom: 4,
  },
  conus: {
    label: 'Continental U.S.',
    minLat: 24, maxLat: 50, minLon: -125, maxLon: -66,
    center: [39, -96], zoom: 4,
  },
};

export const DEFAULT_HMS_REGION = 'southeast';

// HMS smoke density colors
export const SMOKE_COLORS: Record<string, string> = {
  'Light': '#D3D3D3',
  'Medium': '#808080',
  'Heavy': '#2B2B2B',
  'Unknown': '#A0A0A0',
};

// MFC Permit dispersion quality colors
export const PERMIT_DISPERSION_COLORS: Record<string, string> = {
  'Poor (Trapping)': '#ef4444',
  'Fair': '#eab308',
  'Good (Clearing)': '#22c55e',
  'Not recorded': '#94a3b8',
};

/** Rain chance (%) at or above which an hour is treated as a rain hour */
export const RAIN_CHANCE_MAX = 50;

/** Counties where MFC's guidelines prohibit burning on an Ozone Action Day */
export const OZONE_ACTION_DAY_COUNTIES = ['DeSoto', 'Hancock', 'Harrison', 'Jackson'] as const;

// 16-point compass directions
export const COMPASS_DIRECTIONS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const;

// Sidebar navigation items
export const NAV_ITEMS = [
  { label: 'Dashboard', href: '/', icon: 'LayoutDashboard' },
  { label: 'Forecast', href: '/forecast', icon: 'CloudSun' },
  { label: 'Burn Windows', href: '/burn-windows', icon: 'Clock' },
  { label: 'Air Quality', href: '/air-quality', icon: 'Wind' },
  { label: 'Fire & Smoke', href: '/fire-smoke', icon: 'Flame' },
  { label: 'Permits', href: '/permits', icon: 'FileText' },
  { label: 'Drought', href: '/drought', icon: 'Droplets' },
  { label: 'Safety', href: '/safety', icon: 'ShieldCheck' },
] as const;

// FFMC risk thresholds
// Fosberg Fire Weather Index (Fosberg 1978). FFWI >= 50 is a commonly
// used operational threshold for significant fire weather.
export const FFWI_SIGNIFICANT = 50;

// Fine (1-hr) dead fuel moisture thresholds, percent. Southern Rx
// guides treat fine fuels below ~6% as spotting / extreme fire
// behavior territory; 7-20% is the generally recommended Rx range.
export const FUEL_MOISTURE_1HR = {
  EXTREME: 5,
  ELEVATED: 7,
} as const;

// Real KBDI severity threshold (0-800 scale) for the drought alert
export const KBDI_SEVERE = 600;

// Critical fire weather alert types that should veto any burn.
// Names must match NWS event names exactly (api.weather.gov/alerts/types).
// NWS renamed "Excessive Heat Warning" to "Extreme Heat Warning" in 2025;
// the old name no longer appears in the event list.
export const CRITICAL_FIRE_ALERTS = [
  'Red Flag Warning',
  'Fire Weather Watch',
  'Extreme Fire Danger',
  'Fire Warning',
  'Extreme Heat Warning',
] as const;

// Smoke-management advisories: always shown to the burner, but not a veto
// on their own
export const SMOKE_RELEVANT_ALERTS = [
  'Dense Smoke Advisory',
  'Air Stagnation Advisory',
  'Dense Fog Advisory',
] as const;

// Mississippi bounding box (for AirNow state monitor queries)
export const MS_BBOX = {
  minLon: -91.655,
  minLat: 30.174,
  maxLon: -88.098,
  maxLat: 34.996,
};
