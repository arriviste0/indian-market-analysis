import type { Factor } from '@/lib/sentiment';
import { SignalBadge } from './SignalBadge';

export function FactorCard({ factor }: { factor: Factor }) {
  const barColor =
    factor.signal === 'bullish'
      ? 'bg-[#178A58]'
      : factor.signal === 'bearish'
        ? 'bg-[#DC4426]'
        : 'bg-[#5B1FD6]';

  const normalizedPct = Math.round(((factor.score + 100) / 200) * 100);

  return (
    <div className="card-interactive flex flex-col justify-between gap-3.5">
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EFE9FC] border border-[#DED2FA] text-[11px] font-bold text-[#5B1FD6] tabular">
              {String(factor.step).padStart(2, '0')}
            </span>
            <h3 className="text-sm font-bold text-[#1A1412] leading-snug">{factor.title}</h3>
          </div>
          <SignalBadge signal={factor.signal} />
        </div>

        <div className="mb-3 rounded-lg bg-[#F7F5F2] border border-[#E5E2DC] px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7A736D]">
            Live Reading
          </div>
          <div className="text-sm font-bold text-[#1A1412] mt-0.5 tabular">{factor.reading}</div>
        </div>

        <p className="text-xs text-[#554F4B] leading-relaxed">{factor.detail}</p>
      </div>

      <div className="space-y-2 pt-2.5 border-t border-[#ECE9E2]">
        <div className="flex items-center justify-between text-[11px] text-[#6E6863] tabular">
          <span>
            Impact Score:{' '}
            <strong className="text-[#1A1412]">
              {factor.score > 0 ? `+${factor.score}` : factor.score}
            </strong>
          </span>
          <span>Weight: {factor.weight}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
          <div
            className={`h-full rounded-full ${barColor} transition-all duration-500`}
            style={{ width: `${normalizedPct}%` }}
          />
        </div>
        <div className="text-[11px] text-[#6E6863] leading-snug">
          <span className="font-semibold text-[#1A1412]">Rule:</span> {factor.rule}
        </div>
        {factor.hint && <p className="text-[11px] text-[#8A837C]">ⓘ {factor.hint}</p>}
      </div>
    </div>
  );
}
