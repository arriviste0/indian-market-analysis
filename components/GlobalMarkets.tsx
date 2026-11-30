'use client';

import React from 'react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Gauge,
  Globe,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type { Factor, Signal } from '@/lib/sentiment';
import type { GiftNiftyQuote, HistoryPoint, Quote } from '@/lib/yahoo';
import type { Breadth, FiiDiiResult } from '@/lib/breadth';
import { FactorCard } from './FactorCard';
import { ChangeText, SignalBadge } from './SignalBadge';
import { SentimentGauge } from './SentimentGauge';

type SentimentPayload = {
  score: number;
  verdict: Signal;
  label: string;
  factors: Factor[];
  summary: string;
  quotes: {
    global: Quote[];
    india: Quote[];
    macro: Quote[];
    gift: GiftNiftyQuote;
    fx: Quote | null;
  };
  breadth: Breadth;
  fiiDii: FiiDiiResult;
  niftyHistory: HistoryPoint[];
  market: { phase: string; label: string; ist: string; open: boolean };
  updatedAt: string;
};

export function GlobalMarketsPage() {
  const [data, setData] = React.useState<SentimentPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [autoRefresh, setAutoRefresh] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      setError(null);
      const res = await fetch('/api/sentiment', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: SentimentPayload = await res.json();
      setData(json);
    } catch (e) {
      setError((e as Error).message || 'Failed to load live market cues');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    load(false);
  }, [load]);

  React.useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => load(false), 60000);
    return () => clearInterval(id);
  }, [autoRefresh, load]);

  if (loading && !data) {
    return (
      <section className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 card animate-pulse h-64" />
          <div className="lg:col-span-6 card animate-pulse h-64" />
        </div>
        <div className="card animate-pulse h-24" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card animate-pulse h-64" />
          <div className="card animate-pulse h-64" />
        </div>
      </section>
    );
  }

  const globalQuotes = data?.quotes.global ?? [];
  const indiaQuotes = data?.quotes.india ?? [];
  const macroQuotes = data?.quotes.macro ?? [];
  const gift = data?.quotes.gift;
  const breadth = data?.breadth;
  const fiiLatest = data?.fiiDii?.latest;

  const nasdaq = globalQuotes.find((q) => q.symbol === '^IXIC');
  const dow = globalQuotes.find((q) => q.symbol === '^DJI');
  const peerGlobals = globalQuotes.filter((q) => q.symbol !== '^IXIC' && q.symbol !== '^DJI');
  const vix = indiaQuotes.find((q) => q.symbol === '^INDIAVIX');
  const nifty = indiaQuotes.find((q) => q.symbol === '^NSEI');
  const sensex = indiaQuotes.find((q) => q.symbol === '^BSESN');

  const usBothGreen =
    nasdaq?.changePct != null && dow?.changePct != null && nasdaq.changePct > 0 && dow.changePct > 0;
  const usBothRed =
    nasdaq?.changePct != null && dow?.changePct != null && nasdaq.changePct < 0 && dow.changePct < 0;

  const giftDiffPts =
    gift?.price != null && gift?.prevClose != null ? gift.price - gift.prevClose : null;
  const giftGapPct =
    giftDiffPts != null && gift?.prevClose ? (giftDiffPts / gift.prevClose) * 100 : null;

  const adv = breadth?.advances ?? 0;
  const dec = breadth?.declines ?? 0;
  const advTotal = adv + dec;
  const advPct = advTotal > 0 ? Math.round((adv / advTotal) * 100) : 50;

  const vixVal = vix?.price ?? null;
  const vixBarPct = vixVal != null ? Math.min(100, Math.max(4, (vixVal / 30) * 100)) : 0;

  const history = data?.niftyHistory ?? [];
  const histStart = history[0]?.close;
  const histEnd = history[history.length - 1]?.close;
  const histChangePct =
    histStart && histEnd ? ((histEnd - histStart) / histStart) * 100 : null;
  const chartPositive = (histChangePct ?? 0) >= 0;

  const stripIndices = [
    { label: 'Nifty 50', price: nifty?.price, pct: nifty?.changePct, dec: 2 },
    { label: 'Sensex', price: sensex?.price, pct: sensex?.changePct, dec: 2 },
    { label: 'GIFT Nifty', price: gift?.price ?? null, pct: giftGapPct, dec: 1 },
    { label: 'India VIX', price: vix?.price, pct: vix?.changePct, dec: 2 },
    { label: 'NASDAQ', price: nasdaq?.price, pct: nasdaq?.changePct, dec: 2 },
    { label: 'Dow Jones', price: dow?.price, pct: dow?.changePct, dec: 2 },
  ];

  return (
    <section className="space-y-8">
      {/* Editorial Split Hero (Miter-inspired) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Hero Copy + Action Bar */}
        <div className="lg:col-span-6 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6E6863]">
            Live Indian Equity Intelligence
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {data && <SignalBadge signal={data.verdict} label={data.label} />}
              {data?.market && (
                <span className="text-xs font-medium text-[#6E6863] tabular">
                  {data.market.label} • {data.market.ist} IST
                </span>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#1A1412] leading-[1.12]">
              Read market cues with confidence.
            </h1>
          </div>

          <p className="text-sm sm:text-base text-[#554F4B] leading-relaxed max-w-xl">
            {data?.summary}
          </p>

          {/* 4 Core Rule Pills */}
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1 text-xs text-[#4B4540]">
              US Cues:{' '}
              <strong
                className={
                  usBothGreen ? 'text-[#146C43]' : usBothRed ? 'text-[#C6361C]' : 'text-[#1A1412]'
                }
              >
                {usBothGreen ? 'Both Green' : usBothRed ? 'Both Red' : 'Mixed'}
              </strong>
            </span>
            <span className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1 text-xs text-[#4B4540] tabular">
              India VIX:{' '}
              <strong className={vixVal != null && vixVal > 15 ? 'text-[#C6361C]' : 'text-[#146C43]'}>
                {vixVal != null ? `${vixVal.toFixed(2)} (${vixVal > 15 ? '>15 Volatile' : '<15 Stable'})` : '—'}
              </strong>
            </span>
            <span className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1 text-xs text-[#4B4540] tabular">
              GIFT:{' '}
              <strong
                className={
                  (giftDiffPts ?? 0) > 5
                    ? 'text-[#146C43]'
                    : (giftDiffPts ?? 0) < -5
                      ? 'text-[#C6361C]'
                      : 'text-[#1A1412]'
                }
              >
                {giftDiffPts != null
                  ? `${giftDiffPts > 5 ? 'Gap Up' : giftDiffPts < -5 ? 'Gap Down' : 'Flat'} (${giftDiffPts >= 0 ? '+' : ''}${giftDiffPts.toFixed(0)} pts)`
                  : '—'}
              </strong>
            </span>
            <span className="rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1 text-xs text-[#4B4540] tabular">
              Breadth:{' '}
              <strong className={adv > dec ? 'text-[#146C43]' : dec > adv ? 'text-[#C6361C]' : 'text-[#1A1412]'}>
                {breadth?.ok ? `${adv}A / ${dec}D` : '—'}
              </strong>
            </span>
          </div>

          {/* CTA Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="btn-primary px-5 py-2.5 text-sm shadow-sm"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing…' : 'Refresh Live Data'}
            </button>
            <Link href="/news" className="btn-outline px-4 py-2.5 text-sm">
              Open News &amp; AI Impact →
            </Link>
            <label className="flex items-center gap-1.5 text-xs text-[#6E6863] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-[#CFC9BF] text-[#5B1FD6] focus:ring-[#5B1FD6]"
              />
              Auto 60s
            </label>
          </div>
        </div>

        {/* Right Floating Dashboard Preview Cluster */}
        <div className="lg:col-span-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {/* Gauge Card */}
            <div className="sm:col-span-6 card flex flex-col items-center justify-center py-5">
              <SentimentGauge score={data?.score ?? 0} verdict={data?.verdict ?? 'neutral'} />
              <div className="mt-2 text-xs font-semibold text-[#1A1412]">{data?.label}</div>
            </div>

            {/* Stacked KPI Cards (exact Miter top-right style) */}
            <div className="sm:col-span-6 grid grid-rows-2 gap-3">
              <div className="card py-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[#6E6863]">
                  <span className="font-medium">GIFT Nifty Live</span>
                  <ChangeText pct={giftGapPct} className="text-xs" />
                </div>
                <div className="mt-1 text-2xl font-extrabold text-[#1A1412] tabular">
                  {gift?.price != null
                    ? gift.price.toLocaleString('en-IN', { maximumFractionDigits: 1 })
                    : '—'}
                </div>
                <div className="text-[11px] text-[#7A736D] tabular">
                  {giftDiffPts != null
                    ? `${giftDiffPts >= 0 ? '+' : ''}${giftDiffPts.toFixed(1)} pts vs prev close`
                    : 'Pre-open futures cue'}
                </div>
              </div>

              <div className="card py-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[#6E6863]">
                  <span className="font-medium">FII / DII Net Cash</span>
                  <span className="text-[11px] text-[#8A837C]">
                    {fiiLatest?.fDate ?? 'Latest'}
                  </span>
                </div>
                <div
                  className={`mt-1 text-2xl font-extrabold tabular ${
                    (fiiLatest?.netCash ?? 0) >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                  }`}
                >
                  {fiiLatest
                    ? `${fiiLatest.netCash >= 0 ? '+' : ''}₹${Math.round(fiiLatest.netCash).toLocaleString('en-IN')} Cr`
                    : '—'}
                </div>
                <div className="text-[11px] text-[#7A736D] tabular">
                  {fiiLatest
                    ? `FII ₹${Math.round(fiiLatest.fiiCash).toLocaleString('en-IN')} • DII ₹${Math.round(fiiLatest.diiCash).toLocaleString('en-IN')}`
                    : 'Institutional cash segment'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F8C8BE] bg-[#FDECE8] px-4 py-2.5 text-xs text-[#B9381E]">
          {error}
        </div>
      )}

      {/* Hairline-Bordered 6-Cell Index Strip (Miter bottom grid pattern) */}
      <div className="rounded-xl border border-[#E5E2DC] bg-white overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC]">
          {stripIndices.map((t) => (
            <div
              key={t.label}
              className="relative p-4 hover:bg-[#FAF9F7] transition-colors flex flex-col justify-between"
            >
              <span className="absolute right-2.5 bottom-2 text-[10px] text-[#B8B1A7]">↗</span>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6863]">
                  {t.label}
                </span>
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-[#1A1412] tabular">
                {t.price != null
                  ? t.price.toLocaleString('en-IN', { maximumFractionDigits: t.dec })
                  : '—'}
              </div>
              <div className="mt-0.5 text-xs">
                <ChangeText pct={t.pct ?? null} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Core 4-Step Detail Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" id="vix-gift">
        {/* Step 1: Global Market Cues */}
        <div className="card space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFE9FC] text-[#5B1FD6]">
                  <Globe className="h-4 w-4" />
                </span>
                <h2 className="text-lg font-bold text-[#1A1412]">Global Market Cues</h2>
              </div>
              <p className="text-xs text-[#6E6863] mt-1">
                Step 1: NASDAQ &amp; Dow Jones lead overnight risk cues + Europe &amp; Asia peers
              </p>
            </div>
            <SignalBadge
              signal={usBothGreen ? 'bullish' : usBothRed ? 'bearish' : 'neutral'}
              label={usBothGreen ? 'US Both Green' : usBothRed ? 'US Both Red' : 'US Mixed'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[nasdaq, dow].filter(Boolean).map((q) => {
              if (!q) return null;
              const up = (q.changePct ?? 0) >= 0;
              return (
                <div
                  key={q.symbol}
                  className={`rounded-xl border p-3.5 ${
                    up
                      ? 'border-[#BDE5CF] bg-[#F3FBF7]'
                      : 'border-[#F8C8BE] bg-[#FEF6F4]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#4B4540]">{q.name}</span>
                    <span className="rounded bg-white border border-[#E5E2DC] px-1.5 py-0.5 text-[10px] font-bold text-[#5B1FD6]">
                      PRIMARY
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="text-xl font-extrabold text-[#1A1412] tabular">
                      {q.price != null ? q.price.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}
                    </span>
                    <ChangeText pct={q.changePct} className="text-sm" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {peerGlobals.map((q) => (
              <div
                key={q.symbol}
                className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-3"
              >
                <div className="text-[11px] font-medium text-[#6E6863] truncate">{q.name}</div>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-[#1A1412] tabular">
                    {q.price != null ? q.price.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—'}
                  </span>
                  <ChangeText pct={q.changePct} className="text-xs" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Step 2, 3, 4: India VIX, GIFT Nifty, Breadth */}
        <div className="space-y-4">
          <div className="card space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F5EFE6] text-[#8F5B24]">
                  <Gauge className="h-4 w-4" />
                </span>
                <h2 className="text-lg font-bold text-[#1A1412]">Indian Indices &amp; India VIX</h2>
              </div>
              {vixVal != null && (
                <SignalBadge
                  signal={vixVal > 15 ? 'bearish' : 'bullish'}
                  label={
                    vixVal > 15
                      ? `VIX ${vixVal.toFixed(2)} > 15 (Volatile)`
                      : `VIX ${vixVal.toFixed(2)} < 15 (Stable)`
                  }
                />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {indiaQuotes.map((q) => (
                <div
                  key={q.symbol}
                  className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-3 text-center"
                >
                  <div className="text-[11px] font-medium text-[#6E6863]">{q.name}</div>
                  <div className="mt-1 text-base sm:text-lg font-extrabold text-[#1A1412] tabular">
                    {q.price != null ? q.price.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—'}
                  </div>
                  <div className="text-xs mt-0.5">
                    <ChangeText pct={q.changePct} />
                  </div>
                </div>
              ))}
            </div>

            {vixVal != null && (
              <div className="rounded-lg border border-[#E5E2DC] bg-[#F7F5F2] p-3">
                <div className="flex justify-between text-[11px] text-[#554F4B] mb-1.5">
                  <span>
                    Step 2 Regime:{' '}
                    <strong className={vixVal > 15 ? 'text-[#C6361C]' : 'text-[#146C43]'}>
                      {vixVal > 15 ? 'Elevated Volatility (>15)' : 'Low Volatility & Stable (<15)'}
                    </strong>
                  </span>
                  <span className="tabular text-[#7A736D]">15.0 threshold</span>
                </div>
                <div className="relative h-2.5 w-full rounded-full bg-gradient-to-r from-[#178A58] via-[#D99B26] to-[#DC4426]">
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#1A1412]"
                    style={{ left: '50%' }}
                    title="VIX 15 Threshold"
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 h-4 w-2 rounded-sm bg-[#1A1412] ring-2 ring-white"
                    style={{ left: `calc(${vixBarPct}% - 4px)` }}
                    title={`India VIX: ${vixVal.toFixed(2)}`}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-[#7A736D] tabular">
                  <span>0 (Calm)</span>
                  <span>15 (Threshold)</span>
                  <span>30+ (Fear)</span>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1A1412]">Step 3: GIFT Nifty</h3>
                {giftDiffPts != null && (
                  <SignalBadge
                    signal={giftDiffPts > 5 ? 'bullish' : giftDiffPts < -5 ? 'bearish' : 'neutral'}
                    label={giftDiffPts > 5 ? 'Gap Up' : giftDiffPts < -5 ? 'Gap Down' : 'Flat'}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#1A1412] tabular">
                  {gift?.price != null ? gift.price.toLocaleString('en-IN', { maximumFractionDigits: 1 }) : '—'}
                </span>
                {giftDiffPts != null && (
                  <span
                    className={`inline-flex items-center text-xs font-semibold tabular ${
                      giftDiffPts >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                    }`}
                  >
                    {giftDiffPts >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" />
                    )}
                    {giftDiffPts >= 0 ? '+' : ''}
                    {giftDiffPts.toFixed(1)} pts (
                    {giftGapPct != null ? `${giftGapPct >= 0 ? '+' : ''}${giftGapPct.toFixed(2)}%` : '—'})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-2.5 text-[11px] text-[#6E6863] tabular">
                <div>
                  Prev Close: <span className="text-[#1A1412] font-semibold">{gift?.prevClose?.toFixed(1) ?? '—'}</span>
                </div>
                <div>
                  Open: <span className="text-[#1A1412] font-semibold">{gift?.open?.toFixed(1) ?? '—'}</span>
                </div>
                <div>
                  High: <span className="text-[#1A1412] font-semibold">{gift?.dayHigh?.toFixed(1) ?? '—'}</span>
                </div>
                <div>
                  Low: <span className="text-[#1A1412] font-semibold">{gift?.dayLow?.toFixed(1) ?? '—'}</span>
                </div>
              </div>
              <div className="text-[10px] text-[#8A837C]">
                {gift?.source ?? '—'}
                {gift?.rsi14 ? ` • RSI(14): ${gift.rsi14}` : ''}
              </div>
            </div>

            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1A1412]">Step 4: Advances / Declines</h3>
                {breadth?.ok && breadth.advances != null && breadth.declines != null && (
                  <SignalBadge
                    signal={
                      breadth.advances > breadth.declines
                        ? 'bullish'
                        : breadth.declines > breadth.advances
                          ? 'bearish'
                          : 'neutral'
                    }
                    label={breadth.advances > breadth.declines ? 'Buyers Strong' : 'Sellers Strong'}
                  />
                )}
              </div>

              {breadth?.ok ? (
                <>
                  <div className="grid grid-cols-3 items-center rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-3 text-center tabular">
                    <div>
                      <div className="text-[10px] uppercase text-[#6E6863]">Advances</div>
                      <div className="text-2xl font-extrabold text-[#146C43]">{breadth.advances}</div>
                    </div>
                    <div className="border-x border-[#E5E2DC]">
                      <div className="text-[10px] uppercase text-[#6E6863]">Ratio</div>
                      <div className="text-sm font-bold text-[#1A1412] mt-1">
                        {breadth.ratio != null ? `${breadth.ratio}x` : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[#6E6863]">Declines</div>
                      <div className="text-2xl font-extrabold text-[#C6361C]">{breadth.declines}</div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2B8AD]">
                      <div
                        className="h-full bg-[#178A58] transition-all duration-500"
                        style={{ width: `${advPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-[#6E6863] tabular">
                      <span>{advPct}% Advancing</span>
                      <span>{100 - advPct}% Declining</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-[#8A837C]">
                    {breadth.source} {breadth.updatedAt ? `• ${breadth.updatedAt}` : ''}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#6E6863] py-4">
                  Advances/Declines feed temporarily unavailable. Check back after 09:15 IST open.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Step Checklist */}
      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#1A1412]">
            7-Step Indian Market Decision Checklist
          </h2>
          <p className="text-xs text-[#6E6863] mt-0.5">
            Weighted scoring across global cues, VIX, GIFT Nifty, breadth, institutional flows, and macro triggers
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(data?.factors ?? []).map((factor) => (
            <FactorCard key={factor.id} factor={factor} />
          ))}
        </div>
      </div>

      {/* Nifty 50 1-Month Chart + Macro & Institutional */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#5B1FD6]" />
              <h2 className="text-base font-bold text-[#1A1412]">Nifty 50 — 1 Month Trajectory</h2>
              {histChangePct != null && (
                <span
                  className={`badge tabular ${
                    chartPositive
                      ? 'bg-[#E8F6EF] text-[#146C43]'
                      : 'bg-[#FDECE8] text-[#C6361C]'
                  }`}
                >
                  1M: {chartPositive ? '+' : ''}
                  {histChangePct.toFixed(2)}%
                </span>
              )}
            </div>
            {nifty?.price != null && (
              <div className="text-sm font-semibold tabular">
                <span className="text-[#1A1412] mr-2">
                  {nifty.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
                <ChangeText pct={nifty.changePct} />
              </div>
            )}
          </div>
          <div className="h-60 w-full">
            {history.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="niftyPurpleGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#5B1FD6" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#5B1FD6" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
                  <XAxis dataKey="date" tick={{ fill: '#6E6863', fontSize: 11 }} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fill: '#6E6863', fontSize: 11 }}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E2DC',
                      borderRadius: '0.75rem',
                      color: '#1A1412',
                      fontSize: '12px',
                      boxShadow: '0 8px 24px rgba(26,20,18,0.08)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="close"
                    name="Nifty 50"
                    stroke="#5B1FD6"
                    strokeWidth={2.5}
                    fill="url(#niftyPurpleGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#6E6863]">
                Chart history unavailable
              </div>
            )}
          </div>
        </div>

        <div className="card space-y-3">
          <h2 className="text-base font-bold text-[#1A1412]">Macro &amp; Institutional Cues</h2>
          <div className="grid grid-cols-2 gap-2">
            {macroQuotes.map((m) => (
              <div
                key={m.symbol}
                className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-2.5"
              >
                <div className="text-[11px] text-[#6E6863] truncate">{m.name}</div>
                <div className="mt-0.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-[#1A1412] tabular">
                    {m.price != null ? m.price.toFixed(2) : '—'}
                  </span>
                  <ChangeText pct={m.changePct} className="text-[11px]" />
                </div>
              </div>
            ))}
          </div>

          {fiiLatest && (
            <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#1A1412]">Latest FII / DII Cash</span>
                <span className="text-[11px] text-[#7A736D]">{fiiLatest.fDate}</span>
              </div>
              <div className="flex justify-between text-xs tabular">
                <span className="text-[#6E6863]">FII Cash:</span>
                <span
                  className={
                    fiiLatest.fiiCash >= 0 ? 'text-[#146C43] font-semibold' : 'text-[#C6361C] font-semibold'
                  }
                >
                  {fiiLatest.fiiCash >= 0 ? '+' : ''}₹{fiiLatest.fiiCash.toLocaleString('en-IN')} Cr
                </span>
              </div>
              <div className="flex justify-between text-xs tabular">
                <span className="text-[#6E6863]">DII Cash:</span>
                <span
                  className={
                    fiiLatest.diiCash >= 0 ? 'text-[#146C43] font-semibold' : 'text-[#C6361C] font-semibold'
                  }
                >
                  {fiiLatest.diiCash >= 0 ? '+' : ''}₹{fiiLatest.diiCash.toLocaleString('en-IN')} Cr
                </span>
              </div>
              <div className="flex justify-between text-xs pt-1.5 border-t border-[#E5E2DC] tabular">
                <span className="text-[#1A1412] font-semibold">Net Combined:</span>
                <span
                  className={
                    fiiLatest.netCash >= 0 ? 'text-[#146C43] font-bold' : 'text-[#C6361C] font-bold'
                  }
                >
                  {fiiLatest.netCash >= 0 ? '+' : ''}₹{fiiLatest.netCash.toLocaleString('en-IN')} Cr
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {data?.updatedAt && (
        <div className="text-right text-[11px] text-[#8A837C] tabular">
          Last synced: {new Date(data.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        </div>
      )}
    </section>
  );
}
