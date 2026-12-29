import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

let ip = 1;
const get = (q: string) => GET(new NextRequest(`http://localhost/api/geocode?${q}`, { headers: { 'x-forwarded-for': `10.5.0.${ip++}` } }));
const nominatim = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })));
afterEach(() => vi.unstubAllGlobals());

const JACKSON = { lat: '32.29', lon: '-90.18', display_name: 'Jackson, Hinds County, Mississippi, United States', address: { city: 'Jackson', county: 'Hinds County', state: 'Mississippi' } };

describe('/api/geocode', () => {
  it('names the state for a search and for a map click', async () => {
    nominatim([JACKSON]);
    expect((await (await get('q=Jackson')).json())[0]).toMatchObject({ city: 'Jackson', stateAbbr: 'MS', lat: 32.29 });
    nominatim(JACKSON);
    expect(await (await get('lat=32.3&lon=-90.2')).json()).toMatchObject({ city: 'Jackson', stateAbbr: 'MS', lat: 32.3, lon: -90.2 });
  });

  it('uses the county for a rural point', async () => {
    nominatim({ ...JACKSON, address: { county: 'Issaquena County', state: 'Mississippi' } });
    expect((await (await get('lat=32.7&lon=-91')).json()).city).toBe('Issaquena County');
  });

  it('an outage is not "no such place"', async () => {
    nominatim({}, 503);
    expect((await get('q=Jackson')).status).toBe(503);
    nominatim([]);
    expect(await (await get('q=Nowhere')).json()).toEqual([]);
  });
});
