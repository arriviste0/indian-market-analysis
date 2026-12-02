import { NextResponse } from 'next/server';
import { buildSectorsPayload } from '@/lib/live-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = await buildSectorsPayload({ streamMode: false });
  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
}
