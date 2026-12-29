import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { convertPermitWeather } from '@/lib/permits';

// Caching strategy: upstream ArcGIS fetches use Next's data cache
// (revalidate), which is shared across serverless instances on Vercel —
// unlike a module-level variable, which is per-instance and mostly misses.
// The route response is additionally CDN-cached via s-maxage.
const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

// The ArcGIS item metadata (app -> webmap -> layer URL) changes rarely
const META_REVALIDATE = 24 * 60 * 60;
// Permit records refresh throughout the day
const DATA_REVALIDATE = 300;

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 10);
  if (limited) return limited;

  try {
    // Step 1: Get the app data to find the webmap ID
    const appId = '14bb6f3f82b14f8e9df45eff193b809a';
    const appRes = await fetch(
      `https://mfcgis.maps.arcgis.com/sharing/rest/content/items/${appId}/data?f=json`,
      { next: { revalidate: META_REVALIDATE }, signal: AbortSignal.timeout(10_000) }
    );

    if (!appRes.ok) {
      return NextResponse.json({ error: 'MFC data unavailable' }, { status: appRes.status });
    }

    const appData = await appRes.json();
    const webmapId = appData.values?.webmap;

    if (!webmapId) {
      return NextResponse.json({ error: 'Could not find MFC webmap' }, { status: 500 });
    }

    // Step 2: Get webmap data to find the layer URL
    const mapRes = await fetch(
      `https://mfcgis.maps.arcgis.com/sharing/rest/content/items/${webmapId}/data?f=json`,
      { next: { revalidate: META_REVALIDATE }, signal: AbortSignal.timeout(10_000) }
    );

    if (!mapRes.ok) {
      return NextResponse.json({ error: 'MFC webmap data unavailable' }, { status: mapRes.status });
    }

    const mapData = await mapRes.json();
    const targetLayer = mapData.operationalLayers?.find(
      (l: { title: string }) => l.title === 'MFC Burn Permit Application Records'
    );

    if (!targetLayer?.url) {
      return NextResponse.json({ error: 'MFC layer not found' }, { status: 500 });
    }

    // Step 3: Paginated data download (all records)
    const allRecords = await pullArcGISData(targetLayer.url);

    // Step 4: Process records
    const permits = allRecords.map((attrs: Record<string, unknown>) => {
      const weather = convertPermitWeather(attrs.wind_speed, attrs.mixing_height);
      const windDir = String(attrs.wind_direction || '');

      // Parse permit date
      let permitDate = '';
      let year = 0;
      const dateStr = String(attrs.permit_date || '');
      if (dateStr) {
        // Try parsing MM/DD/YYYY format
        const parts = dateStr.split('/');
        if (parts.length === 3) {
          const [m, d, y] = parts;
          permitDate = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
          year = parseInt(y);
        }
      }

      // Wind direction to meteorological degrees (N=0, clockwise)
      const windDegMap: Record<string, number> = {
        N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315,
      };

      return {
        objectId: attrs.objectid,
        permitDate,
        county: toTitleCase(String(attrs.county || '')),
        windDirection: windDir,
        ...weather,
        burnAcresEstimate: parseFloat(String(attrs.burn_acres_estimate || 0)),
        longitude: parseFloat(String(attrs.longitude_dd || 0)),
        latitude: parseFloat(String(attrs.latitude_dd || 0)),
        windDeg: windDegMap[windDir.toUpperCase()] ?? null,
        year,
        burnPurpose: attrs.burn_purpose ? String(attrs.burn_purpose) : undefined,
        burnType: attrs.burn_type ? String(attrs.burn_type) : undefined,
        certBurnManager: attrs.cert_burn_manager ? String(attrs.cert_burn_manager) : undefined,
        burnPermitId: attrs.burn_permit_id ? String(attrs.burn_permit_id) : undefined,
        dayNight: attrs.day_night ? String(attrs.day_night) : undefined,
      };
    }).filter((p: { year: number }) => p.year > 0);

    if (!permits.length) throw new Error('MFC permits: no usable records');

    return NextResponse.json(permits, { headers: CACHE_HEADERS });
  } catch (err) {
    console.error('Permits API error:', err);
    return NextResponse.json({ error: 'Permit data service unavailable' }, { status: 500 });
  }
}

// Only what the page shows. The layer also holds applicants' contact details,
// which must never be requested.
const PERMIT_FIELDS = [
  'objectid', 'permit_date', 'county', 'wind_direction', 'wind_speed', 'mixing_height',
  'burn_acres_estimate', 'longitude_dd', 'latitude_dd', 'burn_purpose', 'burn_type',
  'cert_burn_manager', 'burn_permit_id', 'day_night',
].join(',');

/** Every record, or an error: a partial list would read as "no permits today" */
async function pullArcGISData(baseUrl: string): Promise<Record<string, unknown>[]> {
  const allFeatures: Record<string, unknown>[] = [];
  let offset = 0;
  const batchSize = 1000;

  while (true) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields: PERMIT_FIELDS,
      returnGeometry: 'false',
      f: 'json',
      resultOffset: String(offset),
      resultRecordCount: String(batchSize),
      orderByFields: 'objectid ASC',
    });

    const res = await fetch(`${baseUrl}/query?${params}`, {
      next: { revalidate: DATA_REVALIDATE },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`MFC permits: HTTP ${res.status} at offset ${offset}`);

    // ArcGIS reports errors as HTTP 200 with an `error` object
    const data = await res.json();
    const features = data.features;
    if (!Array.isArray(features)) {
      throw new Error(`MFC permits: no features at offset ${offset} (code ${data.error?.code ?? 'none'})`);
    }
    if (features.length === 0) break;

    for (const f of features) {
      allFeatures.push(f.attributes);
    }

    if (features.length < batchSize && data.exceededTransferLimit !== true) break;
    offset += features.length;
  }

  return allFeatures;
}

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/_/g, ' ') // MFC writes JEFFERSON_DAVIS
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
