// ============================================================
// MFC daytime smoke-permit minimums
//
// Mississippi Forestry Commission, "Voluntary Smoke Management
// Guidelines" (2022), p. 2: a permit can be issued when mixing
// height is >= 890 m with transport wind >= 3 m/s, or >= 500 m
// with >= 4 m/s. "No permits will be issued if either ... do not
// reach the minimum values."
//
// MFC's burn-plan form and the NWS Jackson fire weather page give
// 3.5 m/s with 500 m. The stricter guideline figure is used here,
// and hours between the two are reported as borderline.
//
// These apply to day permits only. Night permits use the
// Stagnation Index, which the NWS grid data does not carry.
// ============================================================

import type { MFCPermitCheck } from './types';

export const MFC_CRITERIA_TEXT = '500 m with 4 m/s, or 890 m with 3 m/s';

/** NWS Jackson fire weather page: no prescribed burning below this RH (%) */
export const MS_MIN_RH = 25;

// Half of the last digit shown, so 3.97 m/s (displayed 4.0) counts as 4
const M_TOL = 0.5;
const MS_TOL = 0.05;

export function checkMFCPermit(opts: {
  inMississippi: boolean;
  isDay: boolean;
  mixingHeightM: number | null;
  transportWindMs: number | null;
}): MFCPermitCheck {
  const { inMississippi, isDay, mixingHeightM: h, transportWindMs: w } = opts;
  if (!inMississippi) return 'n/a';
  if (!isDay) return 'night';
  if (h === null || w === null) return 'unknown';
  const meets = (minM: number, minMs: number) => h >= minM - M_TOL && w >= minMs - MS_TOL;
  if (meets(890, 3) || meets(500, 4)) return 'met';
  return meets(500, 3.5) ? 'borderline' : 'not-met';
}
