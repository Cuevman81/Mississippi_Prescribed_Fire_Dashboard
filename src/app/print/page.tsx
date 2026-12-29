'use client';

import { useDashboard } from '@/lib/dashboard-context';
import { getBurnQualityColor, CRITICAL_FIRE_ALERTS } from '@/lib/constants';
import { Flame, MapPin, Wind, Thermometer, Droplets, ArrowUpDown, AlertTriangle, Ban } from 'lucide-react';
import { EXEMPTION_LABELS, formatBanTime } from '@/lib/burn-bans';
import { describeMFCPermit } from '@/lib/burn-status';
import { hourBlockers } from '@/lib/burn-windows';
import { placeLabel } from '@/lib/utils';
import { useBurnStatus, useWindowRestrictions } from '@/components/dashboard/WindowRestrictions';

export default function PrintPlanPage() {
  const { location, forecast, currentForecastIdx, prescription, stationObservation, alerts, alertsAvailable, burnBans, burnBanStatus, timezone } = useDashboard();

  const status = useBurnStatus();
  const restrictions = useWindowRestrictions();

  if (!location || !forecast.length) {
    return (
      <div className="p-8 text-center">
        <p>No data available to print. Please search for a location first.</p>
      </div>
    );
  }

  const now = forecast[currentForecastIdx];
  const mfc = describeMFCPermit(now);
  // Dates and times on the plan are in the burn location's time zone
  const today = new Date().toLocaleDateString('en-US', {
    timeZone: timezone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 bg-white text-slate-900 print:p-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row print:flex-row gap-2 justify-between items-start border-b-2 border-slate-900 pb-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Flame className="text-orange-600" /> Prescribed Fire Burn Plan
          </h1>
          <p className="text-slate-500 mt-1">Operational Weather Summary</p>
        </div>
        <div className="sm:text-right print:text-right text-sm">
          <p className="font-bold">{today}</p>
          <p>Generated at: {new Date().toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}</p>
        </div>
      </div>
      
      {!alertsAvailable && (
        <div className="mb-6 p-4 rounded-lg border-2 bg-amber-50 border-amber-500">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-amber-600 flex-shrink-0" />
            <div>
              <h2 className="font-bold text-lg uppercase tracking-tight text-amber-800">
                NWS alerts could not be checked
              </h2>
              <p className="text-sm font-bold mt-0.5 text-amber-700">
                The absence of alerts on this plan is not confirmed. Verify active alerts at weather.gov before ignition.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* County burn ban (MFC) */}
      {burnBanStatus.effect !== 'none' && (
        <div className={`mb-6 p-4 rounded-lg border-2 ${burnBanStatus.effect === 'restricted' ? 'bg-red-50 border-red-600' : 'bg-amber-50 border-amber-500'}`}>
          <div className="flex items-start gap-3">
            <Ban className={`h-6 w-6 flex-shrink-0 ${burnBanStatus.effect === 'restricted' ? 'text-red-600' : 'text-amber-600'}`} />
            <div>
              <h2 className={`font-bold text-lg uppercase tracking-tight ${burnBanStatus.effect === 'restricted' ? 'text-red-800' : 'text-amber-800'}`}>
                {burnBanStatus.effect === 'unknown' ? 'County burn ban status not confirmed' : `County burn ban: ${burnBanStatus.county} County`}
              </h2>
              <p className="text-sm font-bold mt-0.5">{burnBanStatus.message}</p>
              {burnBanStatus.ban?.exemptions && (
                <p className="text-xs mt-1">
                  Exemptions on this order: {burnBanStatus.ban.exemptions.length ? burnBanStatus.ban.exemptions.map((n) => EXEMPTION_LABELS[n]).join('; ') : 'none'}
                </p>
              )}
              <p className="text-xs mt-1 text-slate-600">
                Source: Mississippi Forestry Commission (mfc.ms.gov/burning-info/burn-bans)
                {burnBans?.available ? `, data as of ${formatBanTime(burnBans.asOf)}` : ''}. Miss. Code § 49-19-351.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Critical Alerts Section */}
      {alerts.length > 0 && (
        <div className="mb-6 space-y-2">
          {alerts.map((alert, i) => {
            const isCritical = (CRITICAL_FIRE_ALERTS as readonly string[]).includes(alert.event);
            return (
              <div 
                key={i} 
                className={`p-4 rounded-lg border-2 ${isCritical ? 'bg-red-50 border-red-600' : 'bg-amber-50 border-amber-500'}`}
              >
                <div className="flex items-start gap-3">
                  {isCritical ? (
                    <Flame className="h-6 w-6 text-red-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="h-6 w-6 text-amber-600 flex-shrink-0" />
                  )}
                  <div>
                    <h2 className={`font-bold text-lg uppercase tracking-tight ${isCritical ? 'text-red-800' : 'text-amber-800'}`}>
                      {isCritical ? 'CRITICAL FIRE WEATHER ALERT: ' : 'Weather Alert: '}{alert.event}
                    </h2>
                    <p className={`text-sm font-bold mt-0.5 ${isCritical ? 'text-red-700' : 'text-amber-700'}`}>
                      {alert.headline}
                    </p>
                    {isCritical && (
                      <p className="mt-2 text-xs bg-red-600 text-white px-2 py-1 inline-block font-black rounded uppercase">
                        PRESCRIBED BURNS ARE NOT RECOMMENDED - HIGH SPREAD RISK
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Same decision as the dashboard's status card */}
      <div className={`mb-6 p-4 rounded-lg border-2 ${
        status.level === 'veto' ? 'bg-red-50 border-red-600' : status.level === 'caution' ? 'bg-amber-50 border-amber-500' : 'bg-green-50 border-green-600'
      }`}>
        <h2 className="font-bold text-lg uppercase tracking-tight">
          {status.level === 'veto' ? 'Burn vetoed / restricted' : status.level === 'caution' ? 'Not within prescription' : 'Within prescription'} at time of printing
        </h2>
        {status.reasons.length > 0 && (
          <ul className="mt-1 text-sm font-semibold list-disc pl-5">
            {status.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        )}
        {status.notes.length > 0 && (
          <ul className="mt-1 text-xs list-disc pl-5">
            {status.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
        {mfc && <p className="mt-2 text-xs"><b>MFC day-permit minimums (forecast): {mfc.label}.</b> {mfc.detail}</p>}
      </div>

      {/* Location & Conditions Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-8 mb-8">
        <section>
          <h2 className="text-lg font-bold uppercase tracking-wider text-slate-700 mb-3 border-b pb-1 flex items-center gap-2">
            <MapPin size={18} /> Location
          </h2>
          <div className="space-y-1">
            <p className="text-xl font-bold">{placeLabel(location)}</p>
            <p className="text-sm">{location.displayName}</p>
            <p className="text-sm text-slate-500">Coords: {location.lat.toFixed(4)}, {location.lon.toFixed(4)}</p>
          </div>
          
          <div className="mt-4 p-3 bg-slate-50 rounded border text-sm">
            <h3 className="font-bold mb-1">Nearest Station:</h3>
            {stationObservation ? (
              <>
                <p>{stationObservation.stationName} ({stationObservation.distanceMiles} mi)</p>
                <p className="mt-1">
                  {new Date(stationObservation.time).toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}:{' '}
                  {stationObservation.temp === null ? 'temp n/a' : `${Math.round(stationObservation.temp)}°F`},{' '}
                  {stationObservation.humidity === null ? 'RH n/a' : `${Math.round(stationObservation.humidity)}% RH`},{' '}
                  {stationObservation.windSpeed === null ? 'wind n/a' : `wind ${stationObservation.windDirectionCardinal} ${Math.round(stationObservation.windSpeed)} mph`}
                  {stationObservation.windGust !== null && ` gusting ${Math.round(stationObservation.windGust)}`}
                </p>
              </>
            ) : (
              <p>No reading from the last 2 hours</p>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold uppercase tracking-wider text-slate-700 mb-3 border-b pb-1 flex items-center gap-2">
            <Flame size={18} /> Prescription
          </h2>
          <div className="grid grid-cols-2 gap-y-2 text-sm">
            <div className="font-medium">RH Range:</div>
            <div>{prescription.humidityMin}% - {prescription.humidityMax}%</div>
            
            <div className="font-medium">Temp Range:</div>
            <div>{prescription.tempMin}°F - {prescription.tempMax}°F</div>
            
            <div className="font-medium">Wind Range:</div>
            <div>{prescription.windSpeedMin} - {prescription.windSpeedMax} mph</div>
            
            <div className="font-medium">Max Gusts:</div>
            <div>{prescription.windGustMax} mph</div>

            <div className="font-medium">Min VI:</div>
            <div>{prescription.minVentilationIndex.toLocaleString()}</div>

            <div className="font-medium text-orange-700">Days Since Rain (Rx):</div>
            <div className="text-orange-700 font-bold">{prescription.daysSinceRain} days</div>
          </div>
          <p className="mt-2 text-[10px] text-slate-400 italic">
            * &apos;Days Since Rain&apos; is a manual prescription parameter used for fuel moisture models.
          </p>
        </section>
      </div>

      {/* Current Conditions Table */}
      <section className="mb-8">
        <h2 className="text-lg font-bold uppercase tracking-wider text-slate-700 mb-3 border-b pb-1">
          Current Forecasted Conditions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-4">
          <div className="p-4 border rounded text-center">
            <Thermometer className="mx-auto mb-1 text-slate-400" size={20} />
            <p className="text-xs uppercase font-bold text-slate-500">Temp</p>
            <p className="text-2xl font-bold">{now.temp}°F</p>
          </div>
          <div className="p-4 border rounded text-center">
            <Droplets className="mx-auto mb-1 text-slate-400" size={20} />
            <p className="text-xs uppercase font-bold text-slate-500">Humidity</p>
            <p className="text-2xl font-bold">{now.humidity}%</p>
          </div>
          <div className="p-4 border rounded text-center">
            <Wind className="mx-auto mb-1 text-slate-400" size={20} />
            <p className="text-xs uppercase font-bold text-slate-500">Wind</p>
            <p className="text-2xl font-bold">{now.windDirectionCardinal} {now.windSpeed} mph</p>
          </div>
          <div className="p-4 border rounded text-center">
            <ArrowUpDown className="mx-auto mb-1 text-slate-400" size={20} />
            <p className="text-xs uppercase font-bold text-slate-500">Vent Index</p>
            <p className="text-2xl font-bold">{now.ventilationIndex?.toLocaleString() ?? 'n/a'}</p>
          </div>
        </div>
      </section>

      {/* 12-Hour Outlook Table */}
      <section className="mb-8">
        <h2 className="text-lg font-bold uppercase tracking-wider text-slate-700 mb-3 border-b pb-1">
          12-Hour Hourly Outlook
        </h2>
        <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-100">
              <th className="border p-2 text-left">Time</th>
              <th className="border p-2 text-center">Temp</th>
              <th className="border p-2 text-center">RH</th>
              <th className="border p-2 text-center">Wind</th>
              <th className="border p-2 text-center">Dispersion</th>
              <th className="border p-2 text-center">Burn Score</th>
            </tr>
          </thead>
          <tbody>
            {forecast.slice(currentForecastIdx, currentForecastIdx + 12).map((h, i) => {
              const blockers = hourBlockers(h, prescription, restrictions);
              return (
              <tr key={i}>
                <td className="border p-2 font-medium">
                  {new Date(h.time).toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' })}
                </td>
                <td className="border p-2 text-center">{h.temp}°F</td>
                <td className="border p-2 text-center">{h.humidity}%</td>
                <td className="border p-2 text-center">{h.windDirectionCardinal} {h.windSpeed} mph</td>
                <td className="border p-2 text-center text-xs">{h.dispersionCategory}</td>
                <td className="border p-2 text-center font-bold" style={{ color: blockers.length ? '#475569' : getBurnQualityColor(h.burnScore) }}>
                  {blockers.length > 0 && '× '}{h.burnQuality}
                  {blockers.length > 0 && <span className="block text-[10px] font-normal">{blockers.join(', ')}</span>}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        <p className="mt-1 text-[10px] text-slate-500">
          The score uses fixed general thresholds, not the prescription above. &times; marks an hour that is ruled out, with the reasons.
        </p>
      </section>

      {/* Smoke Management */}
      <section className="mb-8">
        <h2 className="text-lg font-bold uppercase tracking-wider text-slate-700 mb-3 border-b pb-1">
          Smoke Management & Fire Behavior
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-sm">
          <div className="p-3 border rounded">
            <p className="font-bold mb-1">Smoke Dispersion:</p>
            <p>{now.dispersionDescription}</p>
            <p className="mt-2 text-xs">Mixing Height: {now.mixingHeight === null ? 'not available' : `${now.mixingHeight.toLocaleString()} ft`}</p>
            <p className="text-xs">Transport Wind: {now.transportWindSpeed === null ? 'not available' : `${now.transportWindDirectionCardinal} ${now.transportWindSpeed} mph`}</p>
          </div>
          <div className="p-3 border rounded">
            <p className="font-bold mb-1">Fire Indices:</p>
            <p>Probability of Ignition (NWCG table): {now.ignitionProbability <= 10 && '≤'}{now.ignitionProbability}%</p>
            <p>1-Hour Fuel Moisture: {now.fuelMoisture1hr}%</p>
            <p>10-Hour Fuel Moisture (estimate): {now.fuelMoisture10hr}%</p>
            {now.hainesIndex !== null && <p>Haines Index: {now.hainesIndex}</p>}
          </div>
        </div>
      </section>

      {/* Footer / Notes */}
      <div className="border-t pt-4 mt-8">
        <div className="flex justify-between items-end">
          <div className="flex-1">
            <h3 className="font-bold text-xs uppercase text-slate-400 mb-2">Notes / Observations</h3>
            <div className="h-24 border-2 border-dashed border-slate-200 rounded"></div>
          </div>
          <div className="ml-8 text-right text-[10px] text-slate-400">
            <p>Source: Prescribed Fire Weather Dashboard v3.0</p>
            <p>Data: NWS, AirNow, NOAA HMS, MFC, IEM</p>
          </div>
        </div>
      </div>

      {/* Print Button - hidden during actual print */}
      <div className="mt-8 flex justify-center print:hidden">
        <button 
          onClick={() => window.print()}
          className="bg-slate-900 text-white px-6 py-2 rounded-lg font-bold hover:bg-slate-800 transition-colors"
        >
          Print Burn Plan
        </button>
      </div>
    </div>
  );
}
