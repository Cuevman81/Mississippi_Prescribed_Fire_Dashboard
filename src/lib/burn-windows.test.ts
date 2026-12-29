import { describe, expect, it } from 'vitest';
import { burnWindowRestrictions, findBurnWindows, hourBlockers, localMidnight, rxViolations, vetoesForWindow } from './burn-windows';
import { DEFAULT_PRESCRIPTION } from './constants';
import type { AlertInfo, AQIForecast, HourlyForecast } from './types';
import type { LocationBanStatus } from './burn-bans';

const rx = DEFAULT_PRESCRIPTION; // RH 30-55, wind 4-15, temp 40-80, VI >= 20,000
const inRx = {
  temp: 60, humidity: 40, windSpeed: 8, windGust: 12, ventilationIndex: 40000,
  precipChance: 0, rainLikely: false, thunder: 'none', mfcPermit: 'n/a',
} as const;

const alert = (event: string, ends: string | null = null, expires = ''): AlertInfo =>
  ({ event, headline: '', description: '', severity: 'Severe', onset: '', expires, ends });
const ban = (effect: LocationBanStatus['effect'], message = `${effect} message`): LocationBanStatus =>
  ({ effect, county: 'Hinds', ban: null, message });

describe('rxViolations', () => {
  it('is empty for an hour inside every limit, including the limits themselves', () => {
    expect(rxViolations(inRx, rx)).toEqual([]);
    expect(rxViolations({ ...inRx, temp: 40, humidity: 55, windSpeed: 15, ventilationIndex: 20000 }, rx)).toEqual([]);
  });

  it('names each limit an hour breaks', () => {
    expect(rxViolations({ ...inRx, temp: 85, humidity: 25, windSpeed: 2, ventilationIndex: 10000 }, rx))
      .toEqual(['High Temp', 'Low RH', 'Low Wind', 'Low VI']);
    expect(rxViolations({ ...inRx, temp: 35, humidity: 70, windSpeed: 20 }, rx))
      .toEqual(['Low Temp', 'High RH', 'High Wind']);
  });

  it('uses the custom prescription, not the fixed burn-quality thresholds', () => {
    // 50% RH scores full marks in assessBurnWindow, but is too wet for this Rx
    expect(rxViolations({ ...inRx, humidity: 50 }, { ...rx, humidityMax: 45 })).toEqual(['High RH']);
  });
});

describe('burnWindowRestrictions', () => {
  const base = { alerts: [], alertsAvailable: true, burnBanStatus: ban('none'), burnBansLoaded: true };

  it('has nothing to say when alerts were checked and there is no ban', () => {
    expect(burnWindowRestrictions(base)).toEqual({ vetoes: [], notes: [], unconfirmed: [] });
  });

  it('vetoes on an active NWS critical fire weather alert, once per event type', () => {
    const r = burnWindowRestrictions({
      ...base,
      alerts: [alert('Red Flag Warning'), alert('Red Flag Warning'), alert('Wind Advisory')],
    });
    expect(r.vetoes).toEqual([{ message: 'NWS Red Flag Warning in effect', until: null }]);
    expect(r.notes).toEqual([]);
  });

  it('vetoes on a ban that does not exempt certified burn managers', () => {
    const r = burnWindowRestrictions({ ...base, burnBanStatus: ban('restricted', 'Hinds County burn ban — certified burn managers NOT exempt') });
    expect(r.vetoes).toEqual([{ message: 'Hinds County burn ban — certified burn managers NOT exempt', until: null }]);
  });

  it('notes, but does not veto, an exempting ban or an unknown ban status', () => {
    expect(burnWindowRestrictions({ ...base, burnBanStatus: ban('warning') })).toEqual({ vetoes: [], notes: ['warning message'], unconfirmed: [] });
    expect(burnWindowRestrictions({ ...base, burnBanStatus: ban('unknown') })).toEqual({ vetoes: [], notes: ['unknown message'], unconfirmed: ['unknown message'] });
  });

  it('says the ban check is still running before the first answer', () => {
    const r = burnWindowRestrictions({ ...base, burnBanStatus: ban('unknown'), burnBansLoaded: false });
    expect(r.notes).toEqual(['Checking county burn bans…']);
  });

  it('fails closed when the NWS alert check failed', () => {
    const r = burnWindowRestrictions({ ...base, alertsAvailable: false });
    expect(r.notes).toEqual(['NWS alerts could not be checked — verify at weather.gov']);
  });
});

describe('vetoesForWindow', () => {
  const base = { alerts: [], alertsAvailable: true, burnBanStatus: ban('none'), burnBansLoaded: true };
  const t = (iso: string) => Date.parse(iso);
  // Live NWS Red Flag Warning for Jackson, 2026-10-17: expires 3:45 PM, ends 7 PM CDT
  const rfw = alert('Red Flag Warning', '2026-10-17T19:00:00-05:00', '2026-10-17T15:45:00-05:00');

  it("covers windows that start before the alert's end, not later ones", () => {
    const r = burnWindowRestrictions({ ...base, alerts: [rfw] });
    expect(vetoesForWindow(r, t('2026-10-17T16:00:00-05:00'))).toHaveLength(1); // after expires, before ends
    expect(vetoesForWindow(r, t('2026-10-17T18:00:00-05:00'))).toHaveLength(1);
    expect(vetoesForWindow(r, t('2026-10-17T19:00:00-05:00'))).toHaveLength(0);
    expect(vetoesForWindow(r, t('2026-10-18T11:00:00-05:00'))).toHaveLength(0);
  });

  it('covers every window when the alert has no usable end time', () => {
    for (const ends of [null, '', 'not a date']) {
      const r = burnWindowRestrictions({ ...base, alerts: [alert('Fire Weather Watch', ends)] });
      expect(vetoesForWindow(r, t('2026-10-20T11:00:00-05:00'))).toHaveLength(1);
    }
  });

  it('keeps the latest end when the same event is issued more than once', () => {
    const later = alert('Red Flag Warning', '2026-10-18T19:00:00-05:00');
    const r = burnWindowRestrictions({ ...base, alerts: [rfw, later] });
    expect(r.vetoes).toEqual([{ message: 'NWS Red Flag Warning in effect', until: t('2026-10-18T19:00:00-05:00') }]);
    const open = burnWindowRestrictions({ ...base, alerts: [rfw, alert('Red Flag Warning', null)] });
    expect(open.vetoes[0].until).toBeNull();
  });

  it('a ban covers every window', () => {
    const r = burnWindowRestrictions({ ...base, alerts: [rfw], burnBanStatus: ban('restricted', 'ban') });
    expect(vetoesForWindow(r, t('2026-10-20T11:00:00-05:00')).map((v) => v.message)).toEqual(['ban']);
  });
});

describe('rxViolations: hazards and missing data', () => {
  it('rules out gusts, storms and likely rain', () => {
    expect(rxViolations({ ...inRx, windGust: 26 }, rx)).toEqual(['High Gusts']);
    expect(rxViolations({ ...inRx, windGust: 25 }, rx)).toEqual([]);
    expect(rxViolations({ ...inRx, thunder: 'yes' }, rx)).toEqual(['Thunderstorms']);
    expect(rxViolations({ ...inRx, thunder: 'slight' }, rx)).toEqual([]);
    expect(rxViolations({ ...inRx, precipChance: 50 }, rx)).toEqual(['Rain Likely']);
    expect(rxViolations({ ...inRx, precipChance: 49 }, rx)).toEqual([]);
    expect(rxViolations({ ...inRx, rainLikely: true }, rx)).toEqual(['Rain Likely']);
  });

  it('rules out hours whose dispersion or rain data is missing', () => {
    expect(rxViolations({ ...inRx, ventilationIndex: null }, rx)).toEqual(['No VI Data']);
    expect(rxViolations({ ...inRx, precipChance: null }, rx)).toEqual(['No Rain Data']);
    expect(rxViolations({ ...inRx, thunder: 'unknown' }, rx)).toEqual(['No Rain Data']);
    expect(rxViolations({ ...inRx, windGust: null }, rx)).toEqual([]); // noted on the card instead
  });

  it("applies MFC's minimums and the 25% RH floor in Mississippi only", () => {
    expect(rxViolations({ ...inRx, mfcPermit: 'not-met' }, rx)).toEqual(['Below MFC Min']);
    expect(rxViolations({ ...inRx, mfcPermit: 'borderline' }, rx)).toEqual(['Below MFC Min']);
    for (const m of ['met', 'night', 'n/a'] as const) expect(rxViolations({ ...inRx, mfcPermit: m }, rx)).toEqual([]);
    const dryRx = { ...rx, humidityMin: 15 };
    expect(rxViolations({ ...inRx, humidity: 22, mfcPermit: 'met' }, dryRx)).toEqual(['RH Under 25%']);
    expect(rxViolations({ ...inRx, humidity: 22 }, dryRx)).toEqual([]);
  });
});

describe('findBurnWindows', () => {
  const t0 = Date.parse('2026-12-29T16:00:00Z');
  const hour = (h: number, over: Partial<HourlyForecast> = {}) =>
    ({ ...inRx, time: new Date(t0 + h * 3600000).toISOString(), ...over }) as HourlyForecast;
  const starts = (w: HourlyForecast[][]) => w.map((x) => [(Date.parse(x[0].time) - t0) / 3600000, x.length]);

  it('splits runs at failing hours and at gaps in the forecast, and drops single hours', () => {
    const hours = [hour(0), hour(1), hour(2, { thunder: 'yes' }), hour(3), hour(4, { ventilationIndex: null }), hour(5), hour(6), hour(8), hour(9)];
    expect(starts(findBurnWindows(hours, rx))).toEqual([[0, 2], [5, 2], [8, 2]]);
  });

  it('honours the hour filter', () => {
    const hours = [0, 1, 2, 3].map((h) => hour(h));
    expect(starts(findBurnWindows(hours, rx, (h) => Date.parse(h.time) >= t0 + 2 * 3600000))).toEqual([[2, 2]]);
  });

  it('hourBlockers puts a veto first', () => {
    const restrictions = { vetoes: [{ message: 'x', until: null }], notes: [], unconfirmed: [] };
    expect(hourBlockers(hour(0, { thunder: 'yes' }), rx, restrictions)).toEqual(['Vetoed', 'Thunderstorms']);
  });
});

describe('Ozone Action Days', () => {
  const day = (over: Partial<AQIForecast> = {}) =>
    ({ dateForecast: '2026-08-10', parameterName: 'O3', actionDay: true, ...over }) as AQIForecast;
  const run = (county: string | null, forecast: AQIForecast[]) => burnWindowRestrictions({
    alerts: [], alertsAvailable: true, burnBansLoaded: true, aqiForecast: forecast,
    burnBanStatus: { effect: 'none', county, ban: null, message: '' },
  });

  it('vetoes that day only, in the four counties MFC names', () => {
    const r = run('De Soto', [day()]);
    expect(r.vetoes).toHaveLength(1);
    expect(r.vetoes[0].message).toBe('Ozone Action Day 8/10 in DeSoto County: burning prohibited');
    expect(vetoesForWindow(r, Date.parse('2026-08-09T23:00:00-05:00'))).toHaveLength(0);
    expect(vetoesForWindow(r, Date.parse('2026-08-10T00:00:00-05:00'))).toHaveLength(1);
    expect(vetoesForWindow(r, Date.parse('2026-08-11T00:00:00-05:00'))).toHaveLength(0);
    for (const c of ['Hancock', 'Harrison', 'Jackson']) expect(run(c, [day()]).vetoes).toHaveLength(1);
  });

  it('ignores other counties, other pollutants and ordinary days', () => {
    expect(run('Hinds', [day()]).vetoes).toEqual([]);
    expect(run(null, [day()]).vetoes).toEqual([]);
    expect(run('Harrison', [day({ parameterName: 'PM2.5' }), day({ actionDay: false })]).vetoes).toEqual([]);
  });

  it('covers a longer window that runs into the day', () => {
    const r = run('Harrison', [day()]);
    const evening = Date.parse('2026-08-09T20:00:00-05:00');
    expect(vetoesForWindow(r, evening, evening + 4 * 3600000)).toHaveLength(0); // ends at midnight
    expect(vetoesForWindow(r, evening, evening + 5 * 3600000)).toHaveLength(1);
  });

  it('will not confirm the day without an ozone forecast in ozone season', () => {
    const check = (county: string, when: string, aqiForecast: AQIForecast[] = []) => burnWindowRestrictions({
      alerts: [], alertsAvailable: true, burnBansLoaded: true, aqiForecast, now: Date.parse(when),
      burnBanStatus: { effect: 'none', county, ban: null, message: '' },
    }).unconfirmed.length;
    expect(check('Harrison', '2026-08-10T15:00:00Z')).toBe(1);
    // PM2.5 alone doesn't answer it; today's ozone forecast does
    expect(check('Harrison', '2026-08-10T15:00:00Z', [day({ parameterName: 'PM2.5' })])).toBe(1);
    expect(check('Harrison', '2026-08-10T15:00:00Z', [day({ actionDay: false })])).toBe(0);
    expect(check('Harrison', '2026-12-29T15:00:00Z')).toBe(0);
    expect(check('Hinds', '2026-08-10T15:00:00Z')).toBe(0);
  });

  it('localMidnight handles both clock changes', () => {
    expect(new Date(localMidnight('2026-03-08', 'America/Chicago')).toISOString()).toBe('2026-03-08T06:00:00.000Z');
    expect(new Date(localMidnight('2026-03-09', 'America/Chicago')).toISOString()).toBe('2026-03-09T05:00:00.000Z');
    expect(new Date(localMidnight('2026-11-01', 'America/Chicago')).toISOString()).toBe('2026-11-01T05:00:00.000Z');
    expect(new Date(localMidnight('2026-11-02', 'America/Chicago')).toISOString()).toBe('2026-11-02T06:00:00.000Z');
  });
});
