import { describe, it, expect } from 'vitest';
import {
  calculateFFWI,
  calculateFuelMoisture,
  calculateIgnitionProbability,
  determineDispersionCategory,
  assessBurnWindow,
  calculateVentilationIndex,
  equilibriumMoistureContent,
} from './fire-science';

describe('calculateVentilationIndex', () => {
  it('multiplies mixing height (ft) by transport wind (mph)', () => {
    expect(calculateVentilationIndex(4000, 10)).toBe(40000);
    expect(calculateVentilationIndex(0, 10)).toBe(0);
  });

  // Known-answer regression test from live NWS data (grid JAN/76,63,
  // 2026-07-03T00:00Z): mixing height 675 ft, transport wind 6.9 mph.
  // The pre-fix knots interpretation produced 8,632 instead of 4,661.
  it('REGRESSION: matches independently verified live value', () => {
    expect(calculateVentilationIndex(675, 6.905)).toBe(4661);
  });
});

describe('determineDispersionCategory', () => {
  // Categories from the raw Ventilation Index per the Southern Forestry
  // Smoke Management Guidebook. No ad-hoc time-of-day multiplier —
  // diurnal stability is in the NWS mixing height and the Lavdas ADI.
  it('categorizes raw VI into dispersion classes', () => {
    expect(determineDispersionCategory(6000, 10).category).toBe('Excellent'); // 60k
    expect(determineDispersionCategory(4500, 10).category).toBe('Good');      // 45k
    expect(determineDispersionCategory(2500, 10).category).toBe('Fair');      // 25k
    expect(determineDispersionCategory(1500, 10).category).toBe('Poor');      // 15k
    expect(determineDispersionCategory(500, 10).category).toBe('Very Poor');  // 5k
  });

  it('reports the raw ventilation index', () => {
    expect(determineDispersionCategory(6000, 10).ventilationIndex).toBe(60000);
  });

  it('warns against burning in Very Poor conditions', () => {
    expect(determineDispersionCategory(500, 10).description).toContain('Do NOT burn');
  });
});

describe('calculateFFWI — Fosberg (1978) Fire Weather Index', () => {
  it('reaches ~100 at zero moisture and 30 mph wind (calibration point)', () => {
    // EMC is 0 only at rh ~0; use rh=0 -> m=0.03229, eta ~0.9979
    expect(calculateFFWI(70, 0, 30)).toBeGreaterThan(99);
  });

  it('is low in humid, calm conditions', () => {
    expect(calculateFFWI(93, 66, 4)).toBeLessThan(15);
  });

  it('REGRESSION: does not flag classic in-prescription Rx days as extreme', () => {
    // These conditions produced false EXTREME banners under the old
    // pseudo-FFMC (93.6-95.0 on a 92+ alarm threshold)
    expect(calculateFFWI(65, 32, 6)).toBeLessThan(50);  // classic Feb burn day
    expect(calculateFFWI(70, 33, 10)).toBeLessThan(50); // dry spring Rx day
    expect(calculateFFWI(75, 40, 8)).toBeLessThan(50);  // mild Rx day
  });

  it('flags genuinely dangerous fire weather', () => {
    // Very dry, hot, windy: RH 8%, 95F, 25 mph
    expect(calculateFFWI(95, 8, 25)).toBeGreaterThan(50);
  });

  it('increases with wind and dryness', () => {
    expect(calculateFFWI(75, 25, 20)).toBeGreaterThan(calculateFFWI(75, 25, 10));
    expect(calculateFFWI(75, 15, 10)).toBeGreaterThan(calculateFFWI(75, 45, 10));
  });
});

describe('equilibriumMoistureContent', () => {
  it('matches the Simard branch values used by calculateFuelMoisture', () => {
    expect(equilibriumMoistureContent(70, 5)).toBeCloseTo(1.235, 2);
    expect(equilibriumMoistureContent(70, 30)).toBeCloseTo(5.996, 2);
    expect(equilibriumMoistureContent(70, 80)).toBeCloseTo(16.06, 1);
  });
});

describe('assessBurnWindow', () => {
  it('scores ideal conditions as 100 / Excellent', () => {
    // temp 70 (40-80), RH 40 (30-55), wind 8 (4-15), gust 10, mix 3000, VI 45k
    const r = assessBurnWindow(70, 40, 8, 10, 3000, 45000);
    expect(r.score).toBe(100);
    expect(r.quality).toBe('Excellent');
  });

  it('penalizes gusts above 25 mph', () => {
    const calm = assessBurnWindow(70, 40, 8, 10, 3000, 45000);
    const gusty = assessBurnWindow(70, 40, 8, 30, 3000, 45000);
    expect(calm.score - gusty.score).toBe(15);
  });

  it('scales VI score between 20k and 40k', () => {
    const r = assessBurnWindow(70, 40, 8, 10, 3000, 30000);
    expect(r.score).toBe(88); // 75 + 25 * (10000/20000) = 87.5, rounded
  });

  it('penalizes very low mixing height', () => {
    const high = assessBurnWindow(70, 40, 8, 10, 3000, 45000);
    const low = assessBurnWindow(70, 40, 8, 10, 1000, 45000);
    expect(high.score - low.score).toBe(10);
  });

  it('scores hostile conditions as 0 / Poor', () => {
    const r = assessBurnWindow(95, 70, 25, 35, 500, 5000);
    expect(r.score).toBe(0);
    expect(r.quality).toBe('Poor');
  });

  it('maps score bands to quality labels', () => {
    expect(assessBurnWindow(70, 40, 8, 10, 3000, 45000).quality).toBe('Excellent'); // 100
    expect(assessBurnWindow(70, 40, 8, 30, 3000, 45000).quality).toBe('Good');      // 85
    expect(assessBurnWindow(70, 40, 2, 10, 3000, 20000).quality).toBe('Fair');      // 50
    expect(assessBurnWindow(70, 62, 2, 10, 3000, 20000).quality).toBe('Marginal');  // ~32
    expect(assessBurnWindow(95, 70, 25, 35, 500, 5000).quality).toBe('Poor');       // 0
  });
});

describe('calculateFuelMoisture (Simard EMC)', () => {
  it('uses the low-humidity branch (RH <= 10)', () => {
    // emc = 0.03229 + 0.281073*5 - 0.000578*5*70 = 1.2354
    const fm = calculateFuelMoisture(70, 5, 3);
    expect(fm.oneHour).toBeCloseTo(1.24, 1);
  });

  it('uses the mid-humidity branch (10 < RH <= 50)', () => {
    // emc = 2.22749 + 0.160107*30 - 0.01478*70 = 5.996
    const fm = calculateFuelMoisture(70, 30, 3);
    expect(fm.oneHour).toBeCloseTo(6.0, 1);
  });

  it('uses the high-humidity branch (RH > 50)', () => {
    // emc = 21.0606 + 0.005565*6400 - 0.00035*80*70 - 0.483199*80 = 16.06
    const fm = calculateFuelMoisture(70, 80, 3);
    expect(fm.oneHour).toBeCloseTo(16.06, 1);
  });

  it('clamps all values to the 1-35% range', () => {
    const dry = calculateFuelMoisture(110, 2, 60);
    expect(dry.oneHour).toBeGreaterThanOrEqual(1);
    const wet = calculateFuelMoisture(40, 100, 0);
    expect(wet.hundredHour).toBeLessThanOrEqual(35);
  });

  it('dries larger fuels toward EMC as days since rain increase', () => {
    const recent = calculateFuelMoisture(70, 30, 0);
    const dried = calculateFuelMoisture(70, 30, 30);
    expect(dried.tenHour).toBeLessThan(recent.tenHour);
    expect(dried.hundredHour).toBeLessThan(recent.hundredHour);
    // After a long dry spell, 10-hr fuels approach the 1-hr EMC
    expect(dried.tenHour).toBeCloseTo(dried.oneHour, 0);
  });
});

describe('10- and 100-hour timelag drying', () => {
  // 75 F, 35% RH: EMC 6.72%
  it('closes 63% of the gap to EMC per timelag', () => {
    const fm = calculateFuelMoisture(75, 35, 3); // 72 hours
    expect(fm.tenHour).toBeCloseTo(6.7, 1); // 6.72 + 18.28 e^-7.2
    expect(fm.hundredHour).toBeCloseTo(22.9, 1); // 6.72 + 33.28 e^-0.72
    expect(calculateFuelMoisture(75, 35, 7).hundredHour).toBeCloseTo(12.9, 1);
  });

  it('starts wet on the day of rain', () => {
    expect(calculateFuelMoisture(75, 35, 0)).toMatchObject({ tenHour: 25, hundredHour: 35 });
  });
});

describe('calculateIgnitionProbability (NWCG Table 12)', () => {
  it('matches the published table', () => {
    // [temp, moisture, sky %, expected]
    const cases: [number, number, number, number][] = [
      [85, 5, 0, 70], [75, 6, 80, 50], [75, 6, 0, 60], [75, 10, 0, 30], [75, 10, 80, 30],
      [112, 3, 0, 100], [112, 3, 90, 90], [35, 4, 0, 60], [45, 4, 90, 60], [45, 4, 0, 70],
      [95, 12, 0, 30], [95, 12, 90, 20], [65, 14, 0, 20], [65, 14, 90, 10], [55, 17, 0, 10],
    ];
    for (const [t, m, sky, want] of cases) expect([t, m, sky, calculateIgnitionProbability(t, m, sky)]).toEqual([t, m, sky, want]);
  });

  it('uses the end rows and columns outside the table, and the unshaded side when cloud is unknown', () => {
    expect(calculateIgnitionProbability(20, 1, 0)).toBe(80);
    expect(calculateIgnitionProbability(130, 30, 0)).toBe(10);
    expect(calculateIgnitionProbability(75, 6, null)).toBe(60);
  });

  it('never rises as fuel gets wetter or the air cooler', () => {
    for (const sky of [0, 100]) {
      for (let t = 30; t <= 110; t += 10) {
        for (let m = 3; m <= 17; m++) {
          expect(calculateIgnitionProbability(t, m, sky)).toBeLessThanOrEqual(calculateIgnitionProbability(t, m - 1, sky));
          if (t > 30) expect(calculateIgnitionProbability(t - 10, m, sky)).toBeLessThanOrEqual(calculateIgnitionProbability(t, m, sky));
        }
      }
    }
  });
});
