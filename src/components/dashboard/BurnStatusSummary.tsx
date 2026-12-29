'use client';

import { CheckCircle2, XCircle, Info, Ban, ExternalLink, FileCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useDashboard } from '@/lib/dashboard-context';
import { CRITICAL_FIRE_ALERTS } from '@/lib/constants';
import { EXEMPTION_LABELS, formatBanTime } from '@/lib/burn-bans';
import { describeMFCPermit } from '@/lib/burn-status';
import { useBurnStatus } from './WindowRestrictions';
import { motion } from 'framer-motion';

export function BurnStatusSummary() {
  const { forecast, currentForecastIdx, prescription, alerts, burnBans, burnBanStatus } = useDashboard();
  const status = useBurnStatus();
  const nowForecast = forecast[currentForecastIdx];

  if (!nowForecast) return null;

  const { reasons, notes } = status;
  const banVeto = burnBanStatus.effect === 'restricted';
  const hasNwsVeto = alerts.some((a) => (CRITICAL_FIRE_ALERTS as readonly string[]).includes(a.event));
  const hasCriticalAlert = status.level === 'veto';
  const isInPrescription = status.level === 'go';
  const banNotice = burnBanStatus.ban && (burnBanStatus.effect === 'restricted' || burnBanStatus.effect === 'warning');
  const mfc = describeMFCPermit(nowForecast);

  let borderColor = 'border-l-green-500';
  let bgColor = 'bg-green-50/50';
  let textColor = 'text-green-800';

  if (hasCriticalAlert) {
    borderColor = 'border-l-red-600';
    bgColor = 'bg-red-50/80';
    textColor = 'text-red-900';
  } else if (!isInPrescription) {
    borderColor = 'border-l-amber-500';
    bgColor = 'bg-amber-50/50';
    textColor = 'text-amber-800';
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      <Card className={`border-l-8 shadow-lg ${borderColor} ${bgColor} backdrop-blur-md`}>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            {isInPrescription ? (
              <CheckCircle2 className={`h-8 w-8 text-green-600 mt-0.5`} />
            ) : (
              <XCircle className={`h-8 w-8 ${hasCriticalAlert ? 'text-red-600' : 'text-amber-600'} mt-0.5`} />
            )}
            <div>
              <h3 className={`font-extrabold text-xl ${textColor}`}>
                {hasCriticalAlert ? 'BURN VETOED / RESTRICTED' : isInPrescription ? 'Within Prescription' : 'Not Within Prescription'}
              </h3>
              <p className="text-sm font-medium text-slate-700 mt-1">
                {hasNwsVeto
                  ? 'NWS critical fire weather alert is active. Burning is not recommended.'
                  : banVeto
                  ? `${burnBanStatus.county} County is under a burn ban that does not exempt certified burn managers. Burning is prohibited.`
                  : hasCriticalAlert
                  ? 'Burning is prohibited at this location today.'
                  : isInPrescription
                    ? status.usedStation
                      ? 'The forecast for this hour and the latest station reading both meet your criteria. Verify on site before ignition.'
                      : 'The forecast for this hour meets your criteria. No recent station reading was available to confirm it.'
                    : 'One or more checks did not pass. See the reasons listed here.'}
              </p>
            </div>
          </div>

          {!isInPrescription && reasons.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {reasons.map((reason, i) => (
                <span key={i} className="px-3 py-1 bg-amber-100/80 text-amber-900 text-xs font-bold rounded-full border border-amber-300 shadow-sm">
                  {reason}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 bg-white/70 shadow-sm p-3 rounded-xl border border-slate-200">
            <div className="flex items-center gap-1.5 text-slate-800">
              <Info className="h-4 w-4" />
              <span>Active Rx:</span>
            </div>
            <span className="bg-slate-100 px-2 py-1 rounded">RH: {prescription.humidityMin}-{prescription.humidityMax}%</span>
            <span className="bg-slate-100 px-2 py-1 rounded">Wind: {prescription.windSpeedMin}-{prescription.windSpeedMax} mph</span>
            <span className="bg-slate-100 px-2 py-1 rounded">Gusts: up to {prescription.windGustMax} mph</span>
            <span className="bg-slate-100 px-2 py-1 rounded">Temp: {prescription.tempMin}-{prescription.tempMax}°F</span>
          </div>
          </div>

          {notes.length > 0 && (
            <ul className="text-xs text-slate-600 list-disc pl-5 space-y-0.5">
              {notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}

          {mfc && (
            <div className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
              mfc.tone === 'good' ? 'border-green-300 bg-green-50 text-green-900'
                : mfc.tone === 'warn' ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white/70 text-slate-700'
            }`}>
              <FileCheck className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <p>
                <b>MFC day-permit minimums (forecast): {mfc.label}.</b> {mfc.detail} MFC issues the permit; this is only a guide.
              </p>
            </div>
          )}

          {banNotice && burnBanStatus.ban && burnBans?.available && (
            <div
              role="alert"
              className={`rounded-lg border-2 p-3 text-sm ${
                burnBanStatus.effect === 'restricted'
                  ? 'border-red-700 bg-red-600 text-white'
                  : 'border-orange-600 bg-orange-50 text-orange-950'
              }`}
            >
              <p className="flex items-center gap-2 font-black uppercase tracking-tight">
                <Ban className="h-5 w-5 flex-shrink-0" />
                Burn ban in effect: {burnBanStatus.county} County
              </p>
              <p className="mt-1 font-semibold">
                {burnBanStatus.ban.mfcBan
                  ? 'Mississippi Forestry Commission ban: no outdoor burning of any kind, regardless of exemptions.'
                  : burnBanStatus.ban.exemptions === null
                    ? 'Exemption status unknown: MFC\'s exemption data could not be read. Confirm with MFC or the county whether certified burn managers are exempt before ignition.'
                    : burnBanStatus.effect === 'warning'
                      ? 'This county\'s order exempts Certified Burn Managers. A certified prescribed burn manager may burn under an MFC burn permit; all other outdoor burning is prohibited.'
                      : 'This county\'s order does not exempt Certified Burn Managers. Prescribed burning is prohibited until the ban ends.'}
              </p>
              {burnBanStatus.ban.exemptions && !burnBanStatus.ban.mfcBan && (
                <p className="mt-1 text-xs">
                  Exemptions on this order:{' '}
                  {burnBanStatus.ban.exemptions.length
                    ? burnBanStatus.ban.exemptions.map((n) => `${n} ${EXEMPTION_LABELS[n]}`).join(' · ')
                    : 'none'}
                </p>
              )}
              <p className="mt-1 text-xs opacity-90">
                Miss. Code § 49-19-351 · MFC data as of {formatBanTime(burnBans.asOf)} ·{' '}
                <a href={burnBans.source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">
                  mfc.ms.gov <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
