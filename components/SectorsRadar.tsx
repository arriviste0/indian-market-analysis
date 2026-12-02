'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Building2, Coins } from 'lucide-react';
import type { Quote } from '@/lib/yahoo';
import type { FiiDiiResult } from '@/lib/breadth';
import { useMarketStream } from '@/lib/use-market-stream';
import { ChangeText } from './SignalBadge';
import { StreamControls } from './StreamControls';

type SectorsPayload = {
  sectors: Quote[];
  macro: Quote[];
  fiiDii: FiiDiiResult;
  market: { phase: string; label: string; ist: string; open: boolean };
  updatedAt: string;
};

const MACRO_NOTES: Record<string, string> = {
  'INR=X': 'Higher USD/INR (weaker rupee) pressures FIIs & importers, helps IT exporters.',
  'BZ=F': 'India imports ~85% crude; rising Brent hurts OMCs, paints, aviation & inflation.',
  'CL=F': 'Global energy benchmark tracking demand & geopolitical risk.',
  'GC=F': 'Safe-haven demand rises during global risk-off or Fed rate-cut bets.',
  '^TNX': 'Higher US 10Y yield tightens global liquidity for emerging markets.',
  'DX-Y.NYB': 'Stronger Dollar Index typically triggers FII outflows from EM equities.',
};

function heatStyle(pct: number | null): string {
  if (pct == null) return 'border-[#E5E2DC] bg-white';
  if (pct >= 1.5) return 'border-[#8AD1AE] bg-[#E3F5EC]';
  if (pct >= 0.4) return 'border-[#BDE5CF] bg-[#F1FAF5]';
  if (pct >= 0) return 'border-[#D7EFE2] bg-[#F8FCFA]';
  if (pct <= -1.5) return 'border-[#F2A697] bg-[#FCE7E2]';
  if (pct <= -0.4) return 'border-[#F8C8BE] bg-[#FEF2EF]';
  return 'border-[#FADAD3] bg-[#FFF8F6]';
}

export function SectorsRadarPage() {
  const [streamEnabled, setStreamEnabled] = React.useState(true);
  const [forceLive, setForceLive] = React.useState(false);

  const {
    data,
    loading,
    refreshing,
    error,
    connectionState,
    streamMeta,
    refresh,
  } = useMarketStream<SectorsPayload>({
    streamUrl: '/api/stream/sectors',
    fallbackUrl: '/api/sectors',
    enabled: streamEnabled,
    forceLive,
  });

  if (loading && !data) {
    return (
      <section className="space-y-4">
        <div className="card animate-pulse h-24" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {[1, 2, 3, 4, 5, 6, 7].map((k) => (
            <div key={k} className="card animate-pulse h-24" />
          ))}
        </div>
        <div className="card animate-pulse h-64" />
      </section>
    );
  }

  const sectors = data?.sectors ?? [];
  const sectorChartData = sectors.map((s) => ({
    name: s.name.replace('Nifty ', ''),
    changePct: Number((s.changePct ?? 0).toFixed(2)),
    price: s.price,
  }));

  const fiiRows10 = (data?.fiiDii?.rows ?? []).slice(0, 10);
  const fiiChartData = [...fiiRows10].reverse().map((r) => ({
    date: r.date.slice(5),
    FII: r.fiiCash,
    DII: r.diiCash,
  }));

  const fii10Sum = fiiRows10.reduce((acc, r) => acc + r.fiiCash, 0);
  const dii10Sum = fiiRows10.reduce((acc, r) => acc + r.diiCash, 0);
  const net10Sum = fii10Sum + dii10Sum;

  const leader = sectors[0];
  const laggard = sectors[sectors.length - 1];

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFE9FC] text-[#5B1FD6]">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1412]">
              Sectors, Macro &amp; FII / DII Radar
            </h1>
          </div>
          <p className="mt-1.5 text-xs sm:text-sm text-[#554F4B]">
            Live NSE sectoral rotation heatmap, 10-day institutional FII/DII flows, and macro triggers.
          </p>
        </div>
        <StreamControls
          connectionState={connectionState}
          streamMeta={streamMeta}
          marketOpen={Boolean(data?.market?.open)}
          streamEnabled={streamEnabled}
          onToggleStream={setStreamEnabled}
          forceLive={forceLive}
          onToggleForceLive={setForceLive}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          updatedAt={data?.updatedAt}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-[#F8C8BE] bg-[#FDECE8] px-4 py-2.5 text-xs text-[#B9381E]">
          {error}
        </div>
      )}

      {/* Sector Heatmap Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {sectors.map((s) => (
          <div
            key={s.symbol}
            className={`rounded-xl border p-3.5 transition-transform hover:-translate-y-0.5 ${heatStyle(
              s.changePct
            )}`}
          >
            <div className="text-xs font-bold text-[#1A1412] truncate">
              {s.name.replace('Nifty ', '')}
            </div>
            <div className="mt-1.5 text-base font-extrabold text-[#1A1412] tabular">
              {s.price != null ? s.price.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : '—'}
            </div>
            <div className="mt-0.5 text-xs">
              <ChangeText pct={s.changePct} />
            </div>
          </div>
        ))}
      </div>

      {/* Sector Performance Chart & Table */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="card lg:col-span-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1A1412]">NSE Sectoral Rotation (% Change)</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              {leader && (
                <span className="badge bg-[#E8F6EF] text-[#146C43] border border-[#BDE5CF] tabular">
                  Top: {leader.name.replace('Nifty ', '')} (
                  {leader.changePct != null
                    ? `${leader.changePct >= 0 ? '+' : ''}${leader.changePct.toFixed(2)}%`
                    : '—'}
                  )
                </span>
              )}
              {laggard && (
                <span className="badge bg-[#FDECE8] text-[#C6361C] border border-[#F8C8BE] tabular">
                  Lag: {laggard.name.replace('Nifty ', '')} (
                  {laggard.changePct != null
                    ? `${laggard.changePct >= 0 ? '+' : ''}${laggard.changePct.toFixed(2)}%`
                    : '—'}
                  )
                </span>
              )}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
                <XAxis dataKey="name" tick={{ fill: '#554F4B', fontSize: 12 }} />
                <YAxis tick={{ fill: '#6E6863', fontSize: 11 }} unit="%" />
                <ReferenceLine y={0} stroke="#CFC9BF" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E5E2DC',
                    borderRadius: '0.75rem',
                    color: '#1A1412',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="changePct" name="Change %" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {sectorChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.changePct >= 0 ? '#5B1FD6' : '#E55B3C'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card lg:col-span-2 space-y-2.5">
          <h2 className="text-base font-bold text-[#1A1412]">Sector Indices Live</h2>
          <div className="divide-y divide-[#ECE9E2]">
            {sectors.map((s) => (
              <div key={s.symbol} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-bold text-[#1A1412]">{s.name}</div>
                  <div className="text-[11px] font-mono text-[#7A736D]">{s.symbol}</div>
                </div>
                <div className="text-right tabular">
                  <div className="font-extrabold text-[#1A1412]">
                    {s.price != null
                      ? s.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                      : '—'}
                  </div>
                  <div className="text-xs">
                    <ChangeText pct={s.changePct} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FII vs DII Flow Chart & Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#5B1FD6]" />
            <h2 className="text-base font-bold text-[#1A1412]">
              FII vs DII Cash Activity (₹ Crores)
            </h2>
          </div>

          {fiiRows10.length > 0 && (
            <div className="grid grid-cols-3 gap-2 text-center tabular">
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-2.5">
                <div className="text-[10px] uppercase font-semibold text-[#6E6863]">10D FII Net</div>
                <div
                  className={`text-sm font-extrabold mt-0.5 ${
                    fii10Sum >= 0 ? 'text-[#5B1FD6]' : 'text-[#C6361C]'
                  }`}
                >
                  {fii10Sum >= 0 ? '+' : ''}₹{Math.round(fii10Sum).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-2.5">
                <div className="text-[10px] uppercase font-semibold text-[#6E6863]">10D DII Net</div>
                <div
                  className={`text-sm font-extrabold mt-0.5 ${
                    dii10Sum >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                  }`}
                >
                  {dii10Sum >= 0 ? '+' : ''}₹{Math.round(dii10Sum).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F7] p-2.5">
                <div className="text-[10px] uppercase font-semibold text-[#6E6863]">10D Combined</div>
                <div
                  className={`text-sm font-extrabold mt-0.5 ${
                    net10Sum >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                  }`}
                >
                  {net10Sum >= 0 ? '+' : ''}₹{Math.round(net10Sum).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          )}

          {fiiChartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fiiChartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECE9E2" />
                  <XAxis dataKey="date" tick={{ fill: '#554F4B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#6E6863', fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#CFC9BF" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5E2DC',
                      borderRadius: '0.75rem',
                      color: '#1A1412',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="FII" name="FII Cash" fill="#5B1FD6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="DII" name="DII Cash" fill="#E55B3C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-[#6E6863] py-10 text-center">FII/DII data unavailable.</p>
          )}
        </div>

        <div className="card space-y-3 overflow-x-auto">
          <h2 className="text-base font-bold text-[#1A1412]">Recent Institutional Flow Log</h2>
          <table className="w-full text-left text-xs tabular">
            <thead>
              <tr className="border-b border-[#E5E2DC] text-[#6E6863]">
                <th className="py-2.5 pr-3 font-semibold">Date</th>
                <th className="py-2.5 pr-3 text-right font-semibold">FII Cash</th>
                <th className="py-2.5 pr-3 text-right font-semibold">DII Cash</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Net</th>
                <th className="py-2.5 text-right font-semibold">Nifty %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE9E2]">
              {(data?.fiiDii?.rows ?? []).slice(0, 9).map((r) => (
                <tr key={r.date} className="hover:bg-[#FAF9F7] transition-colors">
                  <td className="py-2.5 pr-3 text-[#1A1412] font-medium whitespace-nowrap">
                    {r.fDate}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-semibold ${
                      r.fiiCash >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                    }`}
                  >
                    {r.fiiCash >= 0 ? '+' : ''}
                    {r.fiiCash.toLocaleString('en-IN')}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-semibold ${
                      r.diiCash >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                    }`}
                  >
                    {r.diiCash >= 0 ? '+' : ''}
                    {r.diiCash.toLocaleString('en-IN')}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-extrabold ${
                      r.netCash >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                    }`}
                  >
                    {r.netCash >= 0 ? '+' : ''}
                    {r.netCash.toLocaleString('en-IN')}
                  </td>
                  <td
                    className={`py-2.5 text-right font-semibold ${
                      Number(r.niftyChangePer) >= 0 ? 'text-[#146C43]' : 'text-[#C6361C]'
                    }`}
                  >
                    {r.niftyChangePer}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Commodities & Yields */}
      <div className="card space-y-3">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-[#8F5B24]" />
          <h2 className="text-base font-bold text-[#1A1412]">
            Macro, Commodities &amp; Global Yields
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.macro ?? []).map((m) => (
            <div
              key={m.symbol}
              className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F7] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#1A1412]">{m.name}</span>
                <ChangeText pct={m.changePct} />
              </div>
              <div className="text-xl font-extrabold text-[#1A1412] tabular">
                {m.price != null ? m.price.toFixed(2) : '—'}{' '}
                <span className="text-xs font-medium text-[#7A736D]">{m.currency}</span>
              </div>
              <p className="text-[11px] text-[#554F4B] leading-relaxed">
                {MACRO_NOTES[m.symbol] ?? 'Global macro indicator.'}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
