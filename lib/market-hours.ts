// Indian equity market (NSE/BSE) session: 09:15–15:30 IST, Mon–Fri.

export function istNow(): { date: Date; hhmm: number; weekday: string; label: string } {
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const hhmm = ist.getHours() * 60 + ist.getMinutes();
  const weekday = ist.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Kolkata' });
  const label = ist.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return { date: ist, hhmm, weekday, label };
}

export type MarketPhase = 'pre-open' | 'open' | 'closed' | 'weekend';

export function marketPhase(): { phase: MarketPhase; label: string; ist: string } {
  const { hhmm, weekday, label } = istNow();
  if (weekday === 'Sat' || weekday === 'Sun') {
    return { phase: 'weekend', label: 'Weekend', ist: label };
  }
  if (hhmm < 9 * 60) return { phase: 'closed', label: 'Pre-market', ist: label };
  if (hhmm < 9 * 60 + 15) return { phase: 'pre-open', label: 'Pre-open', ist: label };
  if (hhmm <= 15 * 60 + 30) return { phase: 'open', label: 'Market Open', ist: label };
  return { phase: 'closed', label: 'Market Closed', ist: label };
}

export function isMarketOpen(): boolean {
  return marketPhase().phase === 'open';
}
