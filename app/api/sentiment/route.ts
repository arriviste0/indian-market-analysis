import { NextResponse } from 'next/server';
import { buildSentimentPayload } from '@/lib/live-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = await buildSentimentPayload({ streamMode: false });
  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
}
