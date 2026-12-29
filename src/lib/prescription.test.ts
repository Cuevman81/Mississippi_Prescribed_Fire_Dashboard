import { describe, expect, it } from 'vitest';
import { sanitizePrescription } from './prescription';
import { DEFAULT_PRESCRIPTION, PRESCRIPTION_PRESETS } from './constants';

describe('sanitizePrescription', () => {
  it('keeps valid settings, including every preset', () => {
    for (const p of Object.values(PRESCRIPTION_PRESETS)) expect(sanitizePrescription(p)).toEqual(p);
  });

  it('gives settings saved before the gust limit existed the default limit', () => {
    const { windGustMax, ...old } = { ...DEFAULT_PRESCRIPTION, tempMax: 85 };
    expect(windGustMax).toBe(25);
    expect(sanitizePrescription(old)).toEqual({ ...DEFAULT_PRESCRIPTION, tempMax: 85 });
  });

  it('replaces damaged values so no limit is silently off', () => {
    expect(sanitizePrescription(null)).toEqual(DEFAULT_PRESCRIPTION);
    expect(sanitizePrescription('x')).toEqual(DEFAULT_PRESCRIPTION);
    expect(sanitizePrescription({ humidityMin: 'low', windSpeedMax: null, tempMax: 9999 })).toEqual(DEFAULT_PRESCRIPTION);
    expect(sanitizePrescription({ humidityMin: 80, humidityMax: 20 })).toEqual(DEFAULT_PRESCRIPTION);
  });
});
