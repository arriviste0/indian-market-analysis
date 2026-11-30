import { NextResponse } from 'next/server';
import {
  getQuotes,
  getGiftNifty,
  getHistory,
  GLOBAL_INDICES,
  INDIA_INDICES,
  MACRO,
} from '@/lib/yahoo';
import { getBreadth, getFiiDii } from '@/lib/breadth';
import { buildSentiment } from '@/lib/sentiment';
import { marketPhase, isMarketOpen } from '@/lib/market-hours';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [global, india, macro, gift, breadth, fiiDii, niftyHistory] = await Promise.all([
    getQuotes(GLOBAL_INDICES),
    getQuotes(INDIA_INDICES),
    getQuotes(MACRO),
    getGiftNifty(),
    getBreadth(),
    getFiiDii(),
    getHistory('^NSEI', '1mo'),
  ]);

  const sentiment = buildSentiment(global, india, gift, breadth, macro, fiiDii);
  const phase = marketPhase();
  const fx = macro.find((m) => m.symbol === 'INR=X') ?? null;

  return NextResponse.json(
    {
      ...sentiment,
      quotes: { global, india, macro, gift, fx },
      breadth,
      fiiDii,
      niftyHistory,
      market: { ...phase, open: isMarketOpen() },
      updatedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
