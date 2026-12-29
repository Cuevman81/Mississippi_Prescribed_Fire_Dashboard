'use client';

import { useDashboard } from '@/lib/dashboard-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, Calendar, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { findBurnWindows, vetoesForWindow } from '@/lib/burn-windows';
import { useWindowRestrictions, WindowRestrictionsNotice, VetoedTag } from './WindowRestrictions';

export function BurnWindowFinder() {
    const { forecast, currentForecastIdx, prescription, timezone } = useDashboard();
    const restrictions = useWindowRestrictions();

    if (!forecast.length) return null;

    const windows = findBurnWindows(forecast.slice(currentForecastIdx), prescription).map((hours) => ({
        startTime: new Date(hours[0].time),
        endTime: new Date(hours[hours.length - 1].time),
        hours: hours.length,
        temps: hours.map((h) => h.temp),
        rhs: hours.map((h) => h.humidity),
        winds: hours.map((h) => h.windSpeed),
        night: hours.some((h) => h.mfcPermit === 'night'),
    }));

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
        >
            <Card className="bg-white/70 backdrop-blur-md border border-white/40 shadow-xl shadow-slate-200/50">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                    <CardTitle className="text-sm font-medium text-slate-500 flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        Burn Window Outlook (Next 72 Hours)
                    </CardTitle>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        {windows.length} {windows.length === 1 ? 'Window' : 'Windows'} Found
                    </span>
                </CardHeader>
                <CardContent>
                    <WindowRestrictionsNotice restrictions={restrictions} />
                    {windows.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-6 text-center">
                            <AlertCircle className="w-8 h-8 text-amber-500/50 mb-2" />
                            <p className="text-sm font-medium text-slate-600">No contiguous burn windows found.</p>
                            <p className="text-xs text-slate-400 mt-1 max-w-[250px]">
                                No run of 2 or more hours passes your Rx limits, the rain and storm checks, and MFC&apos;s day-permit minimums. The Burn Windows page shows why each hour is ruled out.
                            </p>
                        </div>
                    ) : (
                        <>
                        <p className="text-xs text-slate-500 mb-3">
                            From the NWS forecast only: check the status card above for current station readings.
                            {windows.slice(0, 3).some((w) => w.night) &&
                                ' MFC judges night burns by its Stagnation Index, which is not checked here: ask MFC dispatch.'}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {windows.slice(0, 3).map((w, idx) => {
                                // Forecast location's time, not the browser's
                                const startStr = w.startTime.toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', hour12: true });
                                const end = new Date(w.endTime.getTime() + 3600000);
                                const dayOf = (d: Date) => d.toLocaleDateString('en-US', { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric' });
                                const dayStr = dayOf(w.startTime);
                                // Name the end day when the window runs past midnight
                                const endStr = (dayOf(end) === dayStr ? '' : `${end.toLocaleDateString('en-US', { timeZone: timezone, weekday: 'short' })} `)
                                    + end.toLocaleTimeString('en-US', { timeZone: timezone, hour: 'numeric', hour12: true });

                                const avgTemp = Math.round(w.temps.reduce((a: number, b: number) => a + b, 0) / w.hours);
                                const avgRH = Math.round(w.rhs.reduce((a: number, b: number) => a + b, 0) / w.hours);
                                const avgWind = Math.round((w.winds.reduce((a: number, b: number) => a + b, 0) / w.hours) * 10) / 10;
                                const vetoed = vetoesForWindow(restrictions, w.startTime.getTime(), end.getTime()).length > 0;

                                return (
                                    <div key={idx} className={`bg-white border rounded-xl p-4 shadow-sm relative overflow-hidden ${vetoed ? 'border-red-300' : 'border-green-200'}`}>
                                        <div className={`absolute top-0 left-0 w-1 h-full ${vetoed ? 'bg-red-600' : 'bg-green-500'}`} />
                                        <div className="flex justify-between items-start mb-3">
                                            <div>
                                                <div className={`flex items-center gap-1.5 text-xs font-bold px-2 py-1 rounded w-fit mb-2 ${vetoed ? 'text-slate-600 bg-slate-100' : 'text-green-700 bg-green-50'}`}>
                                                    <Calendar className="w-3 h-3" />
                                                    {dayStr}
                                                </div>
                                                <h4 className={`font-bold ${vetoed ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{startStr} - {endStr}</h4>
                                            </div>
                                            <div className="flex flex-col items-end gap-1">
                                                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${vetoed ? 'bg-slate-100 text-slate-600' : 'bg-green-100 text-green-800'}`}>
                                                    {w.hours} hrs
                                                </span>
                                                {vetoed && <VetoedTag />}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 text-center mt-3 pt-3 border-t border-slate-100">
                                            <div>
                                                <p className="text-[10px] text-slate-400 font-semibold uppercase">Avg Temp</p>
                                                <p className="font-bold text-slate-700">{avgTemp}°</p>
                                            </div>
                                            <div className="border-l border-r border-slate-100">
                                                <p className="text-[10px] text-slate-400 font-semibold uppercase">Avg RH</p>
                                                <p className="font-bold text-slate-700">{avgRH}%</p>
                                            </div>
                                            <div>
                                                <p className="text-[10px] text-slate-400 font-semibold uppercase">Avg Wind</p>
                                                <p className="font-bold text-slate-700">{avgWind}</p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        </>
                    )}
                </CardContent>
            </Card>
        </motion.div>
    );
}
