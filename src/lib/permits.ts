// ============================================================
// MFC burn permit weather
//
// MFC records mixing height in metres and transport wind in m/s
// (Voluntary Smoke Management Guidelines, 2022, p. 2). The page
// shows feet and mph, and grades the ventilation index in ft x mph.
// ============================================================

const FT_PER_M = 3.28084;
const MPH_PER_MS = 2.23694;

/** Permit page grade for a ventilation index in ft x mph */
export function permitDispersionQuality(vi: number | null): string {
  if (vi === null) return 'Not recorded';
  if (vi < 20000) return 'Poor (Trapping)';
  if (vi < 40000) return 'Fair';
  return 'Good (Clearing)';
}

/** MFC's recorded values (text, sometimes blank) in the page's units */
export function convertPermitWeather(windSpeedMs: unknown, mixingHeightM: unknown) {
  const positive = (v: unknown) => {
    const n = parseFloat(String(v ?? ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const w = positive(windSpeedMs);
  const h = positive(mixingHeightM);
  const vi = w === null || h === null ? null : Math.round(h * FT_PER_M * w * MPH_PER_MS);
  return {
    windSpeed: w === null ? null : Math.round(w * MPH_PER_MS * 10) / 10,
    mixingHeight: h === null ? null : Math.round(h * FT_PER_M),
    ventilationIndex: vi,
    dispersionQuality: permitDispersionQuality(vi),
  };
}
