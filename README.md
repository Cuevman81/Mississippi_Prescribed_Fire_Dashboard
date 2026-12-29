# Mississippi Prescribed Fire Weather Dashboard

[![View Live Dashboard](https://img.shields.io/badge/🚀-View%20Live%20Dashboard-orange?style=for-the-badge)](https://mississippi-prescribed-fire-dashboa.vercel.app/)

A comprehensive web-based decision support tool for prescribed fire managers, providing real-time weather, air quality, and fire behavior indices.

## 🚀 Key Features

The site has a dashboard plus pages for Forecast, Burn Windows, Air Quality, Fire & Smoke, Permits, Drought, Safety and a printable summary. Search for any U.S. place (OpenStreetMap Nominatim) or click the map to set the burn unit's location.

### 1. Dashboard
*   **Burn Status Summary:** "Within Prescription" only when every check passes; otherwise "Not Within Prescription" with a chip for each reason. It checks the current forecast hour (temperature, RH, wind, gusts, ventilation index, rain and thunderstorms) and the latest nearby station reading (temperature, RH, wind, gusts, reported rain or thunder). It is never green when NWS data needed for a check is missing, when there is no forecast for the current hour, or when the loaded forecast is more than 3 hours old. The card says when no recent station reading was available. Forecasts reload every 15 minutes while the page is open.
*   **MFC day-permit minimums:** For Mississippi locations, the forecast mixing height and transport wind are compared with MFC's published minimums, in MFC's units (see [MFC Day-Permit Minimums](#mfc-day-permit-minimums)).
*   **Critical Fire Alerts ("Veto"):** NWS Red Flag Warnings, Fire Weather Watches, Fire Warnings, Extreme Fire Danger and Extreme Heat Warnings turn the status card to BURN VETOED / RESTRICTED. An AirNow Ozone Action Day does the same for that day in DeSoto, Hancock, Harrison and Jackson counties, where MFC prohibits burning on those days; from March through October the card is not green there without an AirNow ozone forecast for today. Alerts are requested for the exact point, which matters on the coast, where fire weather zones and public forecast zones have different numbers. Dense Smoke, Air Stagnation and Dense Fog advisories are always shown. Alerts auto-refresh every 5 minutes, and if NWS alerts cannot be checked the status card says so instead of showing green.
*   **County Burn Bans:** Statewide list of Mississippi counties under a burn ban, from Mississippi Forestry Commission (MFC) data, with an "as of" time, a link to MFC, each order's exemptions, and banned counties highlighted on the maps. If the selected location is in a banned county, the status card shows it prominently (see [County Burn Bans](#county-burn-bans) for when a ban vetoes the burn).
*   **Fuel and drought alerts:** Banners when fine dead fuel moisture falls below the 7% southern Rx floor (red below 5%) and when observed KBDI is above 600.
*   **Current Conditions:** Latest observation from the nearest ASOS/AWOS station (via the Iowa Environmental Mesonet), alongside the NWS gridded forecast. It falls back to the forecast hour when the observation is more than 2 hours old. A badge appears when the station reports rain or thunder, or the forecast has them this hour. Days since rain is your own setting.
*   **Smoke Dispersion:** Ventilation index category, Lavdas Atmospheric Dispersion Index with stability class, and the overnight peak LVORI (smoke/fog road risk).
*   **Fire Weather Indices:** Surface and transport wind, mixing height, precipitation chance, KBDI, Fosberg FWI, 1/10/100-hour fuel moisture and ignition probability. The Haines index appears only where NWS supplies it, which the Mississippi offices do not. Values NWS does not supply read "Not available".
*   **Burn Window Outlook:** The next three runs of hours in the coming 72 (two or more in a row) that pass the same forecast checks as the status card. A window is marked VETOED if it runs into an Ozone Action Day, if it starts before an active NWS critical fire weather alert ends (the alert's NWS `ends` time; an alert with no end time covers every window) or if the county is under a ban that vetoes the burn (every window). An exempting ban, an unknown ban status, or NWS alerts that could not be checked add a note above the windows.
*   **Charts:** 24-hour burn quality score, with ruled-out hours faded, and a 48-hour temperature/RH/wind trend.

### 2. Prescription (Rx) Settings
*   **Presets:** Default, Grassland / Fuel Model 1, Pine Understory, and Site Prep / High Fuel.
*   **Custom thresholds:** Sliders for RH, wind, maximum gusts (default 25 mph), temperature, minimum ventilation index and days since rain. Settings are saved in the browser. Open them from the Rx Parameters button in the header (an icon button on phones).

### 3. Pages
*   **Forecast:** NWS narrative forecast, the office's Fire Weather Forecast (FWF) discussion and zone text, and a 72-hour hourly table with CSV export. Hours that are ruled out list the reasons.
*   **Burn Windows:** Heatmap of burn quality by hour. The cell colour is the general 0–100 burn quality score, which uses fixed thresholds rather than your prescription; hours that are ruled out (outside your prescription, rain or storms, below MFC minimums, or missing NWS data) are hatched grey and marked ×, and hours under a veto (NWS alert or burn ban, as above) are hatched red and marked ⊘. Hovering a cell shows its score and what rules it out. Daytime (10 AM–4 PM) windows of 2+ hours that pass every check are listed, with the same veto marking and notes as the dashboard outlook.
*   **Air Quality:** Current AQI and today/tomorrow AQI forecasts from EPA AirNow, and a map of Mississippi PM2.5 and ozone monitors. In Mississippi these forecasts and monitors are MDEQ's, reported through AirNow. MDEQ issues forecasts from March through October. Burn advice is shown when AQI exceeds 100 or 150.
*   **Fire & Smoke:** NOAA Hazard Mapping System (HMS) satellite fire detections and analyst-drawn smoke polygons, by region and date. Either layer can be switched off from the map's layer control. A file that is unpublished or fails to load is reported as such, not as zero.
*   **Permits:** MFC burn permit records: summary and year-over-year statistics, maps of dispersion quality, permit density and smoke direction, charts by county and permit type, and a sortable table with date filters. MFC records transport wind in m/s and mixing height in metres; they are converted to mph and feet before the ventilation index is graded. Today's permits show the current NWS values for their county instead. If MFC does not return the complete record set, the page says so rather than showing partial counts.
*   **Drought:** Latest U.S. Drought Monitor map, labelled with the date the map is valid for (read from the USDM shapefile name).
*   **Safety:** A go/no-go checklist (saved in the browser), burn guidelines, an index reference and links to external resources.

### 4. Printable Burn Plan
*   Summary of the location, the same burn status and reasons as the dashboard, MFC day-permit minimums, the nearest station reading, current forecast hour, prescription criteria and a 12-hour hourly outlook, with space for notes. The app header and sidebar are left off the printout.
*   Safety section at the top: every active NWS alert (critical fire weather alerts highlighted), a warning when alerts could not be checked, and the county burn ban status.

## 🔗 Quick Access

The dashboard is fully hosted and ready for use at:  
**[https://mississippi-prescribed-fire-dashboa.vercel.app/](https://mississippi-prescribed-fire-dashboa.vercel.app/)**

No installation or technical setup is required for end users. Simply open the link in any modern web browser.

## 🛠 Technical Stack (For Developers)

*   **Framework:** [Next.js 16+](https://nextjs.org/) (React 19) with Turbopack
*   **Mapping:** Leaflet & React-Leaflet on keyless Esri basemaps (Powered by Esri), leaflet.heat for permit density, shpjs to read the HMS and Drought Monitor shapefiles
*   **Charts:** Recharts (burn quality, weather trends, permit statistics)
*   **Other:** Tailwind CSS with Radix UI components, Framer Motion, Vercel Analytics, Vitest for unit tests
*   **Data Sources:** NWS API, EPA AirNow, NOAA HMS, U.S. Drought Monitor, MFC (burn permits and county burn bans), Iowa Environmental Mesonet (station observations), RCC-ACIS (PRISM grids for KBDI), OpenStreetMap Nominatim (place search).

To run it locally: `npm install`, put `AIRNOW_API_KEY` (and optionally `NWS_USER_AGENT`, the User-Agent sent to NWS and Nominatim) in `.env.local`, then `npm run dev`. `npm test` runs the unit tests.

### Fire Science Foundations

The core indices come from published, citable methods:

*   **Atmospheric Dispersion Index (ADI):** Implementation of Lavdas (1986), USDA Forest Service Research Paper SE-256, including Turner (1964) stability classification from solar elevation, cloud cover and wind. Unit tests check it against 25 of the published test cases in Table 5 of the paper.
*   **LVORI:** Low Visibility Occurrence Risk Index (Lavdas & Achtemeier 1995) for nighttime smoke/fog road hazards, with operational thresholds from USDA GTR SRS-103.
*   **KBDI:** Keetch-Byram Drought Index (Keetch & Byram 1968, Alexander 1990 correction) computed daily from observed NOAA/PRISM rainfall and temperature (RCC-ACIS). Mean annual rainfall is the 1991–2020 PRISM normal for the point; if that is unavailable, the last 365 days are used.
*   **Fosberg Fire Weather Index** (Fosberg 1978) for instantaneous fire-weather severity.
*   **1-hour fuel moisture:** Simard (1968) equilibrium moisture content, with ignition alerts keyed to southern Rx guide fine-fuel thresholds.
*   **Ignition probability:** NWCG Probability of Ignition table (Fire Behavior Field Reference Guide, PMS 437), from temperature, 1-hour fuel moisture and shading (cloud cover over 50%).
*   **Ventilation Index:** mixing height × transport wind, in ft × mph, with the dashboard's own category bands (below 20,000 is Poor, 40,000 and up is Good).

These are simpler estimates, not published models: 10- and 100-hour fuel moisture (exponential drying toward this hour's EMC over the days-since-rain setting), and the 0–100 burn quality score.

### MFC Day-Permit Minimums

MFC's 2022 prescribed burning guidelines say a day permit can be issued with a mixing height of at least **500 m and transport wind of 4 m/s**, or at least **890 m and 3 m/s**. In Mississippi, daytime hours below both pairs do not show green and are left out of burn windows. MFC's burn plan form and NWS Jackson give 3.5 m/s for the first pair, so 3.5–4 m/s is shown as borderline: ask MFC dispatch. Hours with RH under 25% are ruled out too, whatever the prescription sliders say. Night burns are not judged by these figures. MFC issues the permit; the dashboard is only a guide.

### County Burn Bans

**Source.** MFC posts its [burn ban map](https://www.mfc.ms.gov/burning-info/burn-bans/) as an image, but the same data drives MFC's Survey123 burn permit application and is public on MFC's ArcGIS organization:

*   [MFC Burn Permits County Boundaries](https://services5.arcgis.com/hE6urTTXj32LRUqx/arcgis/rest/services/MFC_Burn_Permits_County_Boundaries/FeatureServer/0): one polygon per county with `hasCountyBan` / `hasMFCBan`. This is the ban list and the map outlines. The layer's `dataLastEditDate` is the "as of" time (MFC's notebook refreshes it hourly).
*   [ms_counties_burn_ban_info.csv](https://www.arcgis.com/home/item.html?id=e909364200594201a846c2f46326313a): which numbered exemptions from MFC's exemption key each county's order lists (1 MFC, 2 Certified Burn Managers, 3 County Fire Services, 4 Commercial contractors, 5 Agricultural field burn). Exemption 6, "Other", is not in the feed.

Both are county-level only. The app does not touch the permit layer for bans, and requests only county name and ban flags.

**When a ban vetoes the burn.** Under [Miss. Code § 49-19-351](https://law.justia.com/codes/mississippi/title-49/chapter-19/restrictions-on-outdoor-burning/section-49-19-351/), a county Board of Supervisors may "prohibit or restrict" outdoor burning once MFC finds drought or wildfire conditions. Violation is a misdemeanor ($100–$500). Neither that section nor the Prescribed Burning Act (§ 49-19-301 et seq.) exempts prescribed burning; each order lists its own exemptions. So for the selected county:

*   **Ban whose order lists exemption 2 (Certified Burn Managers):** a prominent warning, not a veto. A certified prescribed burn manager may burn under an MFC burn permit; all other burning is prohibited.
*   **Ban whose order does not list exemption 2, or an MFC ban:** RESTRICTED veto, the same as a Red Flag Warning.
*   **Ban whose exemptions could not be read:** a warning that the exemption status is unknown. The status card is not green until the county order can be checked, but this is not a veto.

**Failing visibly.** If the MFC county layer cannot be reached, is incomplete (not all 82 counties) or is malformed, the dashboard says "Burn ban status unavailable" and the status card never shows green. It never shows "no bans" in that case. The same applies when the county lookup for the selected point fails, or when MFC's data is more than a day old and the county shows no ban.

**Not covered.** Statewide or partial-state bans proclaimed by the Governor (e.g. 2023, with no exemptions) are published as press releases. The feed may not reflect them, so check mfc.ms.gov during statewide drought. Ban expiry dates are on the MFC order, not in the feed. The NWS Fire Weather Notification (FWN) check is kept as a secondary notice, but Mississippi's offices (JAN, MEG, MOB, LIX) issue none at present.

### Data Integrity & Security

*   **Unit-aware NWS conversions:** All grid values (transport wind, mixing height, temperature) are converted using the unit-of-measure (`uom`) declared by the NWS API rather than hardcoded assumptions, so the Ventilation Index is computed in consistent units.
*   **Timestamp-aligned forecasts:** NWS time series are joined by timestamp (not array index), correctly handling multi-hour and multi-day duration encodings. Gaps stay blank: no value is carried forward or filled with a default, and an hour that lacks data for a check is never recommended.
*   **Location-correct dispersion modeling:** Atmospheric stability uses the sun's elevation at the forecast location and hour.
*   **Location time zone:** Forecast hours, burn windows, charts and the printable plan show times in the forecast location's time zone (from NWS), not the viewer's computer.
*   **Hardened API layer:** All API routes validate coordinates, station IDs, dates, and payload sizes; security headers (Content-Security-Policy, X-Frame-Options, nosniff, Referrer-Policy) are applied site-wide. The browser fetches data only from this site (`connect-src 'self'`); upstream services, MFC's ArcGIS burn ban data included, are called from the server routes, so they need no CSP entry. Map tiles (Esri), Leaflet's stylesheet (unpkg) and Vercel Analytics are the only third-party assets the page loads.

## 📄 Disclaimer
This dashboard is a decision-support tool only. All burn decisions must be made by qualified prescribed fire managers using current field conditions. Always verify conditions on-site before ignition.

---
*Developed by Rodney Cuevas, RCuevas@mdeq.ms.gov for the Mississippi Department of Environmental Quality (MDEQ)*
