import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('shpjs', () => ({ default: async () => ({ type: 'FeatureCollection', features: [] }) }));
import { GET } from './route';

let ip = 1;
const get = () => GET(new NextRequest('http://localhost/api/hms?date=2026-12-28', { headers: { 'x-forwarded-for': `10.3.0.${ip++}` } }));
const noaa = (fire: number, smoke: number) => vi.stubGlobal('fetch', vi.fn(async (url: string) =>
  new Response('zip', { status: String(url).includes('Smoke_Polygons') ? smoke : fire })));
afterEach(() => vi.unstubAllGlobals());

describe('/api/hms', () => {
  it('a day HMS drew no smoke carries no warning', async () => {
    noaa(200, 200);
    const body = await (await get()).json();
    expect(body).toMatchObject({ fires: [], smoke: { features: [] } });
    expect(body.error ?? body.smokeError).toBeUndefined();
  });

  it('REGRESSION: a missing or failed smoke file is reported, not shown as zero smoke', async () => {
    noaa(200, 503);
    let res = await get();
    expect(await res.json()).toMatchObject({ smoke: null, smokeError: 'HMS smoke data for this date could not be loaded' });
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=300');
    noaa(200, 404);
    res = await get();
    expect(await res.json()).toMatchObject({ smoke: null, smokeError: 'HMS has not published smoke data for this date yet' });
  });

  it('reports a failed fire file separately', async () => {
    noaa(503, 200);
    const body = await (await get()).json();
    expect(body.error).toBe('HMS fire data for this date could not be loaded');
    expect(body.smokeError).toBeUndefined();
  });
});
