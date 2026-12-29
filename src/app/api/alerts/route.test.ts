import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { CRITICAL_FIRE_ALERTS, SMOKE_RELEVANT_ALERTS } from '@/lib/constants';

let ip = 1;
const req = () =>
  new NextRequest('http://localhost/api/alerts?lat=32.2988&lon=-90.1848', { headers: { 'x-forwarded-for': `10.0.1.${ip++}` } });

const feature = (event: string) => ({ properties: { event, headline: `${event} test`, description: '', severity: 'Severe', onset: '', expires: '' } });

/** Stub NWS: `alerts` is a response body, an HTTP status, or 'throw'. */
function nws({ alerts = { features: [] } as unknown }) {
  const mock = vi.fn(async (url: string | URL) => {
    void url;
    if (alerts === 'throw') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    if (typeof alerts === 'number') return new Response('{}', { status: alerts });
    return new Response(JSON.stringify(alerts), { status: 200 });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
afterEach(() => vi.unstubAllGlobals());

describe('burn-veto alerts reach the browser', () => {
  it('uses current NWS event names (Excessive Heat Warning was renamed in 2025)', () => {
    expect(CRITICAL_FIRE_ALERTS).toContain('Extreme Heat Warning');
    expect(CRITICAL_FIRE_ALERTS as readonly string[]).not.toContain('Excessive Heat Warning');
  });

  it('passes every veto and smoke-management event, and still filters unrelated ones', async () => {
    const events = [...CRITICAL_FIRE_ALERTS, ...SMOKE_RELEVANT_ALERTS, 'Flood Warning'];
    nws({ alerts: { features: events.map(feature) } });
    const body = await (await GET(req())).json();
    const returned = body.alerts.map((a: { event: string }) => a.event);
    for (const e of [...CRITICAL_FIRE_ALERTS, ...SMOKE_RELEVANT_ALERTS]) expect(returned).toContain(e);
    expect(returned).not.toContain('Flood Warning');
    expect(body.alertsAvailable).toBe(true);
  });

  it("passes the hazard's end time (NWS `ends`, not the earlier `expires`)", async () => {
    // Shape of a live NWS Red Flag Warning, 2026-10-17
    const rfw = { properties: { ...feature('Red Flag Warning').properties, expires: '2026-10-17T15:45:00-05:00', ends: '2026-10-17T19:00:00-05:00' } };
    nws({ alerts: { features: [rfw, feature('Fire Weather Watch')] } });
    const body = await (await GET(req())).json();
    expect(body.alerts[0].ends).toBe('2026-10-17T19:00:00-05:00');
    expect(body.alerts[1].ends).toBeNull();
  });
});

describe('coastal counties', () => {
  // Hancock, Harrison and Jackson: public zones MSZ083-088, fire weather zones
  // MSZ080-082. Red Flag Warnings are issued by fire zone, so asking by the
  // public zone returned nothing while a warning was in effect.
  it('REGRESSION: asks by point, never by public forecast zone', async () => {
    const mock = nws({ alerts: { features: [feature('Red Flag Warning')] } });
    const gulfport = new NextRequest('http://localhost/api/alerts?lat=30.3674&lon=-89.0928', { headers: { 'x-forwarded-for': '10.0.2.1' } });
    const body = await (await GET(gulfport)).json();
    expect(body.alerts[0].event).toBe('Red Flag Warning');
    const urls = mock.mock.calls.map(([u]) => String(u));
    expect(urls).toEqual(['https://api.weather.gov/alerts/active?point=30.3674,-89.0928']);
  });
});

describe('an NWS outage is not reported as "no alerts"', () => {
  it('quiet day: alertsAvailable is true', async () => {
    nws({});
    const body = await (await GET(req())).json();
    expect(body).toMatchObject({ alerts: [], alertsAvailable: true });
  });

  it('alerts call fails: alertsAvailable is false', async () => {
    nws({ alerts: 503 });
    const body = await (await GET(req())).json();
    expect(body).toMatchObject({ alerts: [], alertsAvailable: false });
  });

  it('a 200 answer that is not an alert list: alertsAvailable is false', async () => {
    nws({ alerts: { title: 'Unexpected Problem' } });
    const body = await (await GET(req())).json();
    expect(body).toMatchObject({ alerts: [], alertsAvailable: false });
  });

  it('upstream timeout: 500 with alertsAvailable false', async () => {
    nws({ alerts: 'throw' });
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect((await res.json()).alertsAvailable).toBe(false);
  });
});
