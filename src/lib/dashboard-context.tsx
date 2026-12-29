'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import type {
  HourlyForecast,
  NarrativePeriod,
  StationObservation,
  AlertInfo,
  AQIObservation,
  AQIForecast,
  AQIMonitor,
  PrescriptionParams,
  GeocodedLocation,
} from './types';
import { DEFAULT_PRESCRIPTION } from './constants';
import { sanitizePrescription } from './prescription';
import { degreesToCardinal } from './weather-utils';
import { buildHourlyForecast, findCurrentHour, type WeatherGridFields } from './forecast-builder';
import { freshObservation } from './burn-status';
import type { KBDIData } from './types';
import { banStatusForLocation, type BurnBanResponse, type LocationBanStatus } from './burn-bans';

interface WeatherMetadata {
  cwa: string;
  forecastGridData: string;
  timeZone: string;
  forecastUrl: string;
  county: string;
  state: string;
}

/** Which AirNow feeds failed on their last try. Failed is not the same as "no data". */
export interface AQIErrors {
  current: boolean;
  forecast: boolean;
  monitors: boolean;
}
const NO_AQI_ERRORS: AQIErrors = { current: false, forecast: false, monitors: false };

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // alerts and burn bans
const FULL_REFRESH_MS = 15 * 60 * 1000; // forecast, station, KBDI and air quality too
// Alerts not re-confirmed for this long (sleeping laptop, lost connection)
// count as unchecked
const ALERTS_MAX_AGE_MS = 20 * 60 * 1000;

type Current = () => boolean;

interface DashboardState {
  // Location
  location: GeocodedLocation | null;
  isLoading: boolean;
  error: string | null;

  // Prescription
  prescription: PrescriptionParams;
  setPrescription: (p: PrescriptionParams) => void;

  // Weather data
  forecast: HourlyForecast[];
  currentForecastIdx: number; // index of the forecast hour closest to now
  currentHourIsCurrent: boolean; // false when that hour is more than an hour from now
  forecastFetchedAt: number | null; // ms
  now: number; // wall clock, updated while the page is open
  narrativeForecast: NarrativePeriod[];
  nwsOffice: string;
  timezone: string;
  lastUpdated: string;

  // Alerts
  alerts: AlertInfo[];
  alertsAvailable: boolean; // false until NWS alerts were actually checked
  fireDiscussion: string;
  zoneForecast: string;
  burnBanInfo: string; // NWS FWN text, when an office issues one

  // MFC county burn bans (statewide list + what applies at the selected location)
  burnBans: BurnBanResponse | null; // null until the first check finishes
  burnBanStatus: LocationBanStatus;

  // Station
  stationObservation: StationObservation | null;

  // Air quality (loads separately from the forecast; AirNow can be slow)
  currentAQI: AQIObservation[];
  aqiForecast: AQIForecast[];
  aqiMonitors: AQIMonitor[];
  aqiLoading: boolean;
  aqiErrors: AQIErrors;

  // Drought (real KBDI computed from observed climate data)
  kbdi: KBDIData | null;

  // Actions
  fetchForecast: (locationQuery: string) => Promise<void>;
  fetchForecastByCoords: (lat: number, lon: number, place?: GeocodedLocation) => Promise<void>;
}

const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<GeocodedLocation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prescription, setPrescription] = useState<PrescriptionParams>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('prfi_prescription');
      if (saved) {
        try {
          return sanitizePrescription(JSON.parse(saved));
        } catch (e) {
          console.error('Failed to parse saved prescription', e);
        }
      }
    }
    return DEFAULT_PRESCRIPTION;
  });

  const [weatherGridData, setWeatherGridData] = useState<{
    metadata: WeatherMetadata;
    gridFields: WeatherGridFields;
    lat: number;
    lon: number;
    inMississippi: boolean;
    fetchedAt: number;
  } | null>(null);
  const [kbdi, setKbdi] = useState<KBDIData | null>(null);
  const [narrativeForecast, setNarrativeForecast] = useState<NarrativePeriod[]>([]);
  const [nwsOffice, setNwsOffice] = useState('');
  const [timezone, setTimezone] = useState('America/Chicago');

  const [alerts, setAlerts] = useState<AlertInfo[]>([]);
  // When NWS last answered the alert check; null = the last try failed
  const [alertsCheckedAt, setAlertsCheckedAt] = useState<number | null>(null);
  const [fireDiscussion, setFireDiscussion] = useState('');
  const [zoneForecast, setZoneForecast] = useState('');
  const [burnBanInfo, setBurnBanInfo] = useState('');
  const [burnBans, setBurnBans] = useState<BurnBanResponse | null>(null);
  // Bumped on every ban check, so an older answer can't replace a newer one
  const banRequestRef = React.useRef(0);

  const [lastObservation, setStationObservation] = useState<StationObservation | null>(null);

  const [currentAQI, setCurrentAQI] = useState<AQIObservation[]>([]);
  const [aqiForecast, setAqiForecast] = useState<AQIForecast[]>([]);
  const [aqiMonitors, setAqiMonitors] = useState<AQIMonitor[]>([]);
  const [aqiLoading, setAqiLoading] = useState(false);
  const [aqiErrors, setAqiErrors] = useState<AQIErrors>(NO_AQI_ERRORS);
  // Bumped on every search, so a late answer for an earlier place can't
  // overwrite the current one
  const requestRef = React.useRef(0);
  // Bumped by every search or map click, before its place lookup starts
  const searchRef = React.useRef(0);
  // Bumped on every alert check, so an older answer can't replace a newer one
  const alertRequestRef = React.useRef(0);
  const lastCheckRef = React.useRef(0);
  const lastFullRefreshRef = React.useRef(0);
  // Wall-clock time used to pick the "now" forecast hour and to age out old
  // readings. Ticks while the page stays open.
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Persist prescription anytime it changes
  React.useEffect(() => {
    localStorage.setItem('prfi_prescription', JSON.stringify(prescription));
  }, [prescription]);

  React.useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // MFC burn bans for a location. Any failure is stored as "unavailable" so
  // the status card says so instead of showing no ban.
  const loadBurnBans = useCallback(async (lat: number, lon: number) => {
    const request = ++banRequestRef.current;
    let data: BurnBanResponse;
    try {
      const res = await fetch(`/api/burn-bans?lat=${lat}&lon=${lon}`);
      const body = await res.json().catch(() => null);
      data = res.ok && body?.available === true
        ? body
        : { available: false, reason: body?.reason || 'Burn ban status unavailable', source: body?.source || 'https://www.mfc.ms.gov/burning-info/burn-bans/' };
    } catch {
      data = { available: false, reason: 'Burn ban status unavailable', source: 'https://www.mfc.ms.gov/burning-info/burn-bans/' };
    }
    if (request === banRequestRef.current) setBurnBans(data);
  }, []);

  const loadAlerts = useCallback(async (loc: GeocodedLocation, office: string, isCurrent: Current) => {
    const request = ++alertRequestRef.current;
    const isLatest = () => isCurrent() && request === alertRequestRef.current;
    try {
      const res = await fetch(`/api/alerts?lat=${loc.lat}&lon=${loc.lon}&office=${office}`);
      const data = res.ok ? await res.json() : null;
      if (!isLatest()) return;
      if (data?.alertsAvailable !== true) {
        // Keep the last known alerts on screen, but flag that they're unconfirmed
        setAlertsCheckedAt(null);
        return;
      }
      setAlerts(data.alerts || []);
      setAlertsCheckedAt(Date.now());
      setFireDiscussion(data.fireDiscussion || '');
      setZoneForecast(data.zoneForecast || '');
      setBurnBanInfo(data.burnBanInfo || '');
    } catch (err) {
      console.error('Failed to check alerts:', err);
      if (isLatest()) setAlertsCheckedAt(null);
    }
  }, []);

  /** Forecast grid and narrative. Returns the NWS office, or the HTTP status on failure. */
  const loadWeather = useCallback(async (loc: GeocodedLocation, isCurrent: Current): Promise<{ office: string } | { status: number }> => {
    const res = await fetch(`/api/weather?lat=${loc.lat}&lon=${loc.lon}`);
    if (!res.ok) return { status: res.status };
    const data = await res.json();
    const meta = data.metadata as WeatherMetadata;
    if (isCurrent()) {
      setError(null);
      setNwsOffice(meta.cwa);
      setTimezone(meta.timeZone || 'America/Chicago');
      setWeatherGridData({
        metadata: meta,
        gridFields: data.gridFields,
        lat: loc.lat,
        lon: loc.lon,
        inMississippi: loc.stateAbbr === 'MS' || meta.state === 'MS',
        fetchedAt: Date.now(),
      });
      setNarrativeForecast((data.narrativePeriods || []).map((p: NarrativePeriod) => ({
        name: p.name,
        detailedForecast: p.detailedForecast,
        shortForecast: p.shortForecast,
        temperature: p.temperature,
        temperatureUnit: p.temperatureUnit,
        windSpeed: p.windSpeed,
        windDirection: typeof p.windDirection === 'string' ? p.windDirection.toLowerCase() : '',
        isDaytime: p.isDaytime,
      })));
    }
    return { office: meta.cwa };
  }, []);

  const loadKbdi = useCallback(async (loc: GeocodedLocation, isCurrent: Current) => {
    try {
      const res = await fetch(`/api/kbdi?lat=${loc.lat}&lon=${loc.lon}`);
      const data = res.ok ? await res.json() : null;
      // On a failed refresh keep the earlier value: it changes once a day
      if (data?.kbdi != null && isCurrent()) setKbdi(data);
    } catch { /* shown as n/a */ }
  }, []);

  const loadStation = useCallback(async (loc: GeocodedLocation, isCurrent: Current) => {
    try {
      const stations: { id: string; name: string; lat: number; lon: number }[] =
        await fetch('/us_stations.json').then((r) => r.json());
      const nearest = stations
        .map((s) => ({ s, miles: distanceMiles(loc, s) }))
        .reduce((a, b) => (b.miles < a.miles ? b : a));
      const res = await fetch(`/api/stations?id=${nearest.s.id}`);
      const obs = res.ok ? await res.json() : null;
      if (!isCurrent()) return;
      if (!obs?.hasData) {
        // 404 = the station has no recent report. On an outage keep the last
        // reading; freshObservation() drops it once it is 2 hours old.
        if (res.status === 404) setStationObservation(null);
        return;
      }
      setStationObservation({
        stationId: nearest.s.id,
        stationName: nearest.s.name,
        lat: nearest.s.lat,
        lon: nearest.s.lon,
        temp: obs.temp ?? null,
        humidity: obs.humidity ?? null,
        windSpeed: obs.windSpeed ?? null,
        windDirection: obs.windDirection ?? null,
        windDirectionCardinal: obs.windDirection ? degreesToCardinal(obs.windDirection) : '',
        windGust: obs.windGust ?? null,
        visibility: obs.visibility ?? null,
        weatherCodes: obs.weatherCodes || '',
        // UTC ISO time, so the browser formats it in its own zone
        time: obs.rawTime || obs.time,
        distanceMiles: Math.round(nearest.miles * 10) / 10,
      });
    } catch { /* the page falls back to the forecast hour and says so */ }
  }, []);

  // Air quality loads on its own: AirNow has taken 20+ s to answer, and the
  // forecast and burn status shouldn't wait for it
  const loadAirQuality = useCallback(async (loc: GeocodedLocation, isCurrent: Current) => {
    const load = async <T,>(type: keyof AQIErrors, set: (data: T) => void) => {
      let ok = false;
      try {
        const res = await fetch(`/api/air-quality?type=${type}&lat=${loc.lat}&lon=${loc.lon}`);
        const data = res.ok ? await res.json() : null;
        ok = Array.isArray(data);
        if (ok && isCurrent()) set(data as T);
      } catch { /* flagged below */ }
      if (isCurrent()) setAqiErrors((prev) => ({ ...prev, [type]: !ok }));
    };
    await Promise.all([
      load<AQIObservation[]>('current', setCurrentAQI),
      load<AQIForecast[]>('forecast', setAqiForecast),
      load<AQIMonitor[]>('monitors', setAqiMonitors),
    ]);
    if (isCurrent()) setAqiLoading(false);
  }, []);

  // Keep an open page current: alerts and burn bans every 5 minutes, all of it
  // every 15, and straight away when a sleeping or hidden tab comes back
  React.useEffect(() => {
    if (!location) return;
    const request = requestRef.current;
    const isCurrent = () => request === requestRef.current;

    const refresh = () => {
      const now = Date.now();
      setNowTick(now);
      if (now - lastCheckRef.current < CHECK_INTERVAL_MS - 5000) return;
      lastCheckRef.current = now;
      void loadAlerts(location, nwsOffice, isCurrent);
      void loadBurnBans(location.lat, location.lon);
      if (now - lastFullRefreshRef.current < FULL_REFRESH_MS - 5000) return;
      lastFullRefreshRef.current = now;
      // A failed refresh keeps the forecast on screen; the status card stops
      // showing green once it is too old
      void loadWeather(location, isCurrent).catch(() => {});
      void loadStation(location, isCurrent);
      void loadKbdi(location, isCurrent);
      void loadAirQuality(location, isCurrent);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };

    const interval = setInterval(refresh, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [location, nwsOffice, loadAlerts, loadBurnBans, loadWeather, loadStation, loadKbdi, loadAirQuality]);

  const fetchForecastByCoords = useCallback(async (lat: number, lon: number, place?: GeocodedLocation) => {
    setIsLoading(true);
    setError(null);
    searchRef.current++;
    const request = ++requestRef.current;
    const isCurrent = () => request === requestRef.current;

    try {
      let loc = place;
      if (!loc) {
        // Map click: name the point if we can, but the forecast only needs lat/lon
        const res = await fetch(`/api/geocode?lat=${lat}&lon=${lon}`).catch(() => null);
        const found = res?.ok ? await res.json().catch(() => null) : null;
        loc = found?.displayName
          ? { ...found, lat, lon }
          : { lat, lon, displayName: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, city: '', state: '', stateAbbr: '' };
      }
      if (!isCurrent()) return;
      const target = loc as GeocodedLocation;

      setLocation(target);
      // Clear everything that belongs to the previous place, so a failed
      // load can't leave its forecast, alerts or AQI under the new name
      setWeatherGridData(null);
      setNarrativeForecast([]);
      setNwsOffice('');
      setAlerts([]);
      setAlertsCheckedAt(null);
      setFireDiscussion('');
      setZoneForecast('');
      setBurnBanInfo('');
      setBurnBans(null);
      setCurrentAQI([]);
      setAqiForecast([]);
      setAqiErrors(NO_AQI_ERRORS);
      setStationObservation(null);
      setKbdi(null);
      const startedAt = Date.now();
      setNowTick(startedAt);
      lastCheckRef.current = startedAt;
      lastFullRefreshRef.current = startedAt;

      setAqiLoading(true);
      void loadAirQuality(target, isCurrent);
      void loadBurnBans(target.lat, target.lon);

      const [weather] = await Promise.all([
        loadWeather(target, isCurrent),
        loadKbdi(target, isCurrent),
        loadStation(target, isCurrent),
      ]);
      if (!isCurrent()) return;
      if ('office' in weather) {
        await loadAlerts(target, weather.office, isCurrent);
      } else {
        setError(
          weather.status === 429
            ? 'Too many requests in a short time. Please wait a minute and try again.'
            : 'The NWS forecast is unavailable for this location right now. Please try again shortly.'
        );
      }
    } catch (err) {
      if (isCurrent()) setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }, [loadAirQuality, loadAlerts, loadBurnBans, loadKbdi, loadStation, loadWeather]);

  const forecast = React.useMemo<HourlyForecast[]>(() => {
    if (!weatherGridData) return [];
    const { metadata, gridFields, lat, lon, inMississippi, fetchedAt } = weatherGridData;
    return buildHourlyForecast({
      grid: gridFields,
      lat,
      lon,
      timeZone: metadata.timeZone || 'America/Chicago',
      daysSinceRain: prescription.daysSinceRain,
      inMississippi,
      fetchedAt,
    });
  }, [weatherGridData, prescription.daysSinceRain]);

  const forecastFetchedAt = weatherGridData?.fetchedAt ?? null;
  const lastUpdated = forecastFetchedAt === null ? '' : new Date(forecastFetchedAt).toLocaleString('en-US', {
    timeZone: timezone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });

  const fetchForecast = useCallback(async (locationQuery: string) => {
    setIsLoading(true);
    setError(null);
    const search = ++searchRef.current;
    try {
      const geoRes = await fetch(`/api/geocode?q=${encodeURIComponent(locationQuery)}`);
      if (geoRes.status === 429) {
        throw new Error('Too many searches in a short time. Please wait a minute and try again.');
      }
      if (!geoRes.ok && geoRes.status !== 400) {
        throw new Error('The place search service is not responding. Please try again shortly.');
      }
      const geoData = await geoRes.json();
      if (search !== searchRef.current) return; // a newer search or click took over
      if (!Array.isArray(geoData) || !geoData.length) throw new Error(`Location not found: "${locationQuery}"`);
      const loc = geoData[0] as GeocodedLocation;
      await fetchForecastByCoords(loc.lat, loc.lon, loc);
    } catch (err) {
      if (search !== searchRef.current) return;
      setError(err instanceof Error ? err.message : 'An error occurred');
      setIsLoading(false);
    }
  }, [fetchForecastByCoords]);

  // While the first check is in flight this reads "unavailable", which keeps
  // the card off green until bans are actually confirmed
  const burnBanStatus = React.useMemo(() => {
    const loc = burnBans?.location;
    const county = !loc || loc.lookupFailed ? undefined : loc.county;
    return banStatusForLocation(burnBans, county);
  }, [burnBans]);

  const { index: currentForecastIdx, isCurrent: currentHourIsCurrent } = React.useMemo(
    () => findCurrentHour(forecast, nowTick),
    [forecast, nowTick]
  );

  const alertsAvailable = alertsCheckedAt !== null && nowTick - alertsCheckedAt <= ALERTS_MAX_AGE_MS;
  const stationObservation = React.useMemo(
    () => freshObservation(lastObservation, nowTick),
    [lastObservation, nowTick]
  );

  return (
    <DashboardContext.Provider
      value={{
        location,
        isLoading,
        error,
        prescription,
        setPrescription,
        forecast,
        currentForecastIdx,
        currentHourIsCurrent,
        forecastFetchedAt,
        now: nowTick,
        narrativeForecast,
        nwsOffice,
        timezone,
        lastUpdated,
        alerts,
        alertsAvailable,
        fireDiscussion,
        zoneForecast,
        burnBanInfo,
        burnBans,
        burnBanStatus,
        stationObservation,
        currentAQI,
        aqiForecast,
        aqiMonitors,
        aqiLoading,
        aqiErrors,
        kbdi,
        fetchForecast,
        fetchForecastByCoords,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

function distanceMiles(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 3959 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
