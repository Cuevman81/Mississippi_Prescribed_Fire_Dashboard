// ============================================================
// Fire Science Calculations
//
// Simard (1968) equilibrium moisture content; Fosberg (1978)
// Fire Weather Index. Real KBDI is computed from observed daily
// precipitation/temperature in /api/kbdi (Keetch & Byram 1968,
// with Alexander 1990 corrections); the old on-the-fly linear
// KBDI/FFMC approximations were removed because they produced
// false alarms and a dead >600 drought alert.
// ============================================================

import type { FuelMoisture, DispersionResult, BurnAssessment } from './types';

/**
 * Simard/NFDRS equilibrium moisture content (percent) from temperature
 * (deg F) and relative humidity (percent). Shared by the fuel moisture
 * model and the Fosberg index.
 */
export function equilibriumMoistureContent(temp: number, humidity: number): number {
  if (humidity <= 10) {
    return 0.03229 + 0.281073 * humidity - 0.000578 * humidity * temp;
  } else if (humidity <= 50) {
    return 2.22749 + 0.160107 * humidity - 0.01478 * temp;
  }
  return 21.0606 + 0.005565 * humidity * humidity - 0.00035 * humidity * temp - 0.483199 * humidity;
}

/**
 * Fosberg Fire Weather Index (Fosberg 1978): an instantaneous
 * fire-weather severity index from temperature, RH, and wind, scaled
 * 0-100 (100 corresponds to 0% moisture and 30 mph wind). A common
 * operational threshold is FFWI >= 50 for significant fire weather.
 */
export function calculateFFWI(temp: number, humidity: number, windSpeedMph: number): number {
  const m = Math.max(0, equilibriumMoistureContent(temp, humidity));
  const r = m / 30;
  const eta = 1 - 2 * r + 1.5 * r * r - 0.5 * r * r * r; // moisture damping
  const ffwi = (Math.max(0, eta) * Math.sqrt(1 + windSpeedMph * windSpeedMph)) / 0.3002;
  return Math.max(0, Math.min(100, ffwi));
}

/**
 * Calculate fuel moisture for 1-hour, 10-hour, and 100-hour timelag classes
 * Uses Simard (1968) Equilibrium Moisture Content (EMC) equation
 */
export function calculateFuelMoisture(
  temp: number,
  humidity: number,
  daysSinceRain: number
): FuelMoisture {
  const emc = equilibriumMoistureContent(temp, humidity);

  // 1-hour fuel moisture = EMC directly
  const oneHour = Math.max(1, Math.min(35, emc));

  // 10- and 100-hour: a fuel closes 63% of the gap to equilibrium per timelag
  // (the definition of the 10-h and 100-h classes). They start wet at 25% and
  // 40% on the day of rain. Estimates: real EMC varies through the day.
  const hours = 24 * Math.max(0, daysSinceRain);
  const dryDown = (start: number, timelagHours: number) =>
    Math.max(1, Math.min(35, emc + (start - emc) * Math.exp(-hours / timelagHours)));
  const tenHour = dryDown(25, 10);
  const hundredHour = dryDown(40, 100);

  return { oneHour, tenHour, hundredHour };
}

// NWCG Fireline Handbook, Appendix B, Table 12 "Probability of Ignition".
// Columns: fine dead fuel moisture 2-17%. Rows, hottest first: 110+, 100-109,
// 90-99, 80-89, 70-79, 60-69, 50-59, 40-49, 30-39 F.
const IGNITION_UNSHADED = [
  [100, 100, 80, 70, 60, 60, 50, 40, 40, 30, 30, 20, 20, 20, 20, 10],
  [100, 90, 80, 70, 60, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10],
  [100, 90, 80, 70, 60, 50, 40, 40, 30, 30, 30, 20, 20, 20, 10, 10],
  [100, 90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10],
  [100, 80, 70, 60, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10],
  [90, 80, 70, 60, 50, 50, 40, 30, 30, 20, 20, 20, 20, 10, 10, 10],
  [90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10],
  [90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10],
  [80, 70, 60, 50, 50, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10, 10],
];
const IGNITION_SHADED = [
  [100, 90, 80, 70, 60, 50, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10],
  [100, 90, 80, 70, 60, 50, 50, 40, 30, 30, 30, 20, 20, 20, 10, 10],
  [100, 90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10],
  [100, 80, 70, 60, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10],
  [90, 80, 70, 60, 50, 50, 40, 30, 30, 30, 20, 20, 20, 10, 10, 10],
  [90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10],
  [90, 80, 70, 60, 50, 40, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10],
  [90, 80, 60, 50, 50, 40, 30, 30, 30, 20, 20, 20, 10, 10, 10, 10],
  [80, 80, 60, 50, 50, 40, 30, 30, 20, 20, 20, 10, 10, 10, 10, 10],
];

/**
 * Probability of ignition (%) from the NWCG table. Cloud cover stands in for
 * shading (canopy shade isn't known); missing cloud cover reads as unshaded,
 * the higher side. Moisture outside 2-17% uses the end column, so 10 means
 * "10 or less".
 */
export function calculateIgnitionProbability(
  tempF: number,
  fuelMoisture1hr: number,
  skyCoverPct: number | null
): number {
  const table = skyCoverPct !== null && skyCoverPct > 50 ? IGNITION_SHADED : IGNITION_UNSHADED;
  const row = 11 - Math.max(3, Math.min(11, Math.floor(tempF / 10)));
  const col = Math.max(2, Math.min(17, Math.round(fuelMoisture1hr))) - 2;
  return table[row][col];
}

/**
 * Smoke dispersion category from the raw Ventilation Index (ft x mph). The
 * 10,000/20,000/40,000/60,000 bands are this app's own scale, not the category
 * days published by other states. Diurnal
 * stability is already reflected in the NWS mixing height forecast
 * (which collapses at night), and is modeled rigorously by the Lavdas
 * ADI in dispersion.ts — no ad-hoc time-of-day multiplier here.
 */
export function determineDispersionCategory(
  mixingHeightFt: number,
  transportWindMph: number
): DispersionResult {
  const vi = Math.round(mixingHeightFt * transportWindMph);

  let category: string;
  let description: string;

  if (vi >= 60000) {
    category = 'Excellent';
    description = 'Rapid smoke dispersal expected. Excellent conditions for burning.';
  } else if (vi >= 40000) {
    category = 'Good';
    description = 'Good smoke dispersal. Favorable conditions for prescribed burning.';
  } else if (vi >= 20000) {
    category = 'Fair';
    description = 'Moderate dispersion. Monitor smoke carefully during burn operations.';
  } else if (vi >= 10000) {
    category = 'Poor';
    description = 'Limited smoke dispersal. Consider postponing burn operations.';
  } else {
    category = 'Very Poor';
    description = 'Smoke trapping likely. Do NOT burn under these conditions.';
  }

  return { category, description, ventilationIndex: vi };
}

/**
 * Assess burn window quality with composite scoring (0-100)
 * Temperature: 0-25 pts, Humidity: 0-25 pts, Wind: 0-25 pts, VI: 0-25 pts
 */
export function assessBurnWindow(
  temp: number,
  humidity: number,
  windSpeed: number,
  windGust: number,
  mixingHeightFt: number,
  ventilationIndex: number
): BurnAssessment {
  // Temperature score (0-25): ideal 40-80°F
  let tempScore: number;
  if (temp >= 40 && temp <= 80) {
    tempScore = 25;
  } else if (temp >= 30 && temp < 40) {
    tempScore = 25 - (40 - temp) * 2.5;
  } else if (temp > 80 && temp <= 90) {
    tempScore = 25 - (temp - 80) * 2.5;
  } else {
    tempScore = 0;
  }

  // Humidity score (0-25): ideal 30-55%
  let humidityScore: number;
  if (humidity >= 30 && humidity <= 55) {
    humidityScore = 25;
  } else if (humidity >= 20 && humidity < 30) {
    humidityScore = 25 - (30 - humidity) * 2.5;
  } else if (humidity > 55 && humidity <= 65) {
    humidityScore = 25 - (humidity - 55) * 2.5;
  } else {
    humidityScore = 0;
  }

  // Wind score (0-25): ideal 4-15 mph, reduced if gusts >25
  let windScore: number;
  if (windSpeed >= 4 && windSpeed <= 15) {
    windScore = 25;
  } else if (windSpeed >= 2 && windSpeed < 4) {
    windScore = 25 - (4 - windSpeed) * 12.5;
  } else if (windSpeed > 15 && windSpeed <= 20) {
    windScore = 25 - (windSpeed - 15) * 5;
  } else {
    windScore = 0;
  }
  // Gust penalty
  if (windGust > 25) {
    windScore = Math.max(0, windScore - 15);
  }

  // Ventilation Index score (0-25): ideal >40,000
  let viScore: number;
  if (ventilationIndex >= 40000) {
    viScore = 25;
  } else if (ventilationIndex >= 20000) {
    viScore = 25 * ((ventilationIndex - 20000) / 20000);
  } else {
    viScore = 0;
  }

  // Also factor in mixing height — penalize if very low
  if (mixingHeightFt < 1500) {
    viScore = Math.max(0, viScore - 10);
  }

  const score = Math.round(Math.max(0, Math.min(100, tempScore + humidityScore + windScore + viScore)));

  let quality: string;
  if (score >= 90) quality = 'Excellent';
  else if (score >= 70) quality = 'Good';
  else if (score >= 50) quality = 'Fair';
  else if (score >= 30) quality = 'Marginal';
  else quality = 'Poor';

  return { quality, score };
}

/**
 * Calculate Ventilation Index
 */
export function calculateVentilationIndex(
  mixingHeightFt: number,
  transportWindMph: number
): number {
  return Math.round(mixingHeightFt * transportWindMph);
}
