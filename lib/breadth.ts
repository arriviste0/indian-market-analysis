// Market breadth (advances / declines) & institutional FII/DII flows from free public endpoints.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

export type Breadth = {
  advances: number | null;
  declines: number | null;
  unchanged: number | null;
  total: number | null;
  ratio: number | null;
  updatedAt: string | null;
  ok: boolean;
  source: string;
};

export type FiiDiiRow = {
  date: string;
  fDate: string;
  fiiCash: number;
  diiCash: number;
  netCash: number;
  fiiIdxFut: number | null;
  niftyClose: string;
  niftyChangePer: string;
};

export type FiiDiiResult = {
  rows: FiiDiiRow[];
  latest: FiiDiiRow | null;
  ok: boolean;
  source: string;
};

function parseCrore(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val !== 'string') return 0;
  const n = Number(val.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

export async function getBreadth(): Promise<Breadth> {
  // Primary: Moneycontrol live Nifty 50 pricefeed (fast, no Akamai block)
  try {
    const res = await fetch(
      'https://priceapi.moneycontrol.com/pricefeed/notapplicable/inidicesindia/in%3BNSX',
      {
        headers: { 'User-Agent': UA, Referer: 'https://www.moneycontrol.com/' },
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      }
    );
    if (res.ok) {
      const json = await res.json();
      const d = json?.data;
      const adv = d?.adv != null ? Number(d.adv) : null;
      const decl = d?.decl != null ? Number(d.decl) : null;
      if (adv != null && decl != null && Number.isFinite(adv) && Number.isFinite(decl)) {
        const unch =
          d?.unch != null && Number.isFinite(Number(d.unch))
            ? Number(d.unch)
            : Math.max(0, 50 - adv - decl);
        const total = adv + decl + unch;
        return {
          advances: adv,
          declines: decl,
          unchanged: unch,
          total,
          ratio: decl > 0 ? Number((adv / decl).toFixed(2)) : adv > 0 ? adv : null,
          updatedAt: d?.lastupd ?? null,
          ok: true,
          source: 'Moneycontrol (Nifty 50)',
        };
      }
    }
  } catch {
    // fall through to NSE fallback
  }

  // Fallback: NSE India allIndices (short timeout so it never hangs)
  const urls = [
    'https://www.nseindia.com/api/allIndices',
    'https://www.nseindia.com/api/market-data-pre-open?key=ALL',
  ];
  for (const url of urls) {
    try {
      const cookieRes = await fetch('https://www.nseindia.com', {
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        cache: 'no-store',
        signal: AbortSignal.timeout(3500),
      });
      const rawCookies =
        typeof (cookieRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
          ? (cookieRes.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
          : [cookieRes.headers.get('set-cookie') ?? ''];
      const cookies = rawCookies
        .map((c) => c.split(';')[0])
        .filter(Boolean)
        .join('; ');

      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'application/json',
          Referer: 'https://www.nseindia.com/market-data/live-market-indices',
          Cookie: cookies,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const data: Record<string, unknown>[] = json?.data ?? [];
      const nifty = data.find((d) => String(d.index ?? '').toUpperCase() === 'NIFTY 50');
      if (nifty && nifty.advances != null && nifty.declines != null) {
        const adv = Number(nifty.advances);
        const decl = Number(nifty.declines);
        const unch = Number(nifty.unchanged ?? 0);
        return {
          advances: adv,
          declines: decl,
          unchanged: unch,
          total: adv + decl + unch,
          ratio: decl > 0 ? Number((adv / decl).toFixed(2)) : adv,
          updatedAt: null,
          ok: true,
          source: 'NSE allIndices',
        };
      }
    } catch {
      continue;
    }
  }

  return {
    advances: null,
    declines: null,
    unchanged: null,
    total: null,
    ratio: null,
    updatedAt: null,
    ok: false,
    source: 'unavailable',
  };
}

export async function getFiiDii(): Promise<FiiDiiResult> {
  try {
    const res = await fetch(
      'https://www.moneycontrol.com/stocks/marketstats/fii_dii_activity/index.php',
      {
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        cache: 'no-store',
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return { rows: [], latest: null, ok: false, source: 'unavailable' };
    const html = await res.text();
    const marker = '__NEXT_DATA__';
    const idx = html.indexOf(marker);
    if (idx === -1) return { rows: [], latest: null, ok: false, source: 'unavailable' };
    const start = html.indexOf('>', idx) + 1;
    const end = html.indexOf('<', start);
    if (start <= 0 || end <= start) return { rows: [], latest: null, ok: false, source: 'unavailable' };

    const nextData = JSON.parse(html.slice(start, end));
    const rawRows: Record<string, unknown>[] =
      nextData?.props?.pageProps?.FiiDiiData?.fiiDiiData ?? [];

    const rows: FiiDiiRow[] = rawRows.slice(0, 12).map((r) => {
      const fiiCash = parseCrore(r.fiiCM);
      const diiCash = parseCrore(r.diiCM);
      return {
        date: String(r.date ?? ''),
        fDate: String(r.fDate ?? r.date ?? ''),
        fiiCash,
        diiCash,
        netCash: Number((fiiCash + diiCash).toFixed(2)),
        fiiIdxFut: r.fiiIdxFut != null ? parseCrore(r.fiiIdxFut) : null,
        niftyClose: String(r.niftyClose ?? ''),
        niftyChangePer: String(r.niftyChangePer ?? ''),
      };
    });

    return {
      rows,
      latest: rows[0] ?? null,
      ok: rows.length > 0,
      source: 'Moneycontrol FII/DII',
    };
  } catch {
    return { rows: [], latest: null, ok: false, source: 'unavailable' };
  }
}
