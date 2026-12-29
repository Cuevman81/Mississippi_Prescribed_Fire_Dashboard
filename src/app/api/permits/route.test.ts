import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

let ip = 1;
const req = () => new NextRequest('http://localhost/api/permits', { headers: { 'x-forwarded-for': `10.1.0.${ip++}` } });
const record = (objectid: number) => ({
  attributes: { objectid, permit_date: '12/29/2026', county: 'NEWTON', wind_speed: '7', mixing_height: '1420', wind_direction: 'NW', burn_acres_estimate: '40', longitude_dd: '-89.1', latitude_dd: '32.4' },
});
const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => record(from + i));

/** Stub MFC: `answer(offset)` gives each page as a body or an HTTP status */
function mfc(answer: (offset: number) => object | number) {
  const queries: URLSearchParams[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.pathname.includes('14bb6f3f82b14f8e9df45eff193b809a')) return Response.json({ values: { webmap: 'map1' } });
    if (url.pathname.includes('/items/map1/')) {
      return Response.json({ operationalLayers: [{ title: 'MFC Burn Permit Application Records', url: 'https://example.test/FeatureServer/0' }] });
    }
    queries.push(url.searchParams);
    const body = answer(Number(url.searchParams.get('resultOffset')));
    return typeof body === 'number' ? new Response('x', { status: body }) : Response.json(body);
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return queries;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('/api/permits', () => {
  it('reads every page and converts the units', async () => {
    mfc((o) => (o === 0 ? { features: page(0, 1000), exceededTransferLimit: true } : { features: page(1000, 5) }));
    const body = await (await GET(req())).json();
    expect(body).toHaveLength(1005);
    expect(body[0]).toMatchObject({ county: 'Newton', permitDate: '2026-12-29', windSpeed: 15.7, mixingHeight: 4659, dispersionQuality: 'Good (Clearing)' });
  });

  it('keeps going when the service caps pages below the size asked for', async () => {
    mfc((o) => (o === 0 ? { features: page(0, 500), exceededTransferLimit: true } : { features: page(500, 3) }));
    expect(await (await GET(req())).json()).toHaveLength(503);
  });

  it('REGRESSION: a failed page is an error, never a short list', async () => {
    for (const bad of [503, { error: { code: 500, message: 'x' } }]) {
      mfc((o) => (o === 0 ? { features: page(0, 1000), exceededTransferLimit: true } : bad));
      const res = await GET(req());
      expect(res.status).toBe(500);
      expect(res.headers.get('Cache-Control')).toBeNull();
    }
  });

  it('an empty table is an error too', async () => {
    mfc(() => ({ features: [] }));
    expect((await GET(req())).status).toBe(500);
  });

  it("never asks MFC for applicants' contact details", async () => {
    const queries = mfc(() => ({ features: page(0, 1) }));
    await GET(req());
    expect(queries[0].get('outFields')).not.toContain('*');
    expect(queries[0].get('outFields')).not.toMatch(/name|mail|phone|address|owner/i);
  });
});
