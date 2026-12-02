import { buildSentimentPayload } from '@/lib/live-data';
import { createSseResponse } from '@/lib/sse';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
  return createSseResponse(req, () => buildSentimentPayload({ streamMode: true }));
}
