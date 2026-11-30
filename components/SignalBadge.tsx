'use client';

import type { Signal } from '@/lib/sentiment';

const styles: Record<Signal, string> = {
  bullish: 'bg-[#E8F6EF] text-[#146C43] border border-[#BDE5CF]',
  bearish: 'bg-[#FDECE8] text-[#B9381E] border border-[#F8C8BE]',
  neutral: 'bg-[#F3F0EB] text-[#5C5652] border border-[#DFDBD4]',
};

const dot: Record<Signal, string> = {
  bullish: 'bg-[#178A58]',
  bearish: 'bg-[#DC4426]',
  neutral: 'bg-[#8A837C]',
};

export function SignalBadge({ signal, label }: { signal: Signal; label?: string }) {
  return (
    <span className={`badge ${styles[signal]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot[signal]}`} />
      <span className="capitalize">{label ?? signal}</span>
    </span>
  );
}

export function ChangeText({ pct, className = '' }: { pct: number | null; className?: string }) {
  if (pct == null) return <span className={`text-[#8A837C] tabular ${className}`}>—</span>;
  const up = pct >= 0;
  return (
    <span className={`tabular font-semibold ${up ? 'text-[#146C43]' : 'text-[#C6361C]'} ${className}`}>
      {up ? '+' : ''}
      {pct.toFixed(2)}%
    </span>
  );
}
