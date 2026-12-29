// ============================================================
// The burn status card's decision, kept apart from the display
// so it can be tested. It fails closed: green needs a current
// forecast, a completed alert and burn ban check, and every
// limit met by both the forecast and the station reading.
// ============================================================

import type { HourlyForecast, MFCPermitCheck, PrescriptionParams, StationObservation } from './types';
import { RAIN_CHANCE_MAX } from './constants';
import type { WindowRestrictions } from './burn-windows';
import { MFC_CRITERIA_TEXT, MS_MIN_RH } from './mfc-criteria';
import { parseStationWeather } from './weather-utils';

const HOUR_MS = 3600000;
/** A station reading older than this no longer counts as current */
export const MAX_OBS_AGE_MS = 2 * HOUR_MS;
/** NWS updates its grids every few hours; refreshes run every 15 minutes */
export const MAX_FORECAST_AGE_MS = 3 * HOUR_MS;

export interface BurnStatus {
  level: 'go' | 'caution' | 'veto';
  /** Why the card is not green (empty when it is) */
  reasons: string[];
  /** Shown whatever the level; these don't block green on their own */
  notes: string[];
  /** Whether a station reading was part of the check */
  usedStation: boolean;
}

/** The station reading, or null when it is missing or too old to call current */
export function freshObservation(obs: StationObservation | null, now: number): StationObservation | null {
  if (!obs) return null;
  const age = now - Date.parse(obs.time);
  return Number.isFinite(age) && age <= MAX_OBS_AGE_MS ? obs : null;
}

export function evaluateBurnStatus(opts: {
  hour: HourlyForecast | undefined;
  /** false when no forecast hour is within an hour of now */
  hourIsCurrent: boolean;
  /** When the forecast was last fetched (ms) */
  forecastFetchedAt: number | null;
  station: StationObservation | null;
  rx: PrescriptionParams;
  restrictions: WindowRestrictions;
  now: number;
}): BurnStatus {
  const { hour, hourIsCurrent, forecastFetchedAt, rx, restrictions, now } = opts;
  const reasons: string[] = [];
  const notes: string[] = [];

  // Every listed veto counts here, even one past its end time: NWS still lists
  // it as active. Only a dated veto (Ozone Action Day) is limited to its day.
  const vetoes = restrictions.vetoes.filter(
    (v) => v.from === undefined || (now >= v.from && (v.until === null || now < v.until))
  );
  reasons.push(...vetoes.map((v) => v.message));
  reasons.push(...restrictions.unconfirmed);

  if (!hour || !hourIsCurrent) reasons.push('No forecast for the current hour');
  if (forecastFetchedAt !== null && now - forecastFetchedAt > MAX_FORECAST_AGE_MS) {
    reasons.push(`Forecast is ${Math.floor((now - forecastFetchedAt) / HOUR_MS)} hours old: search again to refresh`);
  }

  if (hour) {
    reasons.push(...limitReasons('Forecast', hour, rx));
    if (hour.ventilationIndex === null) reasons.push('Ventilation index not available from NWS');
    else if (hour.ventilationIndex < rx.minVentilationIndex) {
      reasons.push(`VI too low (${hour.ventilationIndex.toLocaleString('en-US')} < ${rx.minVentilationIndex.toLocaleString('en-US')})`);
    }
    if (hour.thunder === 'yes') reasons.push('Thunderstorms in the forecast');
    if (hour.precipChance !== null && hour.precipChance >= RAIN_CHANCE_MAX) reasons.push(`Rain chance ${hour.precipChance}%`);
    else if (hour.rainLikely) reasons.push('Rain likely in the forecast');
    if (hour.precipChance === null || hour.thunder === 'unknown') reasons.push('Rain and storm forecast not available from NWS');
    if (hour.mfcPermit === 'not-met') reasons.push('Below MFC day-permit minimums');
    if (hour.mfcPermit === 'borderline') reasons.push('Borderline for an MFC day permit');

    if (hour.thunder === 'slight') notes.push('Slight chance of thunderstorms this hour. Watch the radar.');
    if (hour.windGust === null) notes.push('NWS gives no gust forecast for this hour.');
  }

  const station = freshObservation(opts.station, now);
  if (station) {
    reasons.push(...limitReasons('Measured', station, rx));
    const wx = parseStationWeather(station.weatherCodes);
    if (wx.thunder) reasons.push('Thunderstorm reported at the station');
    else if (wx.rain) reasons.push('Rain reported at the station');
    const missing = [
      station.temp === null && 'temperature',
      station.humidity === null && 'humidity',
      station.windSpeed === null && 'wind',
    ].filter(Boolean);
    if (missing.length) notes.push(`The station did not report ${missing.join(' or ')}, so only the forecast was checked for that.`);
  } else {
    notes.push('No station reading from the last 2 hours: this check uses the forecast only.');
  }

  if (hour && hour.mfcPermit !== 'n/a') {
    const rh = Math.min(hour.humidity, station?.humidity ?? Infinity);
    if (rh < MS_MIN_RH) reasons.push(`RH under ${MS_MIN_RH}%: NWS Jackson lists no prescribed burning below this`);
  }

  return {
    level: vetoes.length ? 'veto' : reasons.length ? 'caution' : 'go',
    reasons,
    notes,
    usedStation: station !== null,
  };
}

function limitReasons(
  source: 'Forecast' | 'Measured',
  v: { temp: number | null; humidity: number | null; windSpeed: number | null; windGust: number | null },
  rx: PrescriptionParams
): string[] {
  const out: string[] = [];
  const check = (label: string, raw: number | null, min: number | null, max: number, unit: string) => {
    if (raw === null) return;
    const value = Math.round(raw * 10) / 10;
    if (min !== null && value < min) out.push(`${source} ${label} too low (${value}${unit} < ${min}${unit})`);
    if (value > max) out.push(`${source} ${label} too high (${value}${unit} > ${max}${unit})`);
  };
  check('temp', v.temp, rx.tempMin, rx.tempMax, '°F');
  check('RH', v.humidity, rx.humidityMin, rx.humidityMax, '%');
  check('wind', v.windSpeed, rx.windSpeedMin, rx.windSpeedMax, ' mph');
  check('gusts', v.windGust, null, rx.windGustMax, ' mph');
  return out;
}

/** The MFC permit line under the status card; null outside Mississippi */
export function describeMFCPermit(
  h: Pick<HourlyForecast, 'mfcPermit' | 'mixingHeight' | 'transportWindSpeedMs'>
): { label: string; detail: string; tone: 'good' | 'warn' | 'neutral' } | null {
  const now = h.mixingHeight !== null && h.transportWindSpeedMs !== null
    ? `Mixing height ${Math.round(h.mixingHeight / 3.28084).toLocaleString('en-US')} m, transport wind ${h.transportWindSpeedMs} m/s. `
    : '';
  const text: Record<Exclude<MFCPermitCheck, 'n/a'>, { label: string; detail: string; tone: 'good' | 'warn' | 'neutral' }> = {
    met: { label: 'Met', detail: `${now}MFC needs ${MFC_CRITERIA_TEXT}.`, tone: 'good' },
    borderline: {
      label: 'Borderline',
      detail: `${now}MFC's 2022 guidelines need ${MFC_CRITERIA_TEXT}; its burn-plan form allows 3.5 m/s with 500 m. Ask MFC dispatch.`,
      tone: 'warn',
    },
    'not-met': { label: 'Not met', detail: `${now}MFC needs ${MFC_CRITERIA_TEXT}.`, tone: 'warn' },
    night: { label: 'Night', detail: 'Night permits use the Stagnation Index, which is not in this forecast. Ask MFC dispatch.', tone: 'neutral' },
    unknown: { label: 'Not available', detail: 'NWS has no mixing height or transport wind for this hour.', tone: 'warn' },
  };
  return h.mfcPermit === 'n/a' ? null : text[h.mfcPermit];
}
