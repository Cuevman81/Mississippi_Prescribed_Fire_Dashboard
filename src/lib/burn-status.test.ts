import { describe, expect, it } from 'vitest';
import { describeMFCPermit, evaluateBurnStatus, freshObservation } from './burn-status';
import { DEFAULT_PRESCRIPTION } from './constants';
import type { HourlyForecast, StationObservation } from './types';
import { burnWindowRestrictions, type WindowRestrictions } from './burn-windows';
import { banStatusForLocation, type BurnBanResult } from './burn-bans';

const NOW = Date.parse('2026-12-29T18:00:00Z');
const HOUR = {
  time: new Date(NOW).toISOString(), temp: 64, humidity: 42, windSpeed: 8, windGust: 12, ventilationIndex: 45000,
  precipChance: 0, rainLikely: false, thunder: 'none', mfcPermit: 'met', mixingHeight: 4265, transportWindSpeedMs: 7.2,
} as HourlyForecast;
const STATION = {
  stationId: 'GPT', stationName: 'GULFPORT', temp: 66, humidity: 40.4, windSpeed: 9, windGust: null, weatherCodes: '',
  time: new Date(NOW - 20 * 60000).toISOString(),
} as StationObservation;
const CLEAR: WindowRestrictions = { vetoes: [], notes: [], unconfirmed: [] };

const run = (over: Partial<Parameters<typeof evaluateBurnStatus>[0]> = {}) => evaluateBurnStatus({
  hour: HOUR, hourIsCurrent: true, forecastFetchedAt: NOW, station: STATION, rx: DEFAULT_PRESCRIPTION, restrictions: CLEAR, now: NOW, ...over,
});
const hour = (over: Partial<HourlyForecast>) => run({ hour: { ...HOUR, ...over } });
const station = (over: Partial<StationObservation>) => run({ station: { ...STATION, ...over } });

describe('evaluateBurnStatus', () => {
  it('is green when the forecast and the station both pass', () => {
    expect(run()).toEqual({ level: 'go', reasons: [], notes: [], usedStation: true });
  });

  it('REGRESSION: the measured weather can stop a burn the forecast allows', () => {
    // The audit case: 78 F, 17% RH, 28 mph gusting 41 beside a green card
    const r = station({ temp: 78, humidity: 17, windSpeed: 28, windGust: 41 });
    expect(r.level).toBe('caution');
    expect(r.reasons).toEqual([
      'Measured RH too low (17% < 30%)', 'Measured wind too high (28 mph > 15 mph)', 'Measured gusts too high (41 mph > 25 mph)',
      'RH under 25%: NWS Jackson lists no prescribed burning below this',
    ]);
  });

  it('REGRESSION: rain, storms and gusts stop a burn', () => {
    expect(hour({ thunder: 'yes', precipChance: 100, windGust: 50 }).reasons).toEqual([
      'Forecast gusts too high (50 mph > 25 mph)', 'Thunderstorms in the forecast', 'Rain chance 100%',
    ]);
    expect(hour({ rainLikely: true }).reasons).toEqual(['Rain likely in the forecast']);
    expect(station({ weatherCodes: '-RA' }).reasons).toEqual(['Rain reported at the station']);
    expect(station({ weatherCodes: 'TSRA' }).reasons).toEqual(['Thunderstorm reported at the station']);
  });

  it('REGRESSION: missing NWS data is never green', () => {
    expect(hour({ ventilationIndex: null }).level).toBe('caution');
    expect(hour({ precipChance: null }).level).toBe('caution');
    expect(hour({ thunder: 'unknown' }).level).toBe('caution');
    expect(run({ hour: undefined }).level).toBe('caution');
    expect(run({ hourIsCurrent: false }).reasons).toEqual(['No forecast for the current hour']);
  });

  it('REGRESSION: an old forecast is never green', () => {
    expect(run({ forecastFetchedAt: NOW - 3 * 3600000 }).level).toBe('go');
    expect(run({ forecastFetchedAt: NOW - 4 * 3600000 }).reasons).toEqual(['Forecast is 4 hours old: search again to refresh']);
  });

  it('blocks green below, or borderline with, MFC day-permit minimums', () => {
    expect(hour({ mfcPermit: 'not-met' }).reasons).toEqual(['Below MFC day-permit minimums']);
    expect(hour({ mfcPermit: 'borderline' }).reasons).toEqual(['Borderline for an MFC day permit']);
    expect(hour({ mfcPermit: 'n/a' }).level).toBe('go');
    expect(hour({ mfcPermit: 'night' }).level).toBe('go');
  });

  it('blocks green while any safety check is unconfirmed, but not for an exempting ban', () => {
    expect(run({ restrictions: { vetoes: [], notes: ['x'], unconfirmed: ['x'] } })).toMatchObject({ level: 'caution', reasons: ['x'] });
    expect(run({ restrictions: { vetoes: [], notes: ['exempting ban'], unconfirmed: [] } }).level).toBe('go');
  });

  it('a county ban: amber when exemptions are unreadable, green only if burn managers are exempt', () => {
    const level = (exemptions: number[] | null) => {
      const report = { available: true, stale: false, bannedCounties: [{ name: 'Hinds', mfcBan: false, exemptions }] } as unknown as BurnBanResult;
      const restrictions = burnWindowRestrictions({
        alerts: [], alertsAvailable: true, burnBansLoaded: true, now: NOW, burnBanStatus: banStatusForLocation(report, 'Hinds'),
      });
      return run({ restrictions }).level;
    };
    expect(level(null)).toBe('caution');
    expect(level([1, 2])).toBe('go');
    expect(level([1])).toBe('veto');
  });

  it('vetoes on any listed alert, even past its end time, but a dated veto only on its day', () => {
    const veto = (v: object) => run({ restrictions: { ...CLEAR, vetoes: [{ message: 'v', until: null, ...v }] } }).level;
    expect(veto({})).toBe('veto');
    expect(veto({ until: NOW - 1 })).toBe('veto');
    expect(veto({ from: NOW + 1, until: NOW + 2 })).toBe('go');
    expect(veto({ from: NOW - 1, until: NOW + 2 })).toBe('veto');
    expect(veto({ from: NOW - 2, until: NOW - 1 })).toBe('go');
  });

  it('says so when it has no recent station reading, or an incomplete one', () => {
    const old = station({ time: new Date(NOW - 3 * 3600000).toISOString(), humidity: 5 });
    expect(old).toMatchObject({ level: 'go', usedStation: false });
    expect(old.notes[0]).toMatch(/forecast only/);
    expect(station({ humidity: null }).notes).toEqual(['The station did not report humidity, so only the forecast was checked for that.']);
  });

  it('notes a slight storm chance and missing gusts without blocking', () => {
    const r = hour({ thunder: 'slight', windGust: null });
    expect(r.level).toBe('go');
    expect(r.notes).toHaveLength(2);
  });
});

describe('freshObservation', () => {
  it('drops readings over 2 hours old or with no usable time', () => {
    expect(freshObservation(STATION, NOW)).toBe(STATION);
    expect(freshObservation(STATION, NOW + 2 * 3600000)).toBeNull();
    expect(freshObservation({ ...STATION, time: '' }, NOW)).toBeNull();
    expect(freshObservation(null, NOW)).toBeNull();
  });
});

describe('describeMFCPermit', () => {
  it('shows the values in the units MFC uses, and nothing outside Mississippi', () => {
    expect(describeMFCPermit(HOUR)).toMatchObject({ label: 'Met', tone: 'good' });
    expect(describeMFCPermit(HOUR)!.detail).toBe('Mixing height 1,300 m, transport wind 7.2 m/s. MFC needs 500 m with 4 m/s, or 890 m with 3 m/s.');
    expect(describeMFCPermit({ ...HOUR, mfcPermit: 'n/a' })).toBeNull();
    expect(describeMFCPermit({ ...HOUR, mfcPermit: 'unknown', mixingHeight: null })!.tone).toBe('warn');
  });
});
