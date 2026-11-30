import type { GiftNiftyQuote, Quote } from './yahoo';
import type { Breadth, FiiDiiResult } from './breadth';

export type Signal = 'bullish' | 'bearish' | 'neutral';

export type Factor = {
  step: number;
  id: string;
  title: string;
  rule: string;
  reading: string;
  signal: Signal;
  score: number; // -100..100
  weight: number; // percentage weight in composite
  detail: string;
  hint?: string;
};

export type SentimentResult = {
  score: number; // -100..100
  verdict: Signal;
  label: string;
  factors: Factor[];
  summary: string;
};

const byName = (quotes: Quote[], name: string) =>
  quotes.find((q) => q.name.toLowerCase().includes(name.toLowerCase()));

function clamp(n: number, min = -100, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function pctToScore(pct: number | null, scale = 2): number {
  if (pct == null) return 0;
  return clamp((pct / scale) * 100);
}

export function buildSentiment(
  global: Quote[],
  india: Quote[],
  gift: GiftNiftyQuote,
  breadth: Breadth,
  macro: Quote[] = [],
  fiiDii?: FiiDiiResult
): SentimentResult {
  const factors: Factor[] = [];

  // Step 1: Global Markets (NASDAQ & Dow Jones)
  const nasdaq = byName(global, 'NASDAQ');
  const dow = byName(global, 'Dow Jones');
  const sp500 = byName(global, 'S&P 500');
  const nPct = nasdaq?.changePct ?? null;
  const dPct = dow?.changePct ?? null;
  let globalScore = 0;
  let globalDetail = 'US market data unavailable.';
  let globalReading = '—';
  if (nPct != null && dPct != null) {
    globalReading = `NASDAQ ${nPct >= 0 ? '+' : ''}${nPct.toFixed(2)}% | Dow ${dPct >= 0 ? '+' : ''}${dPct.toFixed(2)}%`;
    const bothUp = nPct > 0 && dPct > 0;
    const bothDown = nPct < 0 && dPct < 0;
    if (bothUp) {
      globalScore = (pctToScore(nPct, 1.5) + pctToScore(dPct, 1.5)) / 2;
      globalScore = Math.max(globalScore, 22);
      globalDetail = `Both NASDAQ (${nPct >= 0 ? '+' : ''}${nPct.toFixed(2)}%) and Dow Jones (+${dPct.toFixed(2)}%) are green — positive global risk-on cue for India.`;
    } else if (bothDown) {
      globalScore = (pctToScore(nPct, 1.5) + pctToScore(dPct, 1.5)) / 2;
      globalScore = Math.min(globalScore, -22);
      globalDetail = `Both NASDAQ (${nPct.toFixed(2)}%) and Dow Jones (${dPct.toFixed(2)}%) are red — global risk-off headwind.`;
    } else {
      globalScore = (pctToScore(nPct, 2) + pctToScore(dPct, 2)) / 3;
      globalDetail = `Mixed US close: NASDAQ ${nPct >= 0 ? '+' : ''}${nPct.toFixed(2)}% vs Dow ${dPct >= 0 ? '+' : ''}${dPct.toFixed(2)}%${
        sp500?.changePct != null ? ` (S&P 500 ${sp500.changePct >= 0 ? '+' : ''}${sp500.changePct.toFixed(2)}%)` : ''
      }.`;
    }
  }
  factors.push({
    step: 1,
    id: 'global',
    title: 'Global Markets (NASDAQ & Dow Jones)',
    rule: 'Both Green → Bullish | Both Red → Bearish | Split → Mixed',
    reading: globalReading,
    signal: globalScore > 10 ? 'bullish' : globalScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(globalScore),
    weight: 22,
    detail: globalDetail,
    hint: 'US tech & blue-chip indices set overnight FII risk appetite.',
  });

  // Step 2: India VIX
  const vix = byName(india, 'VIX');
  let vixScore = 0;
  let vixDetail = 'India VIX data unavailable.';
  let vixReading = '—';
  if (vix?.price != null) {
    const v = vix.price;
    vixReading = `${v.toFixed(2)}${vix.changePct != null ? ` (${vix.changePct >= 0 ? '+' : ''}${vix.changePct.toFixed(2)}%)` : ''}`;
    if (v > 20) {
      vixScore = -75;
      vixDetail = `India VIX is ${v.toFixed(2)} (> 20) — high fear & wide swings expected. Avoid oversized leverage.`;
    } else if (v > 15) {
      vixScore = -35;
      vixDetail = `India VIX is ${v.toFixed(2)} (> 15) — elevated volatility regime. Trade with tighter risk management.`;
    } else if (v >= 11) {
      vixScore = 30;
      vixDetail = `India VIX is ${v.toFixed(2)} (< 15) — low volatility and relatively stable market conditions.`;
    } else {
      vixScore = 40;
      vixDetail = `India VIX is ${v.toFixed(2)} (< 11) — very calm, low-volatility regime supporting steady trends.`;
    }
  }
  factors.push({
    step: 2,
    id: 'vix',
    title: 'India VIX (Volatility Index)',
    rule: 'VIX < 15 → Low Volatility / Stable | VIX > 15 → Volatile / Caution',
    reading: vixReading,
    signal: vixScore > 10 ? 'bullish' : vixScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(vixScore),
    weight: 18,
    detail: vixDetail,
    hint: 'Measures 30-day expected Nifty volatility from option prices.',
  });

  // Step 3: GIFT Nifty Gap Cue
  let giftScore = 0;
  let giftDetail = 'GIFT Nifty data unavailable.';
  let giftReading = '—';
  if (gift.price != null && gift.prevClose != null && gift.prevClose !== 0) {
    const diffPts = gift.price - gift.prevClose;
    const gapPct = (diffPts / gift.prevClose) * 100;
    giftScore = pctToScore(gapPct, 1.0);
    if (Math.abs(gapPct) >= 0.05) {
      giftScore = gapPct > 0 ? Math.max(giftScore, 15) : Math.min(giftScore, -15);
    }
    giftReading = `${gift.price.toFixed(1)} vs Prev ${gift.prevClose.toFixed(1)} (${diffPts >= 0 ? '+' : ''}${diffPts.toFixed(1)} pts / ${gapPct >= 0 ? '+' : ''}${gapPct.toFixed(2)}%)`;
    if (diffPts > 5) {
      giftDetail = `GIFT Nifty is trading ${diffPts.toFixed(1)} pts (+${gapPct.toFixed(2)}%) above previous close — signals a Gap-Up open.`;
    } else if (diffPts < -5) {
      giftDetail = `GIFT Nifty is trading ${Math.abs(diffPts).toFixed(1)} pts (${gapPct.toFixed(2)}%) below previous close — signals a Gap-Down open.`;
    } else {
      giftDetail = `GIFT Nifty is near previous close (${diffPts >= 0 ? '+' : ''}${diffPts.toFixed(1)} pts) — flat open indicated.`;
    }
  }
  factors.push({
    step: 3,
    id: 'gift',
    title: 'GIFT Nifty (Gap Indicator)',
    rule: 'GIFT Nifty > Prev. Close → Gap Up | GIFT Nifty < Prev. Close → Gap Down',
    reading: giftReading,
    signal: giftScore > 8 ? 'bullish' : giftScore < -8 ? 'bearish' : 'neutral',
    score: Math.round(giftScore),
    weight: 22,
    detail: giftDetail,
    hint: gift.isFallback
      ? 'Using Nifty 50 spot fallback because GIFT Nifty feed was unreachable.'
      : 'Tracks offshore Nifty futures at GIFT City for pre-open direction.',
  });

  // Step 4: Market Breadth (Advances vs Declines)
  let breadthScore = 0;
  let breadthDetail = 'Advances / Declines data unavailable.';
  let breadthReading = '—';
  if (breadth.ok && breadth.advances != null && breadth.declines != null) {
    const total = breadth.advances + breadth.declines;
    const adRatio = total > 0 ? breadth.advances / total : 0.5;
    breadthScore = (adRatio - 0.5) * 200;
    breadthReading = `${breadth.advances} Adv / ${breadth.declines} Dec${breadth.ratio != null ? ` (Ratio ${breadth.ratio}x)` : ''}`;
    if (breadth.advances > breadth.declines) {
      breadthDetail = `${breadth.advances} advances vs ${breadth.declines} declines on Nifty 50 — buyers are strong and leading breadth.`;
    } else if (breadth.declines > breadth.advances) {
      breadthDetail = `${breadth.advances} advances vs ${breadth.declines} declines on Nifty 50 — sellers are dominating breadth.`;
    } else {
      breadthDetail = `Balanced breadth (${breadth.advances} advances vs ${breadth.declines} declines) — tug of war.`;
    }
  }
  factors.push({
    step: 4,
    id: 'breadth',
    title: 'Advances vs Declines (Market Breadth)',
    rule: 'Advances > Declines → Buyers Strong | Declines > Advances → Sellers Strong',
    reading: breadthReading,
    signal: breadthScore > 10 ? 'bullish' : breadthScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(breadthScore),
    weight: 18,
    detail: breadthDetail,
    hint: 'Best observed after 09:15 IST market open to confirm if rallies are broad-based.',
  });

  // Step 5: FII / DII Institutional Flow
  let fiiScore = 0;
  let fiiDetail = 'FII/DII institutional flow unavailable.';
  let fiiReading = '—';
  if (fiiDii?.ok && fiiDii.latest) {
    const { fiiCash, diiCash, netCash, fDate } = fiiDii.latest;
    fiiReading = `FII ${fiiCash >= 0 ? '+' : ''}₹${fiiCash.toFixed(0)} Cr | DII ${diiCash >= 0 ? '+' : ''}₹${diiCash.toFixed(0)} Cr`;
    // Scale +/- 3000 Cr net cash to +/- 100 score
    fiiScore = clamp((netCash / 3000) * 100);
    if (fiiCash > 0 && diiCash > 0) {
      fiiScore = Math.max(fiiScore, 35);
      fiiDetail = `Both FIIs (+₹${fiiCash.toFixed(0)} Cr) & DIIs (+₹${diiCash.toFixed(0)} Cr) were net buyers on ${fDate} — strong institutional tailwind.`;
    } else if (netCash > 500) {
      fiiDetail = `Net institutional inflow of +₹${netCash.toFixed(0)} Cr on ${fDate} supports dips.`;
    } else if (netCash < -500) {
      fiiDetail = `Net institutional outflow of ₹${netCash.toFixed(0)} Cr on ${fDate} — supply overhang.`;
    } else {
      fiiDetail = `DII flows largely offset FII activity (Net ${netCash >= 0 ? '+' : ''}₹${netCash.toFixed(0)} Cr on ${fDate}).`;
    }
  }
  factors.push({
    step: 5,
    id: 'fiidii',
    title: 'FII & DII Institutional Cash Flow',
    rule: 'Net FII+DII Buying → Bullish Support | Heavy Net Selling → Supply Pressure',
    reading: fiiReading,
    signal: fiiScore > 10 ? 'bullish' : fiiScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(fiiScore),
    weight: 10,
    detail: fiiDetail,
    hint: 'Latest reported cash segment activity; sustained FII buying fuels breakouts.',
  });

  // Step 6: USD/INR & Brent Crude (India Macro)
  const fx = byName(macro, 'USD / INR');
  const brent = byName(macro, 'Brent Crude');
  let macroScore = 0;
  let macroReading = '—';
  let macroDetail = 'USD/INR & Crude data unavailable.';
  if (fx?.price != null || brent?.price != null) {
    const parts: string[] = [];
    let subScores: number[] = [];
    if (fx?.price != null) {
      parts.push(`USD/INR ₹${fx.price.toFixed(2)} (${(fx.changePct ?? 0) >= 0 ? '+' : ''}${(fx.changePct ?? 0).toFixed(2)}%)`);
      if (fx.changePct != null) subScores.push(-pctToScore(fx.changePct, 0.5));
    }
    if (brent?.price != null) {
      parts.push(`Brent $${brent.price.toFixed(2)} (${(brent.changePct ?? 0) >= 0 ? '+' : ''}${(brent.changePct ?? 0).toFixed(2)}%)`);
      if (brent.changePct != null) {
        let oilScore = -pctToScore(brent.changePct, 2.5);
        if (brent.price > 95) oilScore -= 20;
        else if (brent.price < 75) oilScore += 15;
        subScores.push(clamp(oilScore));
      }
    }
    macroReading = parts.join(' | ');
    macroScore = subScores.length ? subScores.reduce((a, b) => a + b, 0) / subScores.length : 0;
    macroDetail =
      macroScore > 10
        ? 'Stable/stronger rupee and benign crude prices lower India’s import bill & inflation risk.'
        : macroScore < -10
          ? 'Weakening rupee or rising Brent crude creates macro/inflation headwinds for India.'
          : 'Currency and crude oil moves are muted, neutral macro impact today.';
  }
  factors.push({
    step: 6,
    id: 'macro',
    title: 'USD / INR & Brent Crude Oil',
    rule: 'Stronger INR & Lower Crude → Bullish | Weak INR / Spiking Crude → Headwind',
    reading: macroReading,
    signal: macroScore > 10 ? 'bullish' : macroScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(macroScore),
    weight: 6,
    detail: macroDetail,
    hint: 'India imports ~85% of its crude; oil & INR moves directly affect margins and FIIs.',
  });

  // Step 7: US 10Y Yield & Dollar Index (Global Liquidity)
  const us10y = byName(macro, 'US 10Y');
  const dxy = byName(macro, 'Dollar Index');
  let liqScore = 0;
  let liqReading = '—';
  let liqDetail = 'US Yield & Dollar Index unavailable.';
  if (us10y?.price != null || dxy?.price != null) {
    const parts: string[] = [];
    const sub: number[] = [];
    if (us10y?.price != null) {
      parts.push(`US 10Y ${us10y.price.toFixed(2)}%`);
      if (us10y.changePct != null) sub.push(-pctToScore(us10y.changePct, 2));
    }
    if (dxy?.price != null) {
      parts.push(`DXY ${dxy.price.toFixed(2)}`);
      if (dxy.changePct != null) sub.push(-pctToScore(dxy.changePct, 0.8));
    }
    liqReading = parts.join(' | ');
    liqScore = sub.length ? sub.reduce((a, b) => a + b, 0) / sub.length : 0;
    liqDetail =
      liqScore > 10
        ? 'Cooling US bond yields / softer Dollar support emerging-market inflows.'
        : liqScore < -10
          ? 'Rising US yields or stronger Dollar Index tighten global EM liquidity.'
          : 'Global yields and DXY are steady with minimal liquidity shock.';
  }
  factors.push({
    step: 7,
    id: 'liquidity',
    title: 'US 10Y Yield & Dollar Index (DXY)',
    rule: 'Cooling Yields & Soft DXY → EM Inflow Positive | Spiking → FII Outflow Risk',
    reading: liqReading,
    signal: liqScore > 10 ? 'bullish' : liqScore < -10 ? 'bearish' : 'neutral',
    score: Math.round(liqScore),
    weight: 4,
    detail: liqDetail,
    hint: 'Higher US risk-free yields draw global capital away from emerging markets.',
  });

  // Weighted composite across available factors
  let weighted = 0;
  let wSum = 0;
  for (const f of factors) {
    if (f.reading !== '—') {
      weighted += f.score * f.weight;
      wSum += f.weight;
    }
  }
  const score = wSum > 0 ? Math.round(clamp(weighted / wSum)) : 0;
  const verdict: Signal = score > 12 ? 'bullish' : score < -12 ? 'bearish' : 'neutral';
  const label =
    verdict === 'bullish' ? 'Bullish Bias' : verdict === 'bearish' ? 'Bearish Bias' : 'Neutral / Mixed';

  const summary =
    verdict === 'bullish'
      ? 'Cross-market cues, volatility, and domestic breadth lean constructive for Indian equities.'
      : verdict === 'bearish'
        ? 'Elevated volatility, weak global cues, or selling pressure warrant defensive positioning.'
        : 'Mixed signals across global indices, VIX, and breadth — expect selective or range-bound action.';

  return { score, verdict, label, factors, summary };
}
