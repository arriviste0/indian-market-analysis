// Scrape free, live Indian business & investing news across multiple portals & RSS feeds.
import * as cheerio from 'cheerio';

export type NewsItem = {
  title: string;
  link: string;
  source: string;
  publishedAt?: string;
  snippet?: string;
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function abs(base: string, href: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRss(xml: string, source: string, max = 8): NewsItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: NewsItem[] = [];
  $('item').each((_, el) => {
    if (out.length >= max) return;
    const title = cleanText($(el).find('title').first().text());
    const link = $(el).find('link').first().text().trim();
    const pubDate = $(el).find('pubDate').first().text().trim();
    const desc = cleanText($(el).find('description').first().text()).slice(0, 220);
    if (title.length > 20 && link.startsWith('http')) {
      out.push({
        title,
        link,
        source,
        publishedAt: pubDate || undefined,
        snippet: desc || undefined,
      });
    }
  });
  return out;
}

async function fetchEconomicTimes(): Promise<NewsItem[]> {
  const res = await fetch(
    'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms',
    {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(7000),
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseRss(await res.text(), 'Economic Times', 8);
}

async function fetchLivemint(): Promise<NewsItem[]> {
  const res = await fetch('https://www.livemint.com/rss/markets', {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseRss(await res.text(), 'Livemint', 8);
}

async function fetchTimesOfIndia(): Promise<NewsItem[]> {
  const res = await fetch('https://timesofindia.indiatimes.com/rssfeeds/1898055.cms', {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseRss(await res.text(), 'Times of India', 6);
}

async function fetchMoneycontrol(): Promise<NewsItem[]> {
  const url = 'https://www.moneycontrol.com/news/business/markets/';
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: NewsItem[] = [];
  const seen = new Set<string>();
  $('a').each((_, el) => {
    if (out.length >= 8) return;
    const href = $(el).attr('href') || '';
    const title = cleanText($(el).attr('title') || $(el).text());
    if (
      title.length > 35 &&
      title.length < 180 &&
      /moneycontrol\.com\/news\//i.test(href) &&
      /\.html$/i.test(href) &&
      !seen.has(href)
    ) {
      seen.add(href);
      out.push({ title, link: abs(url, href), source: 'Moneycontrol' });
    }
  });
  return out;
}

async function fetchGroww(): Promise<NewsItem[]> {
  const url = 'https://groww.in/blog/category/news';
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    next: { revalidate: 600 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: NewsItem[] = [];
  const seen = new Set<string>();
  $('a').each((_, el) => {
    if (out.length >= 6) return;
    const href = $(el).attr('href') || '';
    const title = cleanText($(el).text());
    if (
      href.includes('/blog/') &&
      !href.includes('/category/') &&
      title.length > 28 &&
      title.length < 170
    ) {
      const link = abs(url, href);
      if (!seen.has(link)) {
        seen.add(link);
        out.push({ title, link, source: 'Groww' });
      }
    }
  });
  return out;
}

const fetchers: { name: string; fn: () => Promise<NewsItem[]> }[] = [
  { name: 'Economic Times', fn: fetchEconomicTimes },
  { name: 'Moneycontrol', fn: fetchMoneycontrol },
  { name: 'Livemint', fn: fetchLivemint },
  { name: 'Times of India', fn: fetchTimesOfIndia },
  { name: 'Groww', fn: fetchGroww },
];

export async function fetchNews(limit = 12): Promise<{ items: NewsItem[]; errors: string[]; sourcesOk: string[] }> {
  const errors: string[] = [];
  const sourcesOk: string[] = [];

  const results = await Promise.allSettled(fetchers.map((f) => f.fn()));
  const buckets: NewsItem[][] = [];

  results.forEach((res, idx) => {
    const name = fetchers[idx].name;
    if (res.status === 'fulfilled' && res.value.length > 0) {
      sourcesOk.push(name);
      buckets.push(res.value);
    } else if (res.status === 'rejected') {
      errors.push(`${name}: ${res.reason?.message ?? 'failed'}`);
    } else {
      errors.push(`${name}: no items found`);
    }
  });

  // Round-robin interleave across sources so all portals appear cleanly
  const items: NewsItem[] = [];
  const seenLinks = new Set<string>();
  const seenTitles = new Set<string>();
  let depth = 0;
  while (items.length < limit) {
    let addedInRound = false;
    for (const bucket of buckets) {
      const candidate = bucket[depth];
      if (!candidate) continue;
      const normTitle = candidate.title.toLowerCase().slice(0, 60);
      if (!seenLinks.has(candidate.link) && !seenTitles.has(normTitle)) {
        seenLinks.add(candidate.link);
        seenTitles.add(normTitle);
        items.push(candidate);
        addedInRound = true;
        if (items.length >= limit) break;
      }
    }
    if (!addedInRound) break;
    depth++;
  }

  return { items, errors, sourcesOk };
}
