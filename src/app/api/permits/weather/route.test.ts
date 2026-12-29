import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

let ip = 1;
const post = (body: string) => POST(new NextRequest('http://localhost/api/permits/weather', {
  method: 'POST', body, headers: { 'x-forwarded-for': `10.2.0.${ip++}` },
}));
const values = (value: number, uom: string) => ({
  uom, values: [{ validTime: `${new Date(Date.now() - 3600000).toISOString().replace(/\.\d+Z/, '+00:00')}/PT6H`, value }],
});
const nws = (properties: object) => vi.stubGlobal('fetch', vi.fn(async (url: string) =>
  Response.json(String(url).includes('/points/') ? { properties: { forecastGridData: 'https://api.weather.gov/gridpoints/JAN/1,1' } } : { properties })));
afterEach(() => vi.unstubAllGlobals());

describe('/api/permits/weather', () => {
  it('answers malformed bodies with 400', async () => {
    for (const b of ['', 'x', 'null', '{}', '{"counties":{"length":1}}', '{"counties":[null]}', '{"counties":[{"county":"A","lat":"1","lon":2}]}']) {
      expect([b, (await post(b)).status]).toEqual([b, 400]);
    }
  });

  it('returns transport wind and mixing height in ft and mph', async () => {
    nws({ mixingHeight: values(1000, 'wmoUnit:m'), transportWindSpeed: values(20, 'wmoUnit:km_h-1'), transportWindDirection: values(315, 'wmoUnit:degree_(angle)') });
    const body = await (await post('{"counties":[{"county":"Newton","lat":32.4,"lon":-89.1}]}')).json();
    expect(body.Newton).toMatchObject({ mixingHeight: 3281, transportWindSpeed: 12.4, transportWindDirectionCardinal: 'NW', ventilationIndex: 40772, dispersionQuality: 'Good (Clearing)' });
  });

  it("leaves a county out when NWS lacks the data, so MFC's own values stay", async () => {
    nws({ transportWindSpeed: values(20, 'wmoUnit:km_h-1') });
    expect(await (await post('{"counties":[{"county":"Wayne","lat":31.6,"lon":-88.7}]}')).json()).toEqual({});
  });
});
