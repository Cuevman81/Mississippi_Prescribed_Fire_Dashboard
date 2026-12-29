// ============================================================
// Shared rules for the burn-window finders and the heatmap:
// which prescription limits an hour breaks, and which NWS veto
// alerts or county burn bans override a window that otherwise
// fits the prescription.
// ============================================================

import type { AlertInfo, AQIForecast, HourlyForecast, PrescriptionParams } from './types';
import { CRITICAL_FIRE_ALERTS, OZONE_ACTION_DAY_COUNTIES, RAIN_CHANCE_MAX } from './constants';
import { MS_MIN_RH } from './mfc-criteria';
import type { LocationBanStatus } from './burn-bans';

type CheckedFields = Pick<
  HourlyForecast,
  | 'temp' | 'humidity' | 'windSpeed' | 'windGust' | 'ventilationIndex'
  | 'precipChance' | 'rainLikely' | 'thunder' | 'mfcPermit'
>;

/**
 * Short labels for everything that rules an hour out: the prescription limits,
 * rain or storms, MFC's permit minimums (Mississippi, daytime), and NWS data
 * that is missing. Empty = the hour passes every check. Missing gusts don't
 * rule an hour out; the status card notes them.
 */
export function rxViolations(h: CheckedFields, rx: PrescriptionParams): string[] {
  const reasons: string[] = [];
  if (h.temp < rx.tempMin) reasons.push('Low Temp');
  if (h.temp > rx.tempMax) reasons.push('High Temp');
  if (h.humidity < rx.humidityMin) reasons.push('Low RH');
  if (h.humidity > rx.humidityMax) reasons.push('High RH');
  if (h.windSpeed < rx.windSpeedMin) reasons.push('Low Wind');
  if (h.windSpeed > rx.windSpeedMax) reasons.push('High Wind');
  if (h.windGust !== null && h.windGust > rx.windGustMax) reasons.push('High Gusts');
  if (h.ventilationIndex === null) reasons.push('No VI Data');
  else if (h.ventilationIndex < rx.minVentilationIndex) reasons.push('Low VI');
  if (h.thunder === 'yes') reasons.push('Thunderstorms');
  if (h.rainLikely || (h.precipChance !== null && h.precipChance >= RAIN_CHANCE_MAX)) reasons.push('Rain Likely');
  if (h.precipChance === null || h.thunder === 'unknown') reasons.push('No Rain Data');
  if (h.mfcPermit === 'not-met' || h.mfcPermit === 'borderline') reasons.push('Below MFC Min');
  if (h.mfcPermit !== 'n/a' && h.humidity < MS_MIN_RH && !reasons.includes('Low RH')) reasons.push('RH Under 25%');
  return reasons;
}

/** Everything ruling out an hour: vetoes in force then, plus the checks it fails */
export function hourBlockers(
  h: CheckedFields & Pick<HourlyForecast, 'time'>,
  rx: PrescriptionParams,
  restrictions: WindowRestrictions
): string[] {
  const vetoed = vetoesForWindow(restrictions, Date.parse(h.time)).length > 0;
  return [...(vetoed ? ['Vetoed'] : []), ...rxViolations(h, rx)];
}

/** Runs of `minHours` or more consecutive hours that pass every check */
export function findBurnWindows(
  hours: HourlyForecast[],
  rx: PrescriptionParams,
  include: (h: HourlyForecast) => boolean = () => true,
  minHours = 2
): HourlyForecast[][] {
  const windows: HourlyForecast[][] = [];
  let run: HourlyForecast[] = [];
  const flush = () => {
    if (run.length >= minHours) windows.push(run);
    run = [];
  };
  for (const h of hours) {
    if (!include(h) || rxViolations(h, rx).length > 0) { flush(); continue; }
    // A gap in the forecast ends the run
    if (run.length && Date.parse(h.time) - Date.parse(run[run.length - 1].time) > 3600000) flush();
    run.push(h);
  }
  flush();
  return windows;
}

export interface Veto {
  message: string;
  /** When an NWS alert's hazard ends (ms). Null for bans and for alerts
   *  without an end time: those cover every window. */
  until: number | null;
  /** Start (ms) of a veto that hasn't begun, e.g. tomorrow's Ozone Action Day */
  from?: number;
}

export interface WindowRestrictions {
  /** Burning is off: an active NWS veto alert, or a ban that doesn't exempt certified burn managers */
  vetoes: Veto[];
  /** Not a veto, but the burner must check before relying on a window */
  notes: string[];
  /** The notes that say a safety check didn't finish. The status card must not
   *  show green while any are present. */
  unconfirmed: string[];
}

/**
 * What overrides the forecast windows right now. An NWS veto alert covers
 * every window that starts before the hazard's `ends` time (never the
 * earlier `expires`, which is only when the message lapses). A burn ban is
 * current status with no end date, so it covers every window.
 */
export function burnWindowRestrictions(opts: {
  alerts: AlertInfo[];
  alertsAvailable: boolean;
  burnBanStatus: LocationBanStatus;
  /** false while the first burn ban check is still in flight */
  burnBansLoaded: boolean;
  aqiForecast?: AQIForecast[];
  timeZone?: string;
  now?: number;
}): WindowRestrictions {
  const { alerts, alertsAvailable, burnBanStatus, burnBansLoaded, aqiForecast = [], timeZone = 'America/Chicago', now = Date.now() } = opts;
  const notes: string[] = [];
  const unconfirmed: string[] = [];

  // One veto per event type, lasting as long as its latest-ending alert
  const byEvent = new Map<string, number | null>();
  for (const a of alerts) {
    if (!(CRITICAL_FIRE_ALERTS as readonly string[]).includes(a.event)) continue;
    const parsed = a.ends ? Date.parse(a.ends) : NaN;
    const ends = Number.isNaN(parsed) ? null : parsed;
    const prev = byEvent.get(a.event);
    if (prev === undefined) byEvent.set(a.event, ends);
    else if (prev !== null) byEvent.set(a.event, ends === null ? null : Math.max(prev, ends));
  }
  const vetoes: Veto[] = [...byEvent].map(([event, until]) => ({ message: `NWS ${event} in effect`, until }));
  if (!alertsAvailable) unconfirmed.push('NWS alerts could not be checked — verify at weather.gov');

  switch (burnBanStatus.effect) {
    case 'restricted':
      vetoes.push({ message: burnBanStatus.message, until: null });
      break;
    case 'warning':
      // Unreadable exemptions: not a veto, but no green until the order is checked
      (burnBanStatus.ban?.exemptions === null ? unconfirmed : notes).push(burnBanStatus.message);
      break;
    case 'unknown':
      unconfirmed.push(burnBansLoaded ? burnBanStatus.message : 'Checking county burn bans…');
      break;
  }

  const ozoneCounty = ozoneActionDayCounty(burnBanStatus.county);
  if (ozoneCounty) {
    vetoes.push(...ozoneActionDayVetoes(aqiForecast, ozoneCounty, timeZone));
    const today = new Date(now).toLocaleDateString('en-CA', { timeZone });
    const month = Number(today.slice(5, 7));
    const haveToday = aqiForecast.some((f) => f.dateForecast === today && isOzone(f));
    // Not loaded, failed, or not issued: none of them means "not an action day"
    if (!haveToday && month >= 3 && month <= 10) {
      unconfirmed.push(`Ozone Action Day not confirmed for ${ozoneCounty} County — check airnow.gov`);
    }
  }
  return { vetoes, notes: [...unconfirmed, ...notes], unconfirmed };
}

const isOzone = (f: AQIForecast) => /^(o3|ozone)$/i.test(f.parameterName);

function ozoneActionDayCounty(county: string | null): string | undefined {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  return OZONE_ACTION_DAY_COUNTIES.find((c) => county !== null && key(c) === key(county));
}

/**
 * MFC's 2022 guidelines (p. 2) prohibit burning in DeSoto, Hancock, Harrison
 * and Jackson counties on a declared Ozone Action Day. AirNow flags the day on
 * the ozone forecast, which MDEQ issues March through October.
 */
function ozoneActionDayVetoes(aqiForecast: AQIForecast[], name: string, timeZone: string): Veto[] {
  const days = new Set(
    aqiForecast
      .filter((f) => f.actionDay === true && isOzone(f) && /^\d{4}-\d{2}-\d{2}$/.test(f.dateForecast))
      .map((f) => f.dateForecast)
  );
  return [...days].map((day) => {
    const from = localMidnight(day, timeZone);
    const [y, m, d] = day.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    return { message: `Ozone Action Day ${m}/${d} in ${name} County: burning prohibited`, from, until: localMidnight(next, timeZone) };
  });
}

/** UTC ms of 00:00 on a YYYY-MM-DD date in a time zone */
export function localMidnight(day: string, timeZone: string): number {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const offsetAt = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(ms);
    const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')) - ms;
  };
  // Second pass settles days when the clocks change
  const first = utc - offsetAt(utc);
  return utc - offsetAt(first);
}

/** The vetoes in force at any time during a window (ms; one hour long unless `windowEnd` is given) */
export function vetoesForWindow(
  restrictions: WindowRestrictions,
  windowStart: number,
  windowEnd = windowStart + 3600000
): Veto[] {
  return restrictions.vetoes.filter(
    (v) => (v.until === null || windowStart < v.until) && (v.from === undefined || windowEnd > v.from)
  );
}
