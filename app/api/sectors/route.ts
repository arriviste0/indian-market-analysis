import { NextResponse } from 'next/server';
import { getQuotes, SECTOR_INDICES, MACRO } from '@/lib/yahoo';
import { getFiiDii } from '@/lib/breadth';
import { marketPhase, isMarketOpen } from '@/lib/market-hours';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [sectors, macro, fiiDii] = await Promise.all([
    getQuotes(SECTOR_INDICES),
    getQuotes(MACRO),
    getFiiDii(),
  ]);

  const sortedSectors = [...sectors].sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999));

  return NextResponse.json(
    {
      sectors: sortedSectors,
      macro,
      fiiDii,
      market: { ...marketPhase(), open: isMarketOpen() },
      updatedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
