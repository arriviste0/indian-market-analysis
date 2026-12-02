// Scrape free, live Indian business & investing news across multiple portals & RSS feeds.
import * as cheerio from 'cheerio';

export type NewsItem = {
  title: string;
  link: string;
  source: string;
  publishedAt?: string;
  publishedTs?: number;
  snippet?: string;
  relevanceScore?: number;
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const MARKET_KEYWORDS =
  /\b(stock|stocks|share|shares|nifty|sensex|nse|bse|sebi|rbi|ipo|fii|dii|fpi|q1|q2|q3|q4|fy2[4-9]|profit|revenue|ebitda|margin|earnings|results|dividend|buyback|bonus|split|order|contract|capex|acquire|acquisition|merger|demerger|stake|block deal|qip|upgrade|downgrade|target price|brokerage|buy|sell|bullish|bearish|rally|surge|slump|fall|drop|rupee|inr|crude|brent|gdp|inflation|cpi|repo|bond|yield|tariff|export|import|crore|lakh|billion|bank|nbfc|pharma|usfda|auto|ev|telecom|arpu|it services|metal|steel|cement|power|solar|defence|railway|infra|realty|fmcg|aviation|oil|gas|ltd|limited)\b/i;

const NOISE_PATTERNS =
  /\b(horoscope|astrology|zodiac|bollywood|cricket|ipl score|weather forecast|recipe|quiz|crossword|bigg boss|tarot)\b/i;

function abs(base: string, href: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

function cleanText(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPublishedAt(ts: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  const istTime = new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
  if (diffMin < 60) return `${diffMin}m ago (${istTime} IST)`;
  if (diffMin < 24 * 60) return `${Math.floor(diffMin / 60)}h ago (${istTime} IST)`;
  return `${istTime} IST`;
}

function marketRelevanceScore(title: string, snippet?: string): number {
  const text = `${title} ${snippet ?? ''}`;
  if (NOISE_PATTERNS.test(text) && !MARKET_KEYWORDS.test(text)) return -1;

  const matches = text.match(new RegExp(MARKET_KEYWORDS.source, 'gi')) ?? [];
  const uniqueHits = new Set(matches.map((m) => m.toLowerCase())).size;
  let score = uniqueHits * 10;
  if (/\d+(\.\d+)?%|\b(rs|₹|\$)\s*\d+/i.test(text)) score += 12;
  if (title.includes(':')) score += 5;
  return score;
}

function parseRss(
  xml: string,
  defaultSource: string,
  max = 18,
  stripSourceSuffix = false
): NewsItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: NewsItem[] = [];
  const cutoffMs = Date.now() - 72 * 3600 * 1000;

  $('item').each((_, el) => {
    if (out.length >= max) return;
    let title = cleanText($(el).find('title').first().text());
    const link = cleanText($(el).find('link').first().text());
    const pubRaw = cleanText(
      $(el).find('pubDate').first().text() ||
        $(el).find('dc\\:date').first().text() ||
        $(el).find('published').first().text()
    );
    const desc = cleanText($(el).find('description').first().text()).slice(0, 260);
    const itemSource = cleanText($(el).find('source').first().text());

    if (stripSourceSuffix && title.includes(' - ')) {
      const idx = title.lastIndexOf(' - ');
      if (idx > 25) title = title.slice(0, idx).trim();
    }

    const parsedMs = pubRaw ? Date.parse(pubRaw) : NaN;
    const hasValidTs = Number.isFinite(parsedMs);
    if (hasValidTs && parsedMs < cutoffMs) return;

    const relevance = marketRelevanceScore(title, desc);
    if (relevance < 0) return;

    if (title.length > 20 && link.startsWith('http')) {
      out.push({
        title,
        link,
        source: itemSource || defaultSource,
        publishedTs: hasValidTs ? parsedMs : undefined,
        publishedAt: hasValidTs ? formatPublishedAt(parsedMs) : undefined,
        snippet: desc && desc.toLowerCase() !== title.toLowerCase() ? desc : undefined,
        relevanceScore: relevance,
      });
    }
  });

  return out;
}

async function fetchRssFeed(
  url: string,
  source: string,
  max = 16,
  stripSourceSuffix = false
): Promise<NewsItem[]> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
    cache: 'no-store',
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseRss(await res.text(), source, max, stripSourceSuffix);
}

async function fetchMoneycontrol(): Promise<NewsItem[]> {
  const url = 'https://www.moneycontrol.com/news/business/markets/';
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    cache: 'no-store',
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: NewsItem[] = [];
  const seen = new Set<string>();
  $('a').each((_, el) => {
    if (out.length >= 10) return;
    const href = $(el).attr('href') || '';
    const title = cleanText($(el).attr('title') || $(el).text());
    if (
      title.length > 35 &&
      title.length < 180 &&
      /moneycontrol\.com\/news\//i.test(href) &&
      /\.html$/i.test(href) &&
      !seen.has(href)
    ) {
      const rel = marketRelevanceScore(title);
      if (rel >= 10) {
        seen.add(href);
        out.push({
          title,
          link: abs(url, href),
          source: 'Moneycontrol',
          relevanceScore: rel,
        });
      }
    }
  });
  return out;
}

const fetchers: { name: string; fn: () => Promise<NewsItem[]> }[] = [
  {
    name: 'Livemint Markets',
    fn: () => fetchRssFeed('https://www.livemint.com/rss/markets', 'Livemint', 15),
  },
  {
    name: 'Livemint Companies',
    fn: () => fetchRssFeed('https://www.livemint.com/rss/companies', 'Livemint', 15),
  },
  {
    name: 'ET Markets',
    fn: () =>
      fetchRssFeed(
        'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
        'Economic Times',
        15
      ),
  },
  {
    name: 'ET Stocks',
    fn: () =>
      fetchRssFeed(
        'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms',
        'Economic Times',
        15
      ),
  },
  {
    name: 'Business Standard',
    fn: () =>
      fetchRssFeed(
        'https://www.business-standard.com/rss/markets-106.rss',
        'Business Standard',
        15
      ),
  },
  {
    name: 'Google News India',
    fn: () =>
      fetchRssFeed(
        'https://news.google.com/rss/search?q=(NSE+OR+BSE+OR+Nifty+OR+Sensex+OR+"share+price"+OR+RBI+OR+SEBI)+when:1d&hl=en-IN&gl=IN&ceid=IN:en',
        'Market Wire',
        18,
        true
      ),
  },
  { name: 'Moneycontrol', fn: fetchMoneycontrol },
];

export async function fetchNews(
  limit = 20
): Promise<{ items: NewsItem[]; errors: string[]; sourcesOk: string[] }> {
  const errors: string[] = [];
  const sourcesOkSet = new Set<string>();
  const allItems: NewsItem[] = [];

  const results = await Promise.allSettled(fetchers.map((f) => f.fn()));

  results.forEach((res, idx) => {
    const name = fetchers[idx].name;
    if (res.status === 'fulfilled' && res.value.length > 0) {
      sourcesOkSet.add(res.value[0].source || name);
      allItems.push(...res.value);
    } else if (res.status === 'rejected') {
      errors.push(`${name}: ${res.reason?.message ?? 'failed'}`);
    } else {
      errors.push(`${name}: no fresh items found`);
    }
  });

  // Prioritize fresh timestamped & market-relevant stories, sorted newest first
  const sorted = allItems.sort((a, b) => {
    const aHasTs = a.publishedTs != null ? 1 : 0;
    const bHasTs = b.publishedTs != null ? 1 : 0;
    if (aHasTs !== bHasTs) return bHasTs - aHasTs;

    if (a.publishedTs != null && b.publishedTs != null) {
      const diff = b.publishedTs - a.publishedTs;
      // Only break ties within a 15-minute window using relevance score
      if (Math.abs(diff) > 15 * 60 * 1000) return diff;
    }
    const relDiff = (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
    if (relDiff !== 0) return relDiff;
    return (b.publishedTs ?? 0) - (a.publishedTs ?? 0);
  });

  const items: NewsItem[] = [];
  const seenLinks = new Set<string>();
  const seenTitles = new Set<string>();

  for (const candidate of sorted) {
    if ((candidate.relevanceScore ?? 0) < 10 && items.length >= 8) continue;
    const normTitle = candidate.title
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
      .slice(0, 55);
    if (seenLinks.has(candidate.link) || seenTitles.has(normTitle)) continue;
    seenLinks.add(candidate.link);
    seenTitles.add(normTitle);
    items.push(candidate);
    if (items.length >= limit) break;
  }

  return { items, errors, sourcesOk: Array.from(sourcesOkSet) };
}
