// Free LLM analysis via Groq (OpenAI-compatible) with intelligent heuristic fallback.

export type StockImpact = {
  stock: string;
  ticker: string;
  howItAffects: string;
  futureOutlook: string;
  action: 'Buy' | 'Sell' | 'Hold' | 'Watch';
  direction: 'Bullish' | 'Bearish' | 'Neutral';
  trendPrediction: string;
  trendWeightagePct: number; // 0-100: approximate weightage of this news in the near-term trend
  predictedMovePct: string; // e.g. "+1.5% to +3.5%" or "-2.0% to -4.0%"
  predictedMoveNumeric: number; // signed midpoint %
  confidence: number; // 0-100
  horizon: string;
  pros: string[];
  cons: string[];
  rationale: string;
};

export type NewsAnalysis = {
  headline: string;
  source: string;
  link: string;
  publishedAt?: string;
  summary: string;
  overallImpact: 'Positive' | 'Negative' | 'Mixed' | 'Neutral';
  analysisMode: 'groq-ai' | 'heuristic';
  stocks: StockImpact[];
};

const SYSTEM_PROMPT = `You are a senior Indian equity research analyst. Given a financial news headline (and optional snippet/source), return STRICT JSON only (no markdown, no extra text) matching this TypeScript shape:
{
  "summary": string,                     // 1-2 sentence concise summary of the news
  "overallImpact": "Positive"|"Negative"|"Mixed"|"Neutral",
  "stocks": [                            // 1-3 most affected NSE-listed stocks (or sector index like Nifty Bank / Nifty 50 if macro)
    {
      "stock": string,                   // company or index name
      "ticker": string,                  // NSE ticker e.g. "ITCHOTELS", "ITC", "HDFCBANK", "NIFTY50"
      "howItAffects": string,            // direct mechanism of how this news impacts revenue, sentiment, or supply/demand
      "futureOutlook": string,           // what the stock/sector can do in coming sessions/weeks
      "action": "Buy"|"Sell"|"Hold"|"Watch",
      "direction": "Bullish"|"Bearish"|"Neutral",
      "trendPrediction": string,         // e.g. "Short-term Uptrend", "Near-term Supply Overhang", "Range-bound Consolidation"
      "trendWeightagePct": number,       // 5-90: approx % weightage of this catalyst in driving the stock's current trend
      "predictedMovePct": string,        // realistic estimated move range e.g. "+1.5% to +3.0%" or "-2.0% to -4.0%"
      "predictedMoveNumeric": number,    // signed midpoint e.g. 2.25 or -3.0
      "confidence": number,              // 0-100 conviction
      "horizon": string,                 // e.g. "1-5 days", "2-4 weeks"
      "pros": string[],                  // 2 short bullet points for taking a position
      "cons": string[],                  // 2 short risk/con bullet points against the position
      "rationale": string                // 1 crisp sentence tying position & move together
    }
  ]
}
Rules: Name real NSE/BSE companies when identifiable; for IPOs or macro news name the sector/index or peer beneficiaries. Keep predictedMovePct realistic (usually within -8% to +8% for normal news). Never guarantee outcomes. Output valid JSON only.`;

const KNOWN_ENTITIES: {
  pattern: RegExp;
  stock: string;
  ticker: string;
  sector: string;
}[] = [
  { pattern: /\bitc hotels\b/i, stock: 'ITC Hotels Ltd', ticker: 'ITCHOTELS', sector: 'Hospitality' },
  { pattern: /\bitc\b/i, stock: 'ITC Ltd', ticker: 'ITC', sector: 'FMCG' },
  { pattern: /\bhdfc bank\b|\bhdfc\b/i, stock: 'HDFC Bank', ticker: 'HDFCBANK', sector: 'Banking' },
  { pattern: /\bicici bank\b|\bicici\b/i, stock: 'ICICI Bank', ticker: 'ICICIBANK', sector: 'Banking' },
  { pattern: /\bsbi\b|state bank/i, stock: 'State Bank of India', ticker: 'SBIN', sector: 'PSU Banking' },
  { pattern: /\breliance\b|\bjio\b/i, stock: 'Reliance Industries', ticker: 'RELIANCE', sector: 'Conglomerate' },
  { pattern: /\btcs\b|tata consultancy/i, stock: 'TCS', ticker: 'TCS', sector: 'IT Services' },
  { pattern: /\binfosys\b/i, stock: 'Infosys', ticker: 'INFY', sector: 'IT Services' },
  { pattern: /\bairtel\b|bharti/i, stock: 'Bharti Airtel', ticker: 'BHARTIARTL', sector: 'Telecom' },
  { pattern: /\beternal\b|\bzomato\b/i, stock: 'Eternal (Zomato)', ticker: 'ETERNAL', sector: 'Consumer Tech' },
  { pattern: /\burban company\b/i, stock: 'Urban Company', ticker: 'URBANCO', sector: 'Consumer Services' },
  { pattern: /\bgroww\b/i, stock: 'Groww (Billionbrains Garage)', ticker: 'GROWW', sector: 'Capital Markets' },
  { pattern: /\bbajaj finance\b/i, stock: 'Bajaj Finance', ticker: 'BAJFINANCE', sector: 'NBFC' },
  { pattern: /\btata motors\b/i, stock: 'Tata Motors', ticker: 'TATAMOTORS', sector: 'Auto' },
  { pattern: /\bmaruti\b/i, stock: 'Maruti Suzuki', ticker: 'MARUTI', sector: 'Auto' },
  { pattern: /\badani\b/i, stock: 'Adani Enterprises', ticker: 'ADANIENT', sector: 'Infrastructure' },
  { pattern: /\bl&t\b|larsen/i, stock: 'Larsen & Toubro', ticker: 'LT', sector: 'Infra & EPC' },
  { pattern: /\bsun pharma\b/i, stock: 'Sun Pharma', ticker: 'SUNPHARMA', sector: 'Pharma' },
  { pattern: /\bnifty\b|\bsensex\b|foreign buying|fii|gdp|fiscal|rbi|inflation/i, stock: 'Nifty 50 / Broad Market', ticker: 'NIFTY50', sector: 'Benchmark Index' },
  { pattern: /\bipo\b|sebi approval/i, stock: 'Primary Market / IPO Basket', ticker: 'NIFTYIPO', sector: 'Primary Markets' },
  { pattern: /\boil\b|\bcrude\b|\benergy\b/i, stock: 'ONGC / Oil & Gas Sector', ticker: 'ONGC', sector: 'Energy' },
];

export function analyzeNewsHeuristic(
  headline: string,
  source: string,
  snippet?: string,
  link = '',
  publishedAt?: string
): NewsAnalysis {
  const text = `${headline} ${snippet ?? ''}`.trim();
  const bullWords =
    /(buy|surge|rally|reclaim|overtake|jump|gain|growth|beat|profit|order|win|upgrade|approval|bull|high|expand|inflow|foreign buying|up \d)/i;
  const bearWords =
    /(sell|exit|offload|stake sale|drop|fall|slump|deficit|loss|downgrade|penalty|probe|crash|weak|risk|cut|slow|down \d)/i;
  const isBull = bullWords.test(text);
  const isBear = bearWords.test(text);

  let direction: 'Bullish' | 'Bearish' | 'Neutral' = 'Neutral';
  let overallImpact: 'Positive' | 'Negative' | 'Mixed' | 'Neutral' = 'Neutral';
  let action: 'Buy' | 'Sell' | 'Hold' | 'Watch' = 'Watch';

  if (isBull && !isBear) {
    direction = 'Bullish';
    overallImpact = 'Positive';
    action = /buy|recommend|order|reclaim|overtake/i.test(text) ? 'Buy' : 'Watch';
  } else if (isBear && !isBull) {
    direction = 'Bearish';
    overallImpact = 'Negative';
    action = /offload|exit|downgrade|loss|penalty/i.test(text) ? 'Sell' : 'Watch';
  } else if (isBull && isBear) {
    direction = 'Neutral';
    overallImpact = 'Mixed';
    action = 'Hold';
  }

  const matched = KNOWN_ENTITIES.filter((e) => e.pattern.test(text)).slice(0, 2);
  const targets =
    matched.length > 0
      ? matched
      : [{ stock: 'Broader Indian Equities', ticker: 'NIFTY50', sector: 'Market Sentiment' }];

  const isStakeSale = /offload|stake|sells|exit/i.test(text);
  const isMacro = /gdp|fiscal|rbi|nifty|sensex|ipo/i.test(text);

  const stocks: StockImpact[] = targets.map((t) => {
    const moveMag = isMacro ? 1.4 : isStakeSale ? 3.0 : direction === 'Neutral' ? 1.2 : 2.5;
    const signedMove = direction === 'Bearish' ? -moveMag : direction === 'Bullish' ? moveMag : 0;
    const predictedMovePct =
      direction === 'Bullish'
        ? `+${(moveMag - 0.8).toFixed(1)}% to +${(moveMag + 1.2).toFixed(1)}%`
        : direction === 'Bearish'
          ? `-${(moveMag - 0.8).toFixed(1)}% to -${(moveMag + 1.2).toFixed(1)}%`
          : `-${moveMag.toFixed(1)}% to +${moveMag.toFixed(1)}%`;

    const weightage = isStakeSale ? 55 : isMacro ? 35 : direction === 'Neutral' ? 20 : 45;

    return {
      stock: t.stock,
      ticker: t.ticker,
      howItAffects: isStakeSale
        ? `Large block/stake supply creates immediate overhang on ${t.stock} price discovery until institutional buyers absorb the float.`
        : direction === 'Bullish'
          ? `Positive momentum/earnings catalyst boosts sentiment and institutional interest in ${t.stock} (${t.sector}).`
          : direction === 'Bearish'
            ? `Negative newsflow increases near-term selling pressure and valuation caution for ${t.stock}.`
            : `Developing ${t.sector} headline; market participants await volume confirmation before pricing a directional move.`,
      futureOutlook:
        direction === 'Bullish'
          ? `Could see follow-through buying over the next 1–2 weeks if broader Nifty sentiment stays supportive.`
          : direction === 'Bearish'
            ? `May remain under pressure near term; watch for base formation or institutional absorption before bottom-fishing.`
            : `Likely range-bound consolidation while traders digest upcoming triggers and sector cues.`,
      action,
      direction,
      trendPrediction:
        direction === 'Bullish'
          ? 'Near-term Uptrend'
          : direction === 'Bearish'
            ? 'Near-term Supply / Downtrend'
            : 'Sideways / Wait & Watch',
      trendWeightagePct: weightage,
      predictedMovePct,
      predictedMoveNumeric: signedMove,
      confidence: direction === 'Neutral' ? 45 : 62,
      horizon: isMacro ? '1-2 weeks' : '2-5 trading days',
      pros:
        direction === 'Bullish'
          ? ['Positive headline catalyst supports momentum', 'Favorable risk-reward if broader market holds']
          : direction === 'Bearish'
            ? ['Clean catalyst for defensive hedging or waiting for lower entry', 'Stake exits often remove long-term overhang once completed']
            : ['Allows waiting for breakout confirmation', 'Lower risk of chasing extended moves'],
      cons:
        direction === 'Bullish'
          ? ['Gap-up opens can face intraday profit booking', 'Heuristic preview — add Groq API key for deep LLM nuance']
          : direction === 'Bearish'
            ? ['Short covering bounces can be sharp if institutions absorb block deals', 'Heuristic preview — verify volume & support levels']
            : ['Headline lacks clear quantitative trigger', 'Heuristic preview — add Groq API key for deeper reasoning'],
      rationale: `${headline.slice(0, 110)}${headline.length > 110 ? '…' : ''}`,
    };
  });

  return {
    headline,
    source,
    link,
    publishedAt,
    summary: snippet && snippet.length > 25 ? snippet : headline,
    overallImpact,
    analysisMode: 'heuristic',
    stocks,
  };
}

async function callGroq(
  apiKey: string,
  model: string,
  headline: string,
  source: string,
  snippet?: string
): Promise<Omit<NewsAnalysis, 'headline' | 'source' | 'link' | 'publishedAt'> | null> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Source: ${source}\nHeadline: ${headline}${snippet ? `\nSnippet: ${snippet}` : ''}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) return null;
  const parsed = JSON.parse(content);
  const stocks: StockImpact[] = Array.isArray(parsed.stocks)
    ? parsed.stocks.map((s: Partial<StockImpact>) => ({
        stock: s.stock || 'Indian Equities',
        ticker: s.ticker || 'NIFTY50',
        howItAffects: s.howItAffects || s.rationale || '',
        futureOutlook: s.futureOutlook || '',
        action: (['Buy', 'Sell', 'Hold', 'Watch'].includes(String(s.action)) ? s.action : 'Watch') as StockImpact['action'],
        direction: (['Bullish', 'Bearish', 'Neutral'].includes(String(s.direction)) ? s.direction : 'Neutral') as StockImpact['direction'],
        trendPrediction: s.trendPrediction || 'Watch',
        trendWeightagePct: Math.max(5, Math.min(100, Number(s.trendWeightagePct ?? 35))),
        predictedMovePct: s.predictedMovePct || '±1.0% to ±2.0%',
        predictedMoveNumeric: Number(s.predictedMoveNumeric ?? 0),
        confidence: Math.max(0, Math.min(100, Number(s.confidence ?? 55))),
        horizon: s.horizon || '1-5 days',
        pros: Array.isArray(s.pros) ? s.pros : [],
        cons: Array.isArray(s.cons) ? s.cons : [],
        rationale: s.rationale || '',
      }))
    : [];

  return {
    summary: parsed.summary ?? headline,
    overallImpact: parsed.overallImpact ?? 'Neutral',
    analysisMode: 'groq-ai',
    stocks,
  };
}

export async function analyzeNews(
  headline: string,
  source: string,
  options?: { snippet?: string; link?: string; publishedAt?: string; customApiKey?: string }
): Promise<NewsAnalysis> {
  const apiKey = options?.customApiKey?.trim() || process.env.GROQ_API_KEY?.trim();
  const link = options?.link ?? '';
  const publishedAt = options?.publishedAt;
  const snippet = options?.snippet;

  if (apiKey) {
    try {
      const primary = await callGroq(apiKey, 'llama-3.3-70b-versatile', headline, source, snippet);
      if (primary) {
        return { headline, source, link, publishedAt, ...primary };
      }
      // Fallback to faster/lighter Groq model if 70b hits rate limit
      const secondary = await callGroq(apiKey, 'llama-3.1-8b-instant', headline, source, snippet);
      if (secondary) {
        return { headline, source, link, publishedAt, ...secondary };
      }
    } catch {
      // Fall back to heuristic below
    }
  }

  return analyzeNewsHeuristic(headline, source, snippet, link, publishedAt);
}
