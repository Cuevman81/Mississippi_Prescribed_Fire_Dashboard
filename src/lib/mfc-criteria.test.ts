import { describe, expect, it } from 'vitest';
import { checkMFCPermit } from './mfc-criteria';

const check = (mixingHeightM: number | null, transportWindMs: number | null, over = {}) =>
  checkMFCPermit({ inMississippi: true, isDay: true, mixingHeightM, transportWindMs, ...over });

describe('checkMFCPermit (MFC 2022 guidelines, p. 2)', () => {
  it('accepts either pair of minimums', () => {
    expect(check(500, 4)).toBe('met');
    expect(check(890, 3)).toBe('met');
    expect(check(2000, 10)).toBe('met');
  });

  it('refuses when either value is short', () => {
    expect(check(380, 7)).toBe('not-met'); // the audit case: VI 20,142 ft-mph, once shown green
    expect(check(499, 10)).toBe('not-met');
    expect(check(3000, 2.9)).toBe('not-met');
    expect(check(889, 3.4)).toBe('not-met');
  });

  it("calls the gap between MFC's two published wind figures borderline", () => {
    expect(check(500, 3.5)).toBe('borderline');
    expect(check(800, 3.9)).toBe('borderline');
    expect(check(890, 3.5)).toBe('met');
  });

  it('is not judged at night, outside Mississippi, or without data', () => {
    expect(check(200, 1, { isDay: false })).toBe('night');
    expect(check(200, 1, { inMississippi: false })).toBe('n/a');
    expect(check(null, 5)).toBe('unknown');
    expect(check(900, null)).toBe('unknown');
  });
});
