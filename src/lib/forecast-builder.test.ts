import { describe, expect, it } from 'vitest';
import { buildHourlyForecast, findCurrentHour, type WeatherGridFields } from './forecast-builder';

const NOW = Date.parse('2026-12-29T18:00:00Z'); // noon CST
const at = (h: number) => new Date(NOW + h * 3600000).toISOString().replace('.000Z', '+00:00');
const series = (value: number | null, uom: string, from = -6, hours = 200) =>
  ({ uom: `wmoUnit:${uom}`, values: [{ validTime: `${at(from)}/PT${hours}H`, value }] });
const none = { uom: '', values: [] };

const GRID: WeatherGridFields = {
  temperature: series(18, 'degC'),
  relativeHumidity: series(42, 'percent'),
  windSpeed: series(13, 'km_h-1'),
  windDirection: series(300, 'degree_(angle)'),
  windGust: series(20, 'km_h-1'),
  skyCover: series(10, 'percent'),
  weather: { uom: '', values: [{ validTime: `${at(-6)}/PT200H`, value: [{ weather: null, coverage: null }] }] },
  mixingHeight: series(1300, 'm'),
  transportWindSpeed: series(26, 'km_h-1'),
  transportWindDirection: series(300, 'degree_(angle)'),
  hainesIndex: none,
  probabilityOfPrecipitation: series(0, 'percent'),
  ceilingHeight: none,
};
const build = (over: Partial<WeatherGridFields> = {}, inMississippi = true) => buildHourlyForecast({
  grid: { ...GRID, ...over }, lat: 30.3674, lon: -89.0928, timeZone: 'America/Chicago', daysSinceRain: 3, inMississippi, fetchedAt: NOW,
});
const noon = (over: Partial<WeatherGridFields> = {}, ms = true) => build(over, ms).find((h) => Date.parse(h.time) === NOW)!;

describe('buildHourlyForecast', () => {
  it('converts NWS units', () => {
    expect(noon()).toMatchObject({
      temp: 64, humidity: 42, windSpeed: 8.1, windGust: 12.4, mixingHeight: 4265, transportWindSpeed: 16.2,
      transportWindSpeedMs: 7.2, windDirectionCardinal: 'WNW', isDay: true, mfcPermit: 'met', thunder: 'none',
    });
    expect(noon().ventilationIndex).toBeGreaterThan(68000);
  });

  it('REGRESSION: a missing mixing height stays missing (it used to become 1,000 m and read as good dispersion)', () => {
    for (const mixingHeight of [none, series(null, 'm')]) {
      expect(noon({ mixingHeight })).toMatchObject({
        mixingHeight: null, ventilationIndex: null, dispersionCategory: 'Not available', adi: null, lvori: null,
        burnScore: null, burnQuality: 'N/A', mfcPermit: 'unknown',
      });
    }
  });

  it('REGRESSION: does not carry the last value past the end of a series', () => {
    const hours = build({ mixingHeight: series(1300, 'm', -6, 10) }); // ends at +4 h
    expect(hours.find((h) => Date.parse(h.time) === NOW + 3 * 3600000)!.mixingHeight).toBe(4265);
    expect(hours.find((h) => Date.parse(h.time) === NOW + 4 * 3600000)!.mixingHeight).toBeNull();
  });

  it('REGRESSION: no invented Haines Index, rain chance, sky cover, gust or wind direction', () => {
    expect(noon({ hainesIndex: none, probabilityOfPrecipitation: none, skyCover: none, windGust: none, windDirection: none, weather: none as never }))
      .toMatchObject({ hainesIndex: null, precipChance: null, skyCover: null, windGust: null, windDirection: null, windDirectionCardinal: '', stabilityClass: null, adi: null, thunder: 'unknown' });
  });

  it('reads a null weather value as unknown, not as no storms', () => {
    expect(noon({ weather: { uom: '', values: [{ validTime: `${at(-6)}/PT200H`, value: null }] } }).thunder).toBe('unknown');
  });

  it('skips hours without temperature, humidity or wind', () => {
    expect(build({ relativeHumidity: none })).toEqual([]);
    expect(build({ windSpeed: none })).toEqual([]);
  });

  it('runs 72 hours past the fetch time, wherever the grid starts', () => {
    const hours = build();
    expect(Date.parse(hours[0].time)).toBe(NOW - 6 * 3600000);
    expect(Date.parse(hours[hours.length - 1].time)).toBe(NOW + 72 * 3600000);
  });

  it('reads the NWS "no ceiling" value as no ceiling, not as fog on the deck', () => {
    const cloudy = { skyCover: series(80, 'percent') };
    const clear = noon(cloudy).adi;
    expect(noon({ ...cloudy, ceilingHeight: series(-30.48, 'm') }).adi).toBe(clear);
    expect(noon({ ...cloudy, ceilingHeight: series(300, 'm') }).adi).not.toBe(clear);
  });

  it('checks MFC minimums by day in Mississippi only', () => {
    const low = { mixingHeight: series(380, 'm') };
    expect(noon(low).mfcPermit).toBe('not-met');
    expect(noon(low, false).mfcPermit).toBe('n/a');
    expect(build(low).find((h) => Date.parse(h.time) === NOW + 12 * 3600000)!.mfcPermit).toBe('night');
  });
});

describe('findCurrentHour', () => {
  const hours = [0, 1, 2].map((h) => ({ time: new Date(NOW + h * 3600000).toISOString() }));
  it('picks the nearest hour and says when it is not current', () => {
    expect(findCurrentHour(hours, NOW + 65 * 60000)).toEqual({ index: 1, isCurrent: true });
    expect(findCurrentHour(hours, NOW + 3.5 * 3600000)).toEqual({ index: 2, isCurrent: false });
    expect(findCurrentHour([], NOW)).toEqual({ index: 0, isCurrent: false });
  });
});
