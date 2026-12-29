import { describe, expect, it } from 'vitest';
import { convertPermitWeather } from './permits';

describe('convertPermitWeather', () => {
  it('REGRESSION: converts metres and m/s before grading', () => {
    // A Newton County permit, 2026-12-29: 1,420 m and 7 m/s. Read as ft and
    // mph this was VI 9,940, "Poor (Trapping)".
    expect(convertPermitWeather('7', '1420')).toEqual({
      windSpeed: 15.7, mixingHeight: 4659, ventilationIndex: 72950, dispersionQuality: 'Good (Clearing)',
    });
  });

  it("grades MFC's own permit minimums as Poor or Fair, not Good", () => {
    expect(convertPermitWeather(3, 890)).toMatchObject({ ventilationIndex: 19595, dispersionQuality: 'Poor (Trapping)' });
    expect(convertPermitWeather(4, 1000)).toMatchObject({ ventilationIndex: 29356, dispersionQuality: 'Fair' });
  });

  it('leaves blanks blank instead of grading them Poor', () => {
    for (const blank of [null, undefined, '', '0', 'n/a']) {
      expect(convertPermitWeather(blank, 1000)).toMatchObject({ windSpeed: null, ventilationIndex: null, dispersionQuality: 'Not recorded' });
      expect(convertPermitWeather(5, blank)).toMatchObject({ mixingHeight: null, ventilationIndex: null, dispersionQuality: 'Not recorded' });
    }
  });
});
