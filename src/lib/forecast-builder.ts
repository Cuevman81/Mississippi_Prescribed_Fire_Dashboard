// ============================================================
// Turns NWS grid data into the hourly forecast the pages use.
//
// A value NWS did not send stays null. Nothing is carried forward
// or defaulted: an invented mixing height reads as good dispersion.
// ============================================================

import type { HourlyForecast } from './types';
import {
  convertNWSValue,
  degreesToCardinal,
  expandNWSTimeSeriesToMap,
  getSkyCoverAbbr,
  mphToMs,
  parseISODuration,
  summarizeWeather,
  type NWSWeatherEntry,
} from './weather-utils';
import {
  assessBurnWindow,
  calculateFFWI,
  calculateFuelMoisture,
  calculateIgnitionProbability,
  calculateVentilationIndex,
  determineDispersionCategory,
} from './fire-science';
import {
  adiCategory,
  atmosphericDispersionIndex,
  lvori,
  netRadiationIndex,
  solarElevationDeg,
  stabilityClass,
} from './dispersion';
import { checkMFCPermit } from './mfc-criteria';

export interface GridSeries {
  values: Array<{ validTime: string; value: number | null }>;
  uom: string;
}

export interface WeatherGridFields {
  temperature: GridSeries;
  relativeHumidity: GridSeries;
  windSpeed: GridSeries;
  windDirection: GridSeries;
  windGust: GridSeries;
  skyCover: GridSeries;
  weather: { values: Array<{ validTime: string; value: NWSWeatherEntry[] | null }>; uom: string };
  mixingHeight: GridSeries;
  transportWindSpeed: GridSeries;
  transportWindDirection: GridSeries;
  hainesIndex: GridSeries;
  probabilityOfPrecipitation: GridSeries;
  ceilingHeight?: GridSeries;
}

const HOUR_MS = 3600000;
export const FORECAST_HOURS_AHEAD = 72;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildHourlyForecast(opts: {
  grid: WeatherGridFields;
  lat: number;
  lon: number;
  timeZone: string;
  daysSinceRain: number;
  inMississippi: boolean;
  /** When the grid was fetched: the forecast runs 72 hours on from here */
  fetchedAt: number;
}): HourlyForecast[] {
  const { grid, lat, lon, timeZone, daysSinceRain, inMississippi, fetchedAt } = opts;

  const series = (s: GridSeries | undefined) => expandNWSTimeSeriesToMap(s?.values ?? []);
  const tempMap = series(grid.temperature);
  const rhMap = series(grid.relativeHumidity);
  const windSpeedMap = series(grid.windSpeed);
  const windDirMap = series(grid.windDirection);
  const windGustMap = series(grid.windGust);
  const skyMap = series(grid.skyCover);
  const mixMap = series(grid.mixingHeight);
  const transSpeedMap = series(grid.transportWindSpeed);
  const transDirMap = series(grid.transportWindDirection);
  const hainesMap = series(grid.hainesIndex);
  const popMap = series(grid.probabilityOfPrecipitation);
  const ceilingMap = series(grid.ceilingHeight);

  const weatherMap = new Map<string, NWSWeatherEntry[]>();
  for (const entry of grid.weather?.values ?? []) {
    if (!Array.isArray(entry.value)) continue; // no data, which is not "nothing expected"
    const [timeStr, durationStr] = entry.validTime.split('/');
    const start = new Date(timeStr).getTime();
    for (let h = 0; h < parseISODuration(durationStr); h++) {
      weatherMap.set(new Date(start + h * HOUR_MS).toISOString(), entry.value);
    }
  }

  const localTimeFormatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', timeZone,
  });

  const lastMs = fetchedAt + FORECAST_HOURS_AHEAD * HOUR_MS;
  const hours: HourlyForecast[] = [];

  for (const [time, tempRaw] of [...tempMap].sort(([a], [b]) => a.localeCompare(b))) {
    const date = new Date(time);
    if (date.getTime() > lastMs) break;

    // Without temperature, RH or surface wind there is nothing to assess
    const rh = rhMap.get(time) ?? null;
    const windRaw = windSpeedMap.get(time) ?? null;
    if (tempRaw === null || rh === null || windRaw === null) continue;

    const gustRaw = windGustMap.get(time) ?? null;
    const windDir = windDirMap.get(time) ?? null;
    const sky = skyMap.get(time) ?? null;
    const mixRaw = mixMap.get(time) ?? null;
    const transRaw = transSpeedMap.get(time) ?? null;
    const transDir = transDirMap.get(time) ?? null;
    const pop = popMap.get(time) ?? null;

    const tempF = convertNWSValue(tempRaw, grid.temperature.uom, 'F');
    const windMph = convertNWSValue(windRaw, grid.windSpeed.uom, 'mph');
    const gustMph = gustRaw === null ? null : convertNWSValue(gustRaw, grid.windGust.uom, 'mph');
    const mixFt = mixRaw === null ? null : convertNWSValue(mixRaw, grid.mixingHeight.uom, 'ft');
    const transMph = transRaw === null ? null : convertNWSValue(transRaw, grid.transportWindSpeed.uom, 'mph');
    const mixM = mixFt === null ? null : mixFt / 3.28084;
    const transMs = transMph === null ? null : mphToMs(transMph);

    const vi = mixFt === null || transMph === null ? null : calculateVentilationIndex(mixFt, transMph);
    const dispersion = mixFt === null || transMph === null ? null : determineDispersionCategory(mixFt, transMph);
    const fuel = calculateFuelMoisture(tempF, rh, daysSinceRain);
    const weather = summarizeWeather(weatherMap.get(time));
    const score = mixFt === null || vi === null ? null : assessBurnWindow(tempF, rh, windMph, gustMph ?? 0, mixFt, vi);

    // --- Lavdas ADI + LVORI (see dispersion.ts for sources) ---
    const solarElev = solarElevationDeg(date, lat, lon);
    const isDay = solarElev > 0;
    let stability: number | null = null;
    let adi: number | null = null;
    if (sky !== null) {
      // NWS sends -30.48 m (-100 ft) for "no ceiling"; missing also means none
      const ceilingM = ceilingMap.get(time) ?? null;
      const ceilingFt = ceilingM !== null && ceilingM >= 0 ? ceilingM * 3.28084 : Infinity;
      const nri = netRadiationIndex(isDay, solarElev, Math.round(sky / 10), ceilingFt);
      stability = stabilityClass(nri, windMph / 1.15078);
      if (mixM !== null && transMs !== null) {
        adi = atmosphericDispersionIndex(isDay, stability, mixM, transMs);
      }
    }

    hours.push({
      time,
      localTime: localTimeFormatter.format(date),
      temp: Math.round(tempF),
      humidity: Math.round(rh),
      windSpeed: round1(windMph),
      windGust: gustMph === null ? null : round1(gustMph),
      windDirection: windDir,
      windDirectionCardinal: windDir === null ? '' : degreesToCardinal(windDir),
      skyCover: sky === null ? null : Math.round(sky),
      skyCoverAbbr: sky === null ? '' : getSkyCoverAbbr(sky),
      weatherCode: weather.code,
      weatherAbbr: weather.abbr,
      thunder: weather.thunder,
      rainLikely: weather.rainLikely,
      mixingHeight: mixFt === null ? null : Math.round(mixFt),
      transportWindSpeed: transMph === null ? null : round1(transMph),
      transportWindSpeedMs: transMs === null ? null : round1(transMs),
      transportWindDirection: transDir,
      transportWindDirectionCardinal: transDir === null ? '' : degreesToCardinal(transDir),
      hainesIndex: hainesMap.get(time) ?? null,
      precipChance: pop === null ? null : Math.round(pop),
      ventilationIndex: vi,
      mfcPermit: checkMFCPermit({ inMississippi, isDay, mixingHeightM: mixM, transportWindMs: transMs }),
      ffwi: round1(calculateFFWI(tempF, rh, windMph)),
      fuelMoisture1hr: round1(fuel.oneHour),
      fuelMoisture10hr: round1(fuel.tenHour),
      fuelMoisture100hr: round1(fuel.hundredHour),
      dispersionCategory: dispersion?.category ?? 'Not available',
      dispersionDescription: dispersion?.description ??
        'NWS has no mixing height or transport wind for this hour, so smoke dispersion is unknown.',
      stabilityClass: stability,
      adi: adi === null ? null : round1(adi),
      adiCategory: adi === null ? '' : adiCategory(adi, isDay).label,
      lvori: adi === null ? null : lvori(rh, adi),
      isDay,
      burnQuality: score?.quality ?? 'N/A',
      burnScore: score?.score ?? null,
      ignitionProbability: calculateIgnitionProbability(tempF, fuel.oneHour, sky),
    });
  }

  return hours;
}

/** Index of the hour nearest `now`, and whether it is close enough to call current */
export function findCurrentHour(forecast: Pick<HourlyForecast, 'time'>[], now: number): { index: number; isCurrent: boolean } {
  let index = 0;
  let best = Infinity;
  forecast.forEach((h, i) => {
    const diff = Math.abs(Date.parse(h.time) - now);
    if (diff < best) { best = diff; index = i; }
  });
  return { index, isCurrent: best <= HOUR_MS };
}
