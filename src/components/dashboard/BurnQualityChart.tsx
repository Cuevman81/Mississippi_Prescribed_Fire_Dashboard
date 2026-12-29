'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDashboard } from '@/lib/dashboard-context';
import { getBurnQualityColor } from '@/lib/constants';
import { hourBlockers } from '@/lib/burn-windows';
import { useWindowRestrictions } from './WindowRestrictions';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from 'recharts';

export function BurnQualityChart() {
  const { forecast, currentForecastIdx, timezone, prescription } = useDashboard();
  const restrictions = useWindowRestrictions();

  if (!forecast.length) return null;

  // Show next 24 hours starting from current time
  const data = forecast.slice(currentForecastIdx, currentForecastIdx + 24).map((h) => {
    const d = new Date(h.time);
    return {
      time: d.toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', hour12: true }),
      score: h.burnScore,
      quality: h.burnQuality,
      color: getBurnQualityColor(h.burnScore),
      blockers: hourBlockers(h, prescription, restrictions),
    };
  });

  return (
    <Card className="bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-slate-500">
          Burn Quality — Next 24 Hours
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
            <XAxis
              dataKey="time"
              tick={{ fontSize: 11 }}
              interval="preserveStartEnd"
            />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const d = payload[0].payload;
                return (
                  <div className="bg-white border rounded-lg shadow-lg p-2 text-sm">
                    <p className="font-medium">{d.time}</p>
                    <p style={{ color: d.color }} className="font-bold">
                      {d.score === null ? 'No score: NWS data missing' : `${d.quality} (${d.score})`}
                    </p>
                    {d.blockers.length > 0 && (
                      <p className="text-xs font-medium text-red-700">Ruled out: {d.blockers.join(', ')}</p>
                    )}
                  </div>
                );
              }}
            />
            <ReferenceLine y={70} stroke="#22c55e" strokeDasharray="3 3" />
            <ReferenceLine y={50} stroke="#eab308" strokeDasharray="3 3" />
            <Bar dataKey="score" radius={[2, 2, 0, 0]}>
              {data.map((entry, index) => (
                // Hours that are ruled out are faded and dashed, so a high score can't read as a go
                <Cell
                  key={index}
                  fill={entry.color}
                  fillOpacity={entry.blockers.length ? 0.2 : 1}
                  stroke={entry.blockers.length ? '#64748b' : undefined}
                  strokeDasharray={entry.blockers.length ? '3 2' : undefined}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-green-600 inline-block" /> Excellent/Good
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-yellow-500 inline-block" /> Fair
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-orange-500 inline-block" /> Marginal
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-red-600 inline-block" /> Poor
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded border border-dashed border-slate-500 bg-slate-100 inline-block" /> Ruled out (outside your Rx, weather hazard or veto)
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
