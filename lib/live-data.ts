import {
  getQuotes,
  getGiftNifty,
  getHistory,
  getIntradayHistory,
  GLOBAL_INDICES,
  INDIA_INDICES,
  MACRO,
  SECTOR_INDICES,
  type HistoryPoint,
  type IntradayHistory,
} from './yahoo';
import { getBreadth, getFiiDii, type FiiDiiResult } from './breadth';
import { buildSentiment } from './sentiment';
import { marketPhase, isMarketOpen } from './market-hours';

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

let fiiDiiCache: CacheEntry<FiiDiiResult> | null = null;
let nifty1mCache: CacheEntry<HistoryPoint[]> | null = null;
let intradayCache: CacheEntry<IntradayHistory> | null = null;

async function cachedFiiDii(ttlMs: number): Promise<FiiDiiResult> {
  const now = Date.now();
  if (ttlMs > 0 && fiiDiiCache && fiiDiiCache.expiresAt > now) {
    return fiiDiiCache.value;
  }
  const value = await getFiiDii();
  if (value.ok) {
    fiiDiiCache = { value, expiresAt: now + Math.max(ttlMs, 60_000) };
  }
  return value;
}

async function cachedHistory(ttlMs: number): Promise<HistoryPoint[]> {
  const now = Date.now();
  if (ttlMs > 0 && nifty1mCache && nifty1mCache.expiresAt > now) {
    return nifty1mCache.value;
  }
  const value = await getHistory('^NSEI', '1mo');
  if (value.length > 0) {
    nifty1mCache = { value, expiresAt: now + Math.max(ttlMs, 60_000) };
  }
  return value;
}

async function cachedIntraday(ttlMs: number): Promise<IntradayHistory> {
  const now = Date.now();
  if (ttlMs > 0 && intradayCache && intradayCache.expiresAt > now) {
    return intradayCache.value;
  }
  const value = await getIntradayHistory('^NSEI');
  if (value.points.length > 0) {
    intradayCache = { value, expiresAt: now + ttlMs };
  }
  return value;
}

export async function buildSentimentPayload(options?: { streamMode?: boolean }) {
  const streamMode = Boolean(options?.streamMode);

  const [global, india, macro, gift, breadth, fiiDii, niftyHistory, niftyIntraday] =
    await Promise.all([
      getQuotes(GLOBAL_INDICES),
      getQuotes(INDIA_INDICES),
      getQuotes(MACRO),
      getGiftNifty(),
      getBreadth(),
      cachedFiiDii(streamMode ? 300_000 : 60_000),
      cachedHistory(streamMode ? 120_000 : 60_000),
      cachedIntraday(streamMode ? 15_000 : 0),
    ]);

  const sentiment = buildSentiment(global, india, gift, breadth, macro, fiiDii);
  const phase = marketPhase();
  const fx = macro.find((m) => m.symbol === 'INR=X') ?? null;

  return {
    ...sentiment,
    quotes: { global, india, macro, gift, fx },
    breadth,
    fiiDii,
    niftyHistory,
    niftyIntraday,
    market: { ...phase, open: isMarketOpen() },
    updatedAt: new Date().toISOString(),
  };
}

export async function buildSectorsPayload(options?: { streamMode?: boolean }) {
  const streamMode = Boolean(options?.streamMode);

  const [sectors, macro, fiiDii] = await Promise.all([
    getQuotes(SECTOR_INDICES),
    getQuotes(MACRO),
    cachedFiiDii(streamMode ? 300_000 : 60_000),
  ]);

  const sortedSectors = [...sectors].sort((a, b) => (b.changePct ?? -999) - (a.changePct ?? -999));

  return {
    sectors: sortedSectors,
    macro,
    fiiDii,
    market: { ...marketPhase(), open: isMarketOpen() },
    updatedAt: new Date().toISOString(),
  };
}
