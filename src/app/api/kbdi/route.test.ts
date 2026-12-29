import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

let ip = 1;
const get = () => GET(new NextRequest('http://localhost/api/kbdi?lat=32.3&lon=-90.18', { headers: { 'x-forwarded-for': `10.4.0.${ip++}` } }));

// A dry spell: 400 days at 85 F with 0.5 inch every 10th day (18.25 in/yr)
const DAILY = Array.from({ length: 400 }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), 85, i % 10 === 0 ? 0.5 : 0]);
const YEARS = Array.from({ length: 30 }, (_, i) => [String(1991 + i), 58.4]);

function acis(yearly: unknown[] | number) {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    if (!String(init.body).includes('yly_pcpn')) return Response.json({ data: DAILY });
    return typeof yearly === 'number' ? new Response('x', { status: yearly }) : Response.json({ data: yearly });
  }));
}
afterEach(() => vi.unstubAllGlobals());

describe('/api/kbdi annual rainfall', () => {
  it('uses the 30-year normal, which reads higher than a dry year would', async () => {
    acis(YEARS);
    const normal = await (await get()).json();
    expect(normal).toMatchObject({ annualRainfallIn: 58.4, rainfallBasis: '1991-2020 normal' });
    acis(503);
    const recent = await (await get()).json();
    expect(recent.rainfallBasis).toBe('last 365 days');
    expect(recent.annualRainfallIn).toBeLessThan(20);
    expect(normal.kbdi).toBeGreaterThan(recent.kbdi);
  });

  it('does not call a few years a normal, or count missing ones (-999)', async () => {
    acis([...YEARS.slice(0, 10), ...YEARS.slice(10).map(([y]) => [y, -999])]);
    expect((await (await get()).json()).rainfallBasis).toBe('last 365 days');
  });
});
