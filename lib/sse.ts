import { marketPhase } from './market-hours';

export type StreamMeta = {
  active: boolean;
  mode: 'live' | 'forced' | 'idle';
  intervalMs: number;
  tick: number;
};

const LIVE_INTERVAL_MS = 5_000;
const IDLE_INTERVAL_MS = 60_000;
const KEEPALIVE_MS = 20_000;

export function createSseResponse<T extends Record<string, unknown>>(
  req: Request,
  buildPayload: () => Promise<T>
): Response {
  const url = new URL(req.url);
  const force = url.searchParams.get('force') === '1';
  const encoder = new TextEncoder();

  let closed = false;
  let tickTimer: ReturnType<typeof setTimeout> | null = null;
  let keepaliveTimer: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (tickTimer) clearTimeout(tickTimer);
    if (keepaliveTimer) clearInterval(keepaliveTimer);
  };

  req.signal.addEventListener('abort', cleanup);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let tick = 0;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const getIntervalAndMeta = (currentTick: number): StreamMeta => {
        const { phase } = marketPhase();
        const marketLive = phase === 'open' || phase === 'pre-open';
        if (marketLive) {
          return {
            active: true,
            mode: 'live',
            intervalMs: LIVE_INTERVAL_MS,
            tick: currentTick,
          };
        }
        if (force) {
          return {
            active: true,
            mode: 'forced',
            intervalMs: LIVE_INTERVAL_MS,
            tick: currentTick,
          };
        }
        return {
          active: false,
          mode: 'idle',
          intervalMs: IDLE_INTERVAL_MS,
          tick: currentTick,
        };
      };

      const pushTick = async (eventName: 'snapshot' | 'tick') => {
        if (closed) return;
        tick += 1;
        const meta = getIntervalAndMeta(tick);
        try {
          const payload = await buildPayload();
          if (closed) return;
          const body = JSON.stringify({ ...payload, stream: meta });
          safeEnqueue(`event: ${eventName}\ndata: ${body}\n\n`);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Stream fetch failed';
          safeEnqueue(`event: stream-error\ndata: ${JSON.stringify({ message, stream: meta })}\n\n`);
        }

        if (!closed) {
          const next = getIntervalAndMeta(tick);
          tickTimer = setTimeout(() => {
            void pushTick('tick');
          }, next.intervalMs);
        }
      };

      keepaliveTimer = setInterval(() => {
        safeEnqueue(`: keepalive ${Date.now()}\n\n`);
      }, KEEPALIVE_MS);

      await pushTick('snapshot');
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
