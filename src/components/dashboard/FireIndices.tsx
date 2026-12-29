'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDashboard } from '@/lib/dashboard-context';
import { formatNumber, formatWind } from '@/lib/weather-utils';
import { FFWI_SIGNIFICANT, FUEL_MOISTURE_1HR } from '@/lib/constants';
import { motion } from 'framer-motion';

export function FireIndices() {
  const { forecast, currentForecastIdx, kbdi, prescription } = useDashboard();
  const current = forecast[currentForecastIdx] || forecast[0];

  if (!current) return null;

  const indices = [
    {
      label: 'Surface Wind',
      value: formatWind(current.windDirectionCardinal, current.windSpeed, current.windGust),
      warn: current.windGust !== null && current.windGust > prescription.windGustMax ? `Gusts over your ${prescription.windGustMax} mph limit` : undefined,
    },
    {
      label: 'Transport Wind',
      value: current.transportWindSpeed === null
        ? 'Not available'
        : `${current.transportWindDirectionCardinal} ${current.transportWindSpeed} mph (${current.transportWindSpeedMs} m/s)`,
    },
    {
      label: 'Mixing Height',
      value: current.mixingHeight === null
        ? 'Not available'
        : `${formatNumber(current.mixingHeight)} ft (${formatNumber(Math.round(current.mixingHeight / 3.28084))} m)`,
    },
    {
      label: 'Haines Index',
      value: `${current.hainesIndex}`,
      warn: (current.hainesIndex ?? 0) >= 5 ? 'Elevated fire potential' : undefined,
      // NWS sends no Haines Index for Mississippi, among other places
      show: current.hainesIndex !== null,
    },
    {
      label: 'Precip Chance',
      value: current.precipChance === null ? 'Not available' : `${current.precipChance}%`,
      show: current.precipChance !== 0,
    },
    {
      label: 'KBDI (observed)',
      value: kbdi ? `${kbdi.kbdi} — ${kbdi.category}` : 'n/a',
      warn: kbdi && kbdi.kbdi >= 600 ? 'Severe drought' : undefined,
    },
    {
      label: 'Fosberg FWI',
      value: `${current.ffwi}`,
      warn: current.ffwi >= FFWI_SIGNIFICANT ? 'Significant fire weather' : undefined,
    },
    {
      label: '1-Hr Fuel Moisture',
      value: `${current.fuelMoisture1hr}%`,
      warn: current.fuelMoisture1hr < FUEL_MOISTURE_1HR.EXTREME
        ? 'Spotting likely (<5%)'
        : current.fuelMoisture1hr < FUEL_MOISTURE_1HR.ELEVATED
          ? 'Below 7% Rx floor'
          : undefined,
    },
    {
      label: '10-Hr Fuel Moisture (est.)',
      value: `${current.fuelMoisture10hr}%`,
    },
    {
      label: '100-Hr Fuel Moisture (est.)',
      value: `${current.fuelMoisture100hr}%`,
    },
    {
      label: 'Ignition Probability (NWCG)',
      value: `${current.ignitionProbability <= 10 ? '≤' : ''}${current.ignitionProbability}%`,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 0.2, duration: 0.4 }}
    >
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-slate-500">
            Fire Weather Indices
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
            {indices.filter((i) => i.show !== false).map((item) => (
              <div key={item.label}>
                <p className="text-xs text-slate-400 font-medium">{item.label}</p>
                <p className="text-sm font-semibold text-slate-900">{item.value}</p>
                {item.warn && (
                  <p className="text-xs text-red-600 font-medium">{item.warn}</p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] text-slate-400">
            10- and 100-hour moisture are estimates from this hour&apos;s weather and your days-since-rain setting.
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
