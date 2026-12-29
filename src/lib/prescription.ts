import type { PrescriptionParams } from './types';
import { DEFAULT_PRESCRIPTION } from './constants';

// Slider limits in the Rx Parameters panel
const LIMITS: Record<keyof PrescriptionParams, [number, number]> = {
  humidityMin: [0, 100],
  humidityMax: [0, 100],
  windSpeedMin: [0, 30],
  windSpeedMax: [0, 30],
  windGustMax: [10, 50],
  tempMin: [0, 110],
  tempMax: [0, 110],
  minVentilationIndex: [0, 100000],
  daysSinceRain: [0, 90],
};

const PAIRS = [
  ['humidityMin', 'humidityMax'],
  ['windSpeedMin', 'windSpeedMax'],
  ['tempMin', 'tempMax'],
] as const;

/**
 * Saved settings checked before use. A missing, damaged or out-of-range value
 * goes back to its default: a comparison against `undefined` is always false,
 * so an unchecked gap would silently switch that limit off.
 */
export function sanitizePrescription(raw: unknown): PrescriptionParams {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_PRESCRIPTION };
  for (const key of Object.keys(LIMITS) as (keyof PrescriptionParams)[]) {
    const v = src[key];
    const [min, max] = LIMITS[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max) out[key] = v;
  }
  for (const [lo, hi] of PAIRS) {
    if (out[lo] > out[hi]) {
      out[lo] = DEFAULT_PRESCRIPTION[lo];
      out[hi] = DEFAULT_PRESCRIPTION[hi];
    }
  }
  return out;
}
