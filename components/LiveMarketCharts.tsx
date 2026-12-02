'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CandlestickChart, TrendingUp } from 'lucide-react';
import type { HistoryPoint, IntradayHistory, Quote } from '@/lib/yahoo';
import { ChangeText } from './SignalBadge';

export type LiveTickSample = {
  time: string;
  nifty: number | null;
  gift: number | null;
  vix: number | null;
  sentiment: number;
  advPct: number | null;
};

type TrajectoryMode = 'intraday' | '1m';
type ChartKind = 'area' | 'candle';
type StreamMetric = 'nifty' | 'gift' | 'vix' | 'sentiment' | 'advPct';

type OhlcPoint = {
  label: string;
  open: number;
  high: number;
  low: number;
  value: number;
  range: [number, number];
};

const METRIC_META: Record<
  StreamMetric,
  { label: string; color: string; unit?: string; decimals: number; refZero?: boolean }
> = {
  nifty: { label: 'Nifty 50', color: '#5B1FD6', decimals: 2 },
  gift: { label: 'GIFT Nifty', color: '#146C43', decimals: 1 },
  vix: { label: 'India VIX', color: '#D99B26', decimals: 2 },
  sentiment: { label: 'Sentiment Score', color: '#5B1FD6', decimals: 0, refZero: true },
  advPct: { label: 'Advances %', color: '#178A58', unit: '%', decimals: 1 },
};

function CandlestickShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: OhlcPoint;
}) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload) return null;

  const { open, high, low, value: close } = payload;
  const isBull = close >= open;
  const color = isBull ? '#178A58' : '#C6361C';
  const fill = isBull ? '#178A58' : '#C6361C';
  const cx = x + width / 2;
  const bodyW = Math.max(3, Math.min(12, width * 0.68));
  const span = high - low;

  if (span <= 0 || height <= 0) {
    return (
      <line
        x1={cx - bodyW / 2}
        x2={cx + bodyW / 2}
        y1={y}
        y2={y}
        stroke={color}
        strokeWidth={2}
      />
    );
  }

  const scale = height / span;
  const openY = y + (high - open) * scale;
  const closeY = y + (high - close) * scale;
  const bodyTop = Math.min(openY, closeY);
  const bodyH = Math.max(2, Math.abs(closeY - openY));

  return (
    <g>
      <line x1={cx} x2={cx} y1={y} y2={y + height} stroke={color} strokeWidth={1.3} />
      <rect
        x={cx - bodyW / 2}
        y={bodyTop}
        width={bodyW}
        height={bodyH}
        fill={fill}
        stroke={color}
        strokeWidth={0.75}
        rx={1}
      />
    </g>
  );
}

function aggregate5mCandles(
  points: NonNullable<IntradayHistory['points']>,
  livePrice?: number | null
): OhlcPoint[] {
  const buckets = new Map<number, OhlcPoint>();

  for (const p of points) {
    const bucketKey = Math.floor(p.timestamp / 300_000) * 300_000;
    const existing = buckets.get(bucketKey);
    if (!existing) {
      const label = new Date(bucketKey).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      });
      buckets.set(bucketKey, {
        label,
        open: p.open,
        high: p.high,
        low: p.low,
        value: p.price,
        range: [p.low, p.high],
      });
    } else {
      existing.high = Math.max(existing.high, p.high);
      existing.low = Math.min(existing.low, p.low);
      existing.value = p.price;
      existing.range = [existing.low, existing.high];
    }
  }

  const list = Array.from(buckets.values());
  if (livePrice != null && list.length > 0) {
    const last = list[list.length - 1];
    last.high = Math.max(last.high, livePrice);
    last.low = Math.min(last.low, livePrice);
    last.value = Number(livePrice.toFixed(2));
    last.range = [last.low, last.high];
  }
  return list;
}

function OhlcTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: OhlcPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const chg = d.open !== 0 ? ((d.value - d.open) / d.open) * 100 : 0;
  const up = d.value >= d.open;
  return (
    <div className="rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_rgba(26,20,18,0.08)] tabular">
      <div className="font-bold text-[#1A1412] mb-1 flex items-center justify-between gap-4">
        <span>{d.label}</span>
        <span className={up ? 'text-[#146C43]' : 'text-[#C6361C]'}>
          {chg >= 0 ? '+' : ''}
          {chg.toFixed(2)}%
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-[#554F4B]">
        <span>O: {d.open.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        <span>H: {d.high.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        <span>L: {d.low.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        <span className="font-bold text-[#1A1412]">
          C: {d.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
        </span>
      </div>
    </div>
  );
}

type NiftyTrajectoryCardProps = {
  nifty?: Quote;
  niftyHistory: HistoryPoint[];
  niftyIntraday?: IntradayHistory;
  isStreaming: boolean;
};

export function NiftyTrajectoryCard({
  nifty,
  niftyHistory,
  niftyIntraday,
  isStreaming,
}: NiftyTrajectoryCardProps) {
  const hasIntraday = (niftyIntraday?.points?.length ?? 0) > 0;
  const [mode, setMode] = React.useState<TrajectoryMode>(hasIntraday ? 'intraday' : '1m');
  const [chartKind, setChartKind] = React.useState<ChartKind>('area');

  const effectiveMode: TrajectoryMode = mode === 'intraday' && !hasIntraday ? '1m' : mode;

  const intradayAreaData = React.useMemo<OhlcPoint[]>(() => {
    const pts: OhlcPoint[] = (niftyIntraday?.points ?? []).map((p) => ({
      label: p.time,
      open: p.open,
      high: p.high,
      low: p.low,
      value: p.price,
      range: [p.low, p.high],
    }));
    if (nifty?.price != null && pts.length > 0) {
      const nowTime = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      });
      const last = pts[pts.length - 1];
      if (last.value !== nifty.price) {
        const p = Number(nifty.price.toFixed(2));
        pts.push({
          label: nowTime,
          open: last.value,
          high: Math.max(last.value, p),
          low: Math.min(last.value, p),
          value: p,
          range: [Math.min(last.value, p), Math.max(last.value, p)],
        });
      }
    }
    return pts;
  }, [niftyIntraday, nifty?.price]);

  const intradayCandleData = React.useMemo(
    () => aggregate5mCandles(niftyIntraday?.points ?? [], nifty?.price),
    [niftyIntraday, nifty?.price]
  );

  const dailyData = React.useMemo<OhlcPoint[]>(
    () =>
      niftyHistory.map((h) => ({
        label: h.date,
        open: h.open,
        high: h.high,
        low: h.low,
        value: h.close,
        range: [h.low, h.high],
      })),
    [niftyHistory]
  );

  const activeData =
    effectiveMode === 'intraday'
      ? chartKind === 'candle'
        ? intradayCandleData
        : intradayAreaData
      : dailyData;

  const prevClose = nifty?.prevClose ?? niftyIntraday?.prevClose ?? null;
  const startVal =
    effectiveMode === 'intraday' ? prevClose ?? activeData[0]?.value : activeData[0]?.value;
  const endVal =
    effectiveMode === 'intraday'
      ? nifty?.price ?? activeData[activeData.length - 1]?.value
      : activeData[activeData.length - 1]?.value;

  const changePct =
    startVal != null && endVal != null && startVal !== 0
      ? ((endVal - startVal) / startVal) * 100
      : null;

  const positive = (changePct ?? 0) >= 0;
  const strokeColor =
    effectiveMode === 'intraday' ? (positive ? '#178A58' : '#C6361C') : '#5B1FD6';

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#5B1FD6]" />
          <h2 className="text-base font-bold text-[#1A1412]">
            Nifty 50 —{' '}
            {effectiveMode === 'intraday'
              ? chartKind === 'candle'
                ? 'Live Intraday (5m Candles)'
                : 'Live Intraday (1m)'
              : chartKind === 'candle'
                ? '1 Month Candlesticks'
                : '1 Month Trajectory'}
          </h2>
          {changePct != null && (
            <span
              className={`badge tabular ${
                positive ? 'bg-[#E8F6EF] text-[#146C43]' : 'bg-[#FDECE8] text-[#C6361C]'
              }`}
            >
              {effectiveMode === 'intraday' ? '1D' : '1M'}: {positive ? '+' : ''}
              {changePct.toFixed(2)}%
            </span>
          )}
          {effectiveMode === 'intraday' && isStreaming && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2 py-0.5 text-[10px] font-bold text-[#146C43]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#178A58] animate-pulse" />
              LIVE
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {nifty?.price != null && (
            <div className="text-sm font-semibold tabular mr-1">
              <span className="text-[#1A1412] mr-2">
                {nifty.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </span>
              <ChangeText pct={nifty.changePct} />
            </div>
          )}

          {/* Chart Style: Area vs Candlestick */}
          <div className="inline-flex rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setChartKind('area')}
              className={`rounded-md px-2 py-1 transition-colors ${
                chartKind === 'area'
                  ? 'bg-white text-[#1A1412] shadow-sm'
                  : 'text-[#6E6863] hover:text-[#1A1412]'
              }`}
            >
              Line
            </button>
            <button
              type="button"
              onClick={() => setChartKind('candle')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                chartKind === 'candle'
                  ? 'bg-white text-[#1A1412] shadow-sm'
                  : 'text-[#6E6863] hover:text-[#1A1412]'
              }`}
            >
              <CandlestickChart className="h-3 w-3" />
              Candles
            </button>
          </div>

          {/* Timeframe: Intraday vs 1M */}
          <div className="inline-flex rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              disabled={!hasIntraday}
              onClick={() => setMode('intraday')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                effectiveMode === 'intraday'
                  ? 'bg-white text-[#1A1412] shadow-sm'
                  : 'text-[#6E6863] hover:text-[#1A1412] disabled:opacity-40'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMode('1m')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                effectiveMode === '1m'
                  ? 'bg-white text-[#1A1412] shadow-sm'
                  : 'text-[#6E6863] hover:text-[#1A1412]'
              }`}
            >
              1M Daily
            </button>
          </div>
        </div>
      </div>

      <div className="h-64 w-full">
        {activeData.length > 0 ? (
          chartKind === 'candle' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
                <XAxis dataKey="label" tick={{ fill: '#6E6863', fontSize: 11 }} minTickGap={22} />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fill: '#6E6863', fontSize: 11 }}
                  width={58}
                />
                {effectiveMode === 'intraday' && prevClose != null && (
                  <ReferenceLine
                    y={prevClose}
                    stroke="#8A837C"
                    strokeDasharray="4 4"
                    label={{
                      value: `Prev ${prevClose.toFixed(0)}`,
                      position: 'insideTopRight',
                      fill: '#6E6863',
                      fontSize: 10,
                    }}
                  />
                )}
                <Tooltip content={<OhlcTooltip />} />
                <Bar
                  dataKey="range"
                  shape={<CandlestickShape />}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activeData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="niftyTrajectoryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
                <XAxis dataKey="label" tick={{ fill: '#6E6863', fontSize: 11 }} minTickGap={28} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#6E6863', fontSize: 11 }} width={58} />
                {effectiveMode === 'intraday' && prevClose != null && (
                  <ReferenceLine
                    y={prevClose}
                    stroke="#8A837C"
                    strokeDasharray="4 4"
                    label={{
                      value: `Prev ${prevClose.toFixed(0)}`,
                      position: 'insideTopRight',
                      fill: '#6E6863',
                      fontSize: 10,
                    }}
                  />
                )}
                <Tooltip content={<OhlcTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="Nifty 50"
                  stroke={strokeColor}
                  strokeWidth={2.25}
                  fill="url(#niftyTrajectoryGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#6E6863]">
            Chart history unavailable
          </div>
        )}
      </div>
    </div>
  );
}

type LiveTickStreamCardProps = {
  ticks: LiveTickSample[];
  isStreaming: boolean;
};

export function LiveTickStreamCard({ ticks, isStreaming }: LiveTickStreamCardProps) {
  const [metric, setMetric] = React.useState<StreamMetric>('nifty');
  const meta = METRIC_META[metric];

  const series = React.useMemo(
    () =>
      ticks
        .map((t) => ({
          time: t.time,
          value: t[metric],
        }))
        .filter((d): d is { time: string; value: number } => d.value != null),
    [ticks, metric]
  );

  const first = series[0]?.value ?? null;
  const last = series[series.length - 1]?.value ?? null;
  const delta = first != null && last != null ? last - first : null;

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Activity className="h-4 w-4 text-[#5B1FD6]" />
          <h2 className="text-base font-bold text-[#1A1412]">Real-Time Tick Stream</h2>
          <span
            className={`badge tabular ${
              isStreaming ? 'bg-[#E8F6EF] text-[#146C43]' : 'bg-[#FAF9F7] text-[#6E6863]'
            }`}
          >
            {ticks.length} {ticks.length === 1 ? 'sample' : 'samples'}
          </span>
          {last != null && (
            <span className="text-xs font-bold text-[#1A1412] tabular">
              {last.toLocaleString('en-IN', { maximumFractionDigits: meta.decimals })}
              {meta.unit ?? ''}
              {delta != null && series.length > 1 && (
                <span
                  className={`ml-1.5 font-semibold ${
                    delta > 0 ? 'text-[#146C43]' : delta < 0 ? 'text-[#C6361C]' : 'text-[#6E6863]'
                  }`}
                >
                  ({delta >= 0 ? '+' : ''}
                  {delta.toFixed(meta.decimals)}
                  {meta.unit ?? ''})
                </span>
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-0.5 text-[11px] font-semibold">
          {(Object.keys(METRIC_META) as StreamMetric[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              className={`rounded-md px-2 py-1 transition-colors ${
                metric === key
                  ? 'bg-white text-[#1A1412] shadow-sm'
                  : 'text-[#6E6863] hover:text-[#1A1412]'
              }`}
            >
              {METRIC_META[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-52 w-full">
        {series.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="liveTickGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={meta.color} stopOpacity={0.24} />
                  <stop offset="95%" stopColor={meta.color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
              <XAxis dataKey="time" tick={{ fill: '#6E6863', fontSize: 10 }} minTickGap={24} />
              <YAxis
                domain={meta.refZero ? [-100, 100] : ['auto', 'auto']}
                tick={{ fill: '#6E6863', fontSize: 11 }}
                width={56}
              />
              {meta.refZero && <ReferenceLine y={0} stroke="#CFC9BF" strokeDasharray="3 3" />}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E5E2DC',
                  borderRadius: '0.75rem',
                  color: '#1A1412',
                  fontSize: '12px',
                  boxShadow: '0 8px 24px rgba(26,20,18,0.08)',
                }}
                formatter={(val: number) => [
                  `${val.toLocaleString('en-IN', { maximumFractionDigits: meta.decimals })}${meta.unit ?? ''}`,
                  meta.label,
                ]}
              />
              <Area
                type="monotone"
                dataKey="value"
                name={meta.label}
                stroke={meta.color}
                strokeWidth={2.25}
                fill="url(#liveTickGrad)"
                dot={series.length < 15 ? { r: 3, fill: meta.color } : false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#6E6863]">
            Waiting for first live stream tick…
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#7A736D]">
        <span>
          {isStreaming
            ? 'Appending live stream samples every 5 seconds.'
            : 'Stream is in idle/paused mode. Enable Live Stream or Stream 24/7 to plot 5s ticks.'}
        </span>
        <span className="tabular">Window: last {ticks.length}/90 ticks</span>
      </div>
    </div>
  );
}
