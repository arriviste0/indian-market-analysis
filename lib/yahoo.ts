// Free live quotes & history via Yahoo Finance's public chart endpoint + live GIFT Nifty scrape.
import * as cheerio from 'cheerio';

export type Quote = {
  symbol: string;
  name: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  currency: string;
  updatedAt: string | null;
  source?: string;
  isFallback?: boolean;
  ok: boolean;
};

export type GiftNiftyQuote = Quote & {
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  rsi14: number | null;
  sma50: number | null;
  sma200: number | null;
  marketStatus: string | null;
};

export type HistoryPoint = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type IntradayPoint = {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  price: number;
};

export type IntradayHistory = {
  symbol: string;
  prevClose: number | null;
  lastPrice: number | null;
  points: IntradayPoint[];
};

export type TickerDef = { symbol: string; label: string; candidates?: string[] };

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function parseNum(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '').replace(/\u2212/g, '-').trim();
  const m = cleaned.match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

async function fetchOne(ticker: string): Promise<Quote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    ticker
  )}?interval=1d&range=5d`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;
    const meta = result.meta;
    const closes: number[] = (result.indicators?.quote?.[0]?.close ?? []).filter(
      (n: number | null) => typeof n === 'number'
    );
    const price = meta?.regularMarketPrice ?? closes[closes.length - 1] ?? null;
    const prevClose =
      meta?.chartPreviousClose ?? meta?.previousClose ?? closes[closes.length - 2] ?? null;
    const change = price != null && prevClose != null ? price - prevClose : null;
    const changePct =
      change != null && prevClose != null && prevClose !== 0 ? (change / prevClose) * 100 : null;

    return {
      symbol: meta?.symbol ?? ticker,
      name: ticker,
      price,
      prevClose,
      change,
      changePct,
      currency: meta?.currency ?? '',
      updatedAt: meta?.regularMarketTime
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : null,
      source: 'Yahoo Finance',
      ok: price != null,
    };
  } catch {
    return null;
  }
}

export async function getQuote(def: TickerDef): Promise<Quote> {
  const candidates = [def.symbol, ...(def.candidates ?? [])];
  for (const ticker of candidates) {
    const q = await fetchOne(ticker);
    if (q?.ok) return { ...q, name: def.label };
  }
  return {
    symbol: def.symbol,
    name: def.label,
    price: null,
    prevClose: null,
    change: null,
    changePct: null,
    currency: '',
    updatedAt: null,
    source: 'unavailable',
    ok: false,
  };
}

export async function getQuotes(defs: TickerDef[]): Promise<Quote[]> {
  return Promise.all(defs.map(getQuote));
}

export async function getHistory(symbol = '^NSEI', range = '1mo'): Promise<HistoryPoint[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1d&range=${encodeURIComponent(range)}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp ?? [];
    const quote = result?.indicators?.quote?.[0] ?? {};
    const opens: (number | null)[] = quote.open ?? [];
    const highs: (number | null)[] = quote.high ?? [];
    const lows: (number | null)[] = quote.low ?? [];
    const closes: (number | null)[] = quote.close ?? [];
    const out: HistoryPoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c)) {
        const o = typeof opens[i] === 'number' && Number.isFinite(opens[i]) ? (opens[i] as number) : c;
        const h = typeof highs[i] === 'number' && Number.isFinite(highs[i]) ? (highs[i] as number) : Math.max(o, c);
        const l = typeof lows[i] === 'number' && Number.isFinite(lows[i]) ? (lows[i] as number) : Math.min(o, c);
        const d = new Date(timestamps[i] * 1000).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          timeZone: 'Asia/Kolkata',
        });
        out.push({
          date: d,
          open: Number(o.toFixed(2)),
          high: Number(Math.max(h, o, c).toFixed(2)),
          low: Number(Math.min(l, o, c).toFixed(2)),
          close: Number(c.toFixed(2)),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function getIntradayHistory(symbol = '^NSEI'): Promise<IntradayHistory> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1m&range=1d`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { symbol, prevClose: null, lastPrice: null, points: [] };
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    const meta = result?.meta;
    const timestamps: number[] = result?.timestamp ?? [];
    const quote = result?.indicators?.quote?.[0] ?? {};
    const opens: (number | null)[] = quote.open ?? [];
    const highs: (number | null)[] = quote.high ?? [];
    const lows: (number | null)[] = quote.low ?? [];
    const closes: (number | null)[] = quote.close ?? [];
    const points: IntradayPoint[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c)) {
        const o = typeof opens[i] === 'number' && Number.isFinite(opens[i]) ? (opens[i] as number) : c;
        const h = typeof highs[i] === 'number' && Number.isFinite(highs[i]) ? (highs[i] as number) : Math.max(o, c);
        const l = typeof lows[i] === 'number' && Number.isFinite(lows[i]) ? (lows[i] as number) : Math.min(o, c);
        const time = new Date(timestamps[i] * 1000).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Kolkata',
        });
        points.push({
          time,
          timestamp: timestamps[i] * 1000,
          open: Number(o.toFixed(2)),
          high: Number(Math.max(h, o, c).toFixed(2)),
          low: Number(Math.min(l, o, c).toFixed(2)),
          price: Number(c.toFixed(2)),
        });
      }
    }

    const prevClose =
      typeof meta?.chartPreviousClose === 'number'
        ? meta.chartPreviousClose
        : typeof meta?.previousClose === 'number'
          ? meta.previousClose
          : null;
    const lastPrice =
      typeof meta?.regularMarketPrice === 'number'
        ? meta.regularMarketPrice
        : points[points.length - 1]?.price ?? null;

    return { symbol, prevClose, lastPrice, points };
  } catch {
    return { symbol, prevClose: null, lastPrice: null, points: [] };
  }
}

export async function getGiftNifty(): Promise<GiftNiftyQuote> {
  try {
    const res = await fetch('https://giftnifty.org/', {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      cache: 'no-store',
      signal: AbortSignal.timeout(7000),
    });
    if (res.ok) {
      const html = await res.text();
      const $ = cheerio.load(html);
      const quoteBox = $('.gn-quote-l').first();
      const priceText = quoteBox.find('.gn-price').first().text();
      const chgText = quoteBox.find('.gn-chg').first().text().replace(/\u2212/g, '-');
      const asofText = quoteBox.find('.gn-asof').first().text().replace(/\s+/g, ' ').trim();
      const pillText = quoteBox.find('.gn-pill').first().text().trim() || null;

      const price = parseNum(priceText);
      const chgMatches = chgText.match(/-?\d+(\.\d+)?/g) ?? [];
      const change = chgMatches[0] ? Number(chgMatches[0]) : null;
      const changePct = chgMatches[1] ? Number(chgMatches[1]) : null;

      const bodyText = $('body').text().replace(/\s+/g, ' ').replace(/\u2212/g, '-');
      const prevMatch = bodyText.match(/Prev\.?\s*close\s*([\d,]+\.\d+)/i);
      const openMatch = bodyText.match(/Open\s*([\d,]+\.\d+)/i);
      const highMatch = bodyText.match(/Day high\s*([\d,]+\.\d+)/i);
      const lowMatch = bodyText.match(/Day low\s*([\d,]+\.\d+)/i);
      const rsiMatch = bodyText.match(/RSI\s*\(14\)\s*([\d.]+)/i);
      const sma50Match = bodyText.match(/SMA\s*50\s*([\d,]+\.\d+)/i);
      const sma200Match = bodyText.match(/SMA\s*200\s*([\d,]+\.\d+)/i);

      const parsedPrev = prevMatch ? parseNum(prevMatch[1]) : null;
      const prevClose =
        parsedPrev ?? (price != null && change != null ? Number((price - change).toFixed(2)) : null);

      const computedPct =
        changePct ??
        (price != null && prevClose != null && prevClose !== 0
          ? ((price - prevClose) / prevClose) * 100
          : null);

      if (price != null) {
        return {
          symbol: 'GIFTNIFTY',
          name: 'GIFT Nifty',
          price,
          prevClose,
          change: change ?? (prevClose != null ? Number((price - prevClose).toFixed(2)) : null),
          changePct: computedPct,
          currency: 'INR',
          updatedAt: asofText || new Date().toISOString(),
          source: 'giftnifty.org (Live)',
          isFallback: false,
          ok: true,
          open: openMatch ? parseNum(openMatch[1]) : null,
          dayHigh: highMatch ? parseNum(highMatch[1]) : null,
          dayLow: lowMatch ? parseNum(lowMatch[1]) : null,
          rsi14: rsiMatch ? parseNum(rsiMatch[1]) : null,
          sma50: sma50Match ? parseNum(sma50Match[1]) : null,
          sma200: sma200Match ? parseNum(sma200Match[1]) : null,
          marketStatus: pillText,
        };
      }
    }
  } catch {
    // Fall back to Nifty 50 spot below
  }

  const spot = await getQuote({ symbol: '^NSEI', label: 'GIFT Nifty (Nifty Spot Fallback)' });
  return {
    ...spot,
    source: 'Yahoo Finance (^NSEI fallback)',
    isFallback: true,
    open: null,
    dayHigh: null,
    dayLow: null,
    rsi14: null,
    sma50: null,
    sma200: null,
    marketStatus: null,
  };
}

export const GLOBAL_INDICES: TickerDef[] = [
  { symbol: '^IXIC', label: 'NASDAQ Composite' },
  { symbol: '^DJI', label: 'Dow Jones Industrial' },
  { symbol: '^GSPC', label: 'S&P 500' },
  { symbol: '^FTSE', label: 'FTSE 100 (UK)' },
  { symbol: '^GDAXI', label: 'DAX (Germany)' },
  { symbol: '^N225', label: 'Nikkei 225 (Japan)' },
  { symbol: '^HSI', label: 'Hang Seng (HK)' },
];

export const INDIA_INDICES: TickerDef[] = [
  { symbol: '^NSEI', label: 'Nifty 50' },
  { symbol: '^BSESN', label: 'Sensex' },
  { symbol: '^INDIAVIX', label: 'India VIX' },
];

export const MACRO: TickerDef[] = [
  { symbol: 'INR=X', label: 'USD / INR' },
  { symbol: 'BZ=F', label: 'Brent Crude' },
  { symbol: 'CL=F', label: 'Crude Oil (WTI)' },
  { symbol: 'GC=F', label: 'Gold' },
  { symbol: '^TNX', label: 'US 10Y Yield' },
  { symbol: 'DX-Y.NYB', label: 'US Dollar Index (DXY)' },
];

export const SECTOR_INDICES: TickerDef[] = [
  { symbol: '^NSEBANK', label: 'Nifty Bank' },
  { symbol: '^CNXIT', label: 'Nifty IT' },
  { symbol: '^CNXAUTO', label: 'Nifty Auto' },
  { symbol: '^CNXPHARMA', label: 'Nifty Pharma' },
  { symbol: '^CNXMETAL', label: 'Nifty Metal' },
  { symbol: '^CNXENERGY', label: 'Nifty Energy' },
  { symbol: '^CNXFMCG', label: 'Nifty FMCG' },
];
