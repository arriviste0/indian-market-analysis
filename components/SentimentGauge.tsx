'use client';

import type { Signal } from '@/lib/sentiment';

export function SentimentGauge({ score, verdict }: { score: number; verdict: Signal }) {
  const clamped = Math.max(-100, Math.min(100, score));
  const pct = (clamped + 100) / 200;
  const angleDeg = -180 + pct * 180;
  const angleRad = (angleDeg * Math.PI) / 180;

  const cx = 100;
  const cy = 92;
  const r = 74;
  const dotX = cx + r * Math.cos(angleRad);
  const dotY = cy + r * Math.sin(angleRad);

  const scoreColor =
    verdict === 'bullish'
      ? 'text-[#146C43]'
      : verdict === 'bearish'
        ? 'text-[#C6361C]'
        : 'text-[#5B1FD6]';

  const ringColor =
    verdict === 'bullish' ? '#178A58' : verdict === 'bearish' ? '#DC4426' : '#5B1FD6';

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 110" className="w-48 h-26 overflow-visible">
        <defs>
          <linearGradient id="gaugeGradLight" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E55B3C" />
            <stop offset="50%" stopColor="#D99B26" />
            <stop offset="100%" stopColor="#178A58" />
          </linearGradient>
        </defs>

        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#ECE9E2"
          strokeWidth="12"
          strokeLinecap="round"
        />

        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="url(#gaugeGradLight)"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.9"
        />

        <circle cx={dotX} cy={dotY} r="9" fill={ringColor} opacity="0.18" />
        <circle cx={dotX} cy={dotY} r="5" fill="#ffffff" stroke={ringColor} strokeWidth="3" />

        <text x="18" y="106" fill="#8A837C" fontSize="9" textAnchor="middle">
          -100
        </text>
        <text x="100" y="10" fill="#8A837C" fontSize="9" textAnchor="middle">
          0
        </text>
        <text x="182" y="106" fill="#8A837C" fontSize="9" textAnchor="middle">
          +100
        </text>
      </svg>

      <div className="-mt-10 text-center">
        <div className={`text-2xl font-extrabold tabular ${scoreColor}`}>
          {clamped > 0 ? `+${clamped}` : clamped}
        </div>
        <div className="text-[10px] uppercase tracking-wider text-[#6E6863] font-semibold">
          Composite Score
        </div>
      </div>
    </div>
  );
}
