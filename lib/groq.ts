// Free LLM analysis via Groq (OpenAI-compatible) with deep company, sector & causal heuristic fallback.

export type StockImpact = {
  stock: string;
  ticker: string;
  sector: string;
  catalystType: string;
  whyAffected: string;
  howItAffects: string;
  futureOutlook: string;
  affectedPeers: string[];
  action: 'Buy' | 'Sell' | 'Hold' | 'Watch';
  direction: 'Bullish' | 'Bearish' | 'Neutral';
  trendPrediction: string;
  trendWeightagePct: number;
  predictedMovePct: string;
  predictedMoveNumeric: number;
  confidence: number;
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
  primarySector: string;
  overallImpact: 'Positive' | 'Negative' | 'Mixed' | 'Neutral';
  analysisMode: 'groq-ai' | 'heuristic';
  stocks: StockImpact[];
};

const SYSTEM_PROMPT = `You are a senior Indian equity research analyst. Given a financial news headline (and optional snippet/source), return STRICT JSON only (no markdown, no extra text) matching this TypeScript shape:
{
  "summary": string,                     // 1-2 sentence concise summary of the news
  "primarySector": string,               // primary Indian market sector e.g. "Telecom", "Banking & Finance", "FMCG & Dairy", "IT Services", "Auto & EV", "Pharma & Healthcare", "Oil & Gas", "Capital Goods & Defence", "Broad Market"
  "overallImpact": "Positive"|"Negative"|"Mixed"|"Neutral",
  "stocks": [                            // 1-3 most affected NSE-listed stocks (or sector index if macro)
    {
      "stock": string,                   // exact company or index name
      "ticker": string,                  // NSE ticker e.g. "IDEA", "HDFCBANK", "TCS", "NIFTY50"
      "sector": string,                  // specific NSE sector name
      "catalystType": string,            // e.g. "Brokerage Upgrade", "Margin & Pricing", "Order Win / Capex", "Earnings / Results", "Regulatory / Policy", "Block / Stake Sale", "Macro / Liquidity"
      "whyAffected": string,             // clear 1-2 sentence causal explanation of WHY the company and sector are affected (margins, input cost, ARPU, order book, NIMs, valuation, supply/demand)
      "howItAffects": string,            // direct impact on revenue, profitability, or near-term stock demand
      "futureOutlook": string,           // what the stock and sector peers can do over coming sessions/quarters
      "affectedPeers": string[],         // 2-3 related NSE peer tickers or companies in the same sector
      "action": "Buy"|"Sell"|"Hold"|"Watch",
      "direction": "Bullish"|"Bearish"|"Neutral",
      "trendPrediction": string,
      "trendWeightagePct": number,       // 5-90
      "predictedMovePct": string,        // realistic estimated move e.g. "+1.5% to +3.5%" or "-2.0% to -4.0%"
      "predictedMoveNumeric": number,
      "confidence": number,              // 0-100
      "horizon": string,                 // e.g. "1-5 days", "2-4 weeks"
      "pros": string[],                  // 2 short bullet points
      "cons": string[],                  // 2 short risk bullet points
      "rationale": string
    }
  ]
}
Rules: Always identify the exact company, its sector, and WHY the news affects them. Name real NSE/BSE companies when identifiable. Keep predictedMovePct realistic (-8% to +8% for normal news). Output valid JSON only.`;

type EntityDef = {
  pattern: RegExp;
  stock: string;
  ticker: string;
  sector: string;
  peers: string[];
};

const KNOWN_ENTITIES: EntityDef[] = [
  { pattern: /\bvodafone idea\b|\bvi\b(?=\s+(?:share|stock|upgrade|tariff|capex|debt))/i, stock: 'Vodafone Idea', ticker: 'IDEA', sector: 'Telecom', peers: ['BHARTIARTL', 'INDUSTOWER'] },
  { pattern: /\bairtel\b|bharti/i, stock: 'Bharti Airtel', ticker: 'BHARTIARTL', sector: 'Telecom', peers: ['IDEA', 'INDUSTOWER'] },
  { pattern: /\bindus towers\b/i, stock: 'Indus Towers', ticker: 'INDUSTOWER', sector: 'Telecom Infra', peers: ['BHARTIARTL', 'IDEA'] },
  { pattern: /\bdodla dairy\b/i, stock: 'Dodla Dairy', ticker: 'DODLA', sector: 'FMCG & Dairy', peers: ['HATSUN', 'HERITGFOOD', 'PARAGMILK'] },
  { pattern: /\bitc hotels\b/i, stock: 'ITC Hotels', ticker: 'ITCHOTELS', sector: 'Hospitality', peers: ['INDHOTEL', 'EIHOTEL'] },
  { pattern: /\bitc\b/i, stock: 'ITC Ltd', ticker: 'ITC', sector: 'FMCG', peers: ['HINDUNILVR', 'NESTLEIND', 'BRITANNIA'] },
  { pattern: /\bhindustan unilever\b|\bhul\b/i, stock: 'Hindustan Unilever', ticker: 'HINDUNILVR', sector: 'FMCG', peers: ['ITC', 'DABUR', 'MARICO'] },
  { pattern: /\bvarun beverages\b|\bvbl\b/i, stock: 'Varun Beverages', ticker: 'VBL', sector: 'FMCG & Beverages', peers: ['TATACONSUM', 'UBL'] },
  { pattern: /\bhdfc bank\b|\bhdfc\b/i, stock: 'HDFC Bank', ticker: 'HDFCBANK', sector: 'Private Banking', peers: ['ICICIBANK', 'AXISBANK', 'KOTAKBANK'] },
  { pattern: /\bicici bank\b|\bicici\b/i, stock: 'ICICI Bank', ticker: 'ICICIBANK', sector: 'Private Banking', peers: ['HDFCBANK', 'AXISBANK', 'SBIN'] },
  { pattern: /\baxis bank\b/i, stock: 'Axis Bank', ticker: 'AXISBANK', sector: 'Private Banking', peers: ['ICICIBANK', 'HDFCBANK'] },
  { pattern: /\bkotak\b/i, stock: 'Kotak Mahindra Bank', ticker: 'KOTAKBANK', sector: 'Private Banking', peers: ['HDFCBANK', 'ICICIBANK'] },
  { pattern: /\bsbi\b|state bank/i, stock: 'State Bank of India', ticker: 'SBIN', sector: 'PSU Banking', peers: ['BANKBARODA', 'PNB', 'CANBK'] },
  { pattern: /\bbank of baroda\b/i, stock: 'Bank of Baroda', ticker: 'BANKBARODA', sector: 'PSU Banking', peers: ['SBIN', 'PNB'] },
  { pattern: /\bindusind\b/i, stock: 'IndusInd Bank', ticker: 'INDUSINDBK', sector: 'Private Banking', peers: ['AXISBANK', 'HDFCBANK'] },
  { pattern: /\breliance\b|\bjio\b/i, stock: 'Reliance Industries', ticker: 'RELIANCE', sector: 'Energy, Retail & Telecom', peers: ['BHARTIARTL', 'ONGC', 'DMART'] },
  { pattern: /\btcs\b|tata consultancy/i, stock: 'TCS', ticker: 'TCS', sector: 'IT Services', peers: ['INFY', 'WIPRO', 'HCLTECH'] },
  { pattern: /\binfosys\b/i, stock: 'Infosys', ticker: 'INFY', sector: 'IT Services', peers: ['TCS', 'WIPRO', 'TECHM'] },
  { pattern: /\bwipro\b/i, stock: 'Wipro', ticker: 'WIPRO', sector: 'IT Services', peers: ['TCS', 'INFY', 'TECHM'] },
  { pattern: /\bhcl\s?tech\b/i, stock: 'HCL Technologies', ticker: 'HCLTECH', sector: 'IT Services', peers: ['TCS', 'INFY', 'LTIM'] },
  { pattern: /\btech mahindra\b/i, stock: 'Tech Mahindra', ticker: 'TECHM', sector: 'IT Services', peers: ['INFY', 'WIPRO'] },
  { pattern: /\beternal\b|\bzomato\b/i, stock: 'Eternal (Zomato)', ticker: 'ETERNAL', sector: 'Consumer Tech & Quick Commerce', peers: ['SWIGGY', 'NYKAA'] },
  { pattern: /\bswiggy\b/i, stock: 'Swiggy', ticker: 'SWIGGY', sector: 'Consumer Tech & Quick Commerce', peers: ['ETERNAL', 'NYKAA'] },
  { pattern: /\bpaytm\b|one97/i, stock: 'Paytm (One97)', ticker: 'PAYTM', sector: 'Fintech', peers: ['POLICYBZR', 'JIOFIN'] },
  { pattern: /\bjio financial\b/i, stock: 'Jio Financial Services', ticker: 'JIOFIN', sector: 'NBFC & Fintech', peers: ['BAJFINANCE', 'CHOLAFIN'] },
  { pattern: /\bbajaj finance\b/i, stock: 'Bajaj Finance', ticker: 'BAJFINANCE', sector: 'NBFC', peers: ['BAJAJFINSV', 'CHOLAFIN', 'SHRIRAMFIN'] },
  { pattern: /\btata motors\b/i, stock: 'Tata Motors', ticker: 'TATAMOTORS', sector: 'Auto & EV', peers: ['M&M', 'MARUTI', 'ASHOKLEY'] },
  { pattern: /\bmaruti\b/i, stock: 'Maruti Suzuki', ticker: 'MARUTI', sector: 'Auto & EV', peers: ['M&M', 'TATAMOTORS', 'HYUNDAI'] },
  { pattern: /\bmahindra\b|\bm&m\b/i, stock: 'Mahindra & Mahindra', ticker: 'M&M', sector: 'Auto & EV', peers: ['TATAMOTORS', 'MARUTI'] },
  { pattern: /\bbajaj auto\b/i, stock: 'Bajaj Auto', ticker: 'BAJAJ-AUTO', sector: 'Auto (2W & EV)', peers: ['TVSMOTOR', 'EICHERMOT', 'HEROMOTOCO'] },
  { pattern: /\badani enterprises\b|\badani\b/i, stock: 'Adani Enterprises', ticker: 'ADANIENT', sector: 'Infrastructure & Ports', peers: ['ADANIPORTS', 'ADANIPOWER'] },
  { pattern: /\badani ports\b/i, stock: 'Adani Ports & SEZ', ticker: 'ADANIPORTS', sector: 'Ports & Logistics', peers: ['JSWINFRA', 'CONCOR'] },
  { pattern: /\bl&t\b|larsen/i, stock: 'Larsen & Toubro', ticker: 'LT', sector: 'Infra & Engineering', peers: ['SIEMENS', 'ABB', 'CUMMINSIND'] },
  { pattern: /\bhal\b|hindustan aeronautics/i, stock: 'Hindustan Aeronautics', ticker: 'HAL', sector: 'Aerospace & Defence', peers: ['BEL', 'MAZDOCK', 'COCHINSHIP'] },
  { pattern: /\bbharat electronics\b|\bbel\b/i, stock: 'Bharat Electronics', ticker: 'BEL', sector: 'Aerospace & Defence', peers: ['HAL', 'BHEL'] },
  { pattern: /\bsun pharma\b/i, stock: 'Sun Pharma', ticker: 'SUNPHARMA', sector: 'Pharma & Healthcare', peers: ['CIPLA', 'DRREDDY', 'LUPIN'] },
  { pattern: /\bcipla\b/i, stock: 'Cipla', ticker: 'CIPLA', sector: 'Pharma & Healthcare', peers: ['SUNPHARMA', 'DRREDDY'] },
  { pattern: /\bdr\.?\s*reddy\b/i, stock: "Dr. Reddy's Labs", ticker: 'DRREDDY', sector: 'Pharma & Healthcare', peers: ['SUNPHARMA', 'CIPLA'] },
  { pattern: /\btata steel\b/i, stock: 'Tata Steel', ticker: 'TATASTEEL', sector: 'Metals & Mining', peers: ['JSWSTEEL', 'HINDALCO', 'SAIL'] },
  { pattern: /\bjsw steel\b/i, stock: 'JSW Steel', ticker: 'JSWSTEEL', sector: 'Metals & Mining', peers: ['TATASTEEL', 'JINDALSTEL'] },
  { pattern: /\bhindalco\b/i, stock: 'Hindalco Industries', ticker: 'HINDALCO', sector: 'Metals & Mining', peers: ['VEDL', 'NATIONALUM'] },
  { pattern: /\bvedanta\b/i, stock: 'Vedanta', ticker: 'VEDL', sector: 'Metals & Mining', peers: ['HINDALCO', 'HINDCOPPER'] },
  { pattern: /\bntpc\b/i, stock: 'NTPC', ticker: 'NTPC', sector: 'Power & Utilities', peers: ['POWERGRID', 'TATAPOWER'] },
  { pattern: /\bpower grid\b|\bpowergrid\b/i, stock: 'Power Grid Corp', ticker: 'POWERGRID', sector: 'Power & Utilities', peers: ['NTPC', 'TATAPOWER'] },
  { pattern: /\btata power\b/i, stock: 'Tata Power', ticker: 'TATAPOWER', sector: 'Power & Renewables', peers: ['NTPC', 'JSWENERGY', 'SUZLON'] },
  { pattern: /\bsuzlon\b/i, stock: 'Suzlon Energy', ticker: 'SUZLON', sector: 'Renewable Energy', peers: ['INOXWIND', 'TATAPOWER'] },
  { pattern: /\bongc\b/i, stock: 'ONGC', ticker: 'ONGC', sector: 'Oil & Gas', peers: ['OIL', 'RELIANCE', 'BPCL'] },
  { pattern: /\bioc\b|indian oil/i, stock: 'Indian Oil Corp', ticker: 'IOC', sector: 'Oil & Gas (OMC)', peers: ['BPCL', 'HINDPETRO'] },
  { pattern: /\bbpcl\b|bharat petroleum/i, stock: 'BPCL', ticker: 'BPCL', sector: 'Oil & Gas (OMC)', peers: ['IOC', 'HINDPETRO'] },
  { pattern: /\bindigo\b|interglobe/i, stock: 'InterGlobe Aviation (IndiGo)', ticker: 'INDIGO', sector: 'Aviation & Travel', peers: ['IRCTC', 'INDHOTEL'] },
  { pattern: /\btitan\b/i, stock: 'Titan Company', ticker: 'TITAN', sector: 'Consumer Discretionary', peers: ['KALYANKJIL', 'TRENT'] },
  { pattern: /\btrent\b/i, stock: 'Trent', ticker: 'TRENT', sector: 'Retail', peers: ['DMART', 'TITAN', 'ABFRL'] },
  { pattern: /\bdmart\b|avenue supermarts/i, stock: 'Avenue Supermarts (DMart)', ticker: 'DMART', sector: 'Retail', peers: ['TRENT', 'VMM'] },
  { pattern: /\bdixon\b/i, stock: 'Dixon Technologies', ticker: 'DIXON', sector: 'Electronics Mfg (EMS)', peers: ['AMBER', 'KAYNES'] },
  { pattern: /\bultratech\b/i, stock: 'UltraTech Cement', ticker: 'ULTRACEMCO', sector: 'Cement & Building Materials', peers: ['AMBUJACEM', 'SHREECEM'] },
  { pattern: /\basian paints\b/i, stock: 'Asian Paints', ticker: 'ASIANPAINT', sector: 'Paints & Chemicals', peers: ['BERGEPAINT', 'PIDILITIND'] },
  { pattern: /\bdlf\b/i, stock: 'DLF', ticker: 'DLF', sector: 'Real Estate', peers: ['GODREJPROP', 'LODHA', 'OBEROIRLTY'] },
  { pattern: /\bnifty\b|\bsensex\b|foreign buying|fii|fpi|gdp|fiscal|rbi|inflation|repo/i, stock: 'Nifty 50 / Broad Market', ticker: 'NIFTY50', sector: 'Macro & Benchmark Index', peers: ['BANKNIFTY', 'CNXMIDCAP'] },
  { pattern: /\bipo\b|sebi/i, stock: 'Primary Market / Capital Markets', ticker: 'NIFTYIPO', sector: 'Capital Markets', peers: ['BSE', 'CDSL', 'ANGELONE'] },
];

type SectorRule = {
  pattern: RegExp;
  sector: string;
  peers: string[];
  reasonHint: string;
};

const SECTOR_RULES: SectorRule[] = [
  {
    pattern: /\b(telecom|tariff|arpu|5g|spectrum|subscriber)\b/i,
    sector: 'Telecom',
    peers: ['BHARTIARTL', 'IDEA', 'INDUSTOWER'],
    reasonHint: 'Telecom operator cash flows are highly sensitive to ARPU tariff hikes, subscriber churn, and network capex.',
  },
  {
    pattern: /\b(milk|dairy|fmcg|consumer|beverage|food|soap|rural demand)\b/i,
    sector: 'FMCG & Consumer',
    peers: ['HINDUNILVR', 'ITC', 'DABUR'],
    reasonHint: 'Raw-material procurement costs and pricing power directly drive gross margins and volume growth in FMCG.',
  },
  {
    pattern: /\b(bank|rbi|repo|npa|nim|credit growth|lending|deposit|nbfc|loan)\b/i,
    sector: 'Banking & Finance',
    peers: ['HDFCBANK', 'ICICIBANK', 'SBIN'],
    reasonHint: 'Funding costs, net interest margins (NIMs), and asset-quality trends drive bank earnings and RoA.',
  },
  {
    pattern: /\b(it|software|ai|cloud|outsourcing|deal win|us tech|nasdaq|attrition)\b/i,
    sector: 'IT Services',
    peers: ['TCS', 'INFY', 'HCLTECH'],
    reasonHint: 'US/Europe client IT spend, deal TCV momentum, and USD/INR currency movement govern IT operating margins.',
  },
  {
    pattern: /\b(pharma|usfda|drug|hospital|healthcare|api|generic|biotech)\b/i,
    sector: 'Pharma & Healthcare',
    peers: ['SUNPHARMA', 'CIPLA', 'DRREDDY'],
    reasonHint: 'USFDA plant compliance, specialty drug approvals, and US generic pricing dictate pharma revenue visibility.',
  },
  {
    pattern: /\b(auto|ev|vehicle|car|suv|two-wheeler|tractor|tyre)\b/i,
    sector: 'Auto & EV',
    peers: ['TATAMOTORS', 'M&M', 'MARUTI'],
    reasonHint: 'Monthly wholesale dispatches, commodity input costs, and EV mix shifts shape auto OEM profitability.',
  },
  {
    pattern: /\b(oil|crude|brent|gas|petrol|diesel|refining|omc)\b/i,
    sector: 'Oil & Gas',
    peers: ['RELIANCE', 'ONGC', 'BPCL'],
    reasonHint: 'Brent crude swings directly impact upstream realizations for producers and marketing margins for OMCs.',
  },
  {
    pattern: /\b(steel|metal|aluminium|copper|zinc|mining|coal|iron ore)\b/i,
    sector: 'Metals & Mining',
    peers: ['TATASTEEL', 'JSWSTEEL', 'HINDALCO'],
    reasonHint: 'Global LME/steel realizations, Chinese demand cues, and domestic safeguard duties drive metal spreads.',
  },
  {
    pattern: /\b(defence|aerospace|railway|infra|epc|order|contract|power|solar|renewable|grid)\b/i,
    sector: 'Infra, Power & Defence',
    peers: ['LT', 'HAL', 'NTPC'],
    reasonHint: 'Government capex, order-book-to-bill ratio, and execution timelines anchor multi-year earnings visibility.',
  },
  {
    pattern: /\b(real estate|realty|housing|property|cement|construction)\b/i,
    sector: 'Real Estate & Cement',
    peers: ['DLF', 'GODREJPROP', 'ULTRACEMCO'],
    reasonHint: 'Pre-sales momentum, mortgage rate expectations, and input cost stability drive realty/cement multiples.',
  },
];

function inferSector(text: string): Omit<SectorRule, 'pattern'> {
  for (const rule of SECTOR_RULES) {
    if (rule.pattern.test(text)) return rule;
  }
  return {
    sector: 'Broad Market / Equities',
    peers: ['NIFTY50', 'BANKNIFTY'],
    reasonHint: 'Impacts institutional risk appetite, index valuation multiples, and near-term sector rotation.',
  };
}

const NON_COMPANY_PREFIX =
  /^(Why|How|What|Watch|Stocks|Stock|Market|Markets|Nifty|Sensex|Live|Breaking|Update|Alert|India|Indian|Global|Foreign|Analysts|Brokerages|Nomura|Jefferies|Morgan|Goldman|Citi|This|These|That|Multibagger|Small-?cap|Mid-?cap|Large-?cap|Penny|Top|Best|Major|Key|Big|New|Today)$/i;

function isLikelyCompanyName(candidate: string): boolean {
  const words = candidate.trim().split(/\s+/);
  if (candidate.length < 3 || words.length > 4) return false;
  if (NON_COMPANY_PREFIX.test(words[0])) return false;
  if (/\b(multibagger|small-?cap|mid-?cap|large-?cap|stock|stocks|shares|market)\b/i.test(candidate)) {
    return false;
  }
  return true;
}

function extractHeadlineCompany(headline: string): { stock: string; ticker: string } | null {
  // Pattern 1: "... stock/shares <Company Name> jumps/rallies/surges..."
  const afterStockMatch = headline.match(
    /\b(?:stock|shares)\s+([A-Z][A-Za-z0-9.&'\-]+(?:\s+[A-Z][A-Za-z0-9.&'\-]+){0,3})\s+(?:jumps|surges|rallies|falls|drops|slumps|hits|gains|climbs|tumbles|declines|wins|bags|posts|reports)\b/
  );
  if (afterStockMatch && isLikelyCompanyName(afterStockMatch[1])) {
    const candidate = afterStockMatch[1].trim();
    return {
      stock: candidate,
      ticker: candidate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    };
  }

  // Pattern 2: "Company Name: ..." (e.g. "Vodafone Idea: Nomura upgrades...")
  const colonMatch = headline.match(/^([A-Z][A-Za-z0-9.&'\- ]{2,34}):\s/);
  if (colonMatch && isLikelyCompanyName(colonMatch[1])) {
    const candidate = colonMatch[1].trim();
    return {
      stock: candidate,
      ticker: candidate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    };
  }

  // Pattern 3: "<Company> banks on / shares / stock / Q1-Q4 / surges / falls / wins / plans..."
  const verbMatch = headline.match(
    /^([A-Z][A-Za-z0-9.&'\-]+(?:\s+[A-Z][A-Za-z0-9.&'\-]+){0,3})\s+(?:banks on|shares|stock|q[1-4]|fy\d|surges|jumps|rallies|falls|drops|slumps|wins|bags|raises|plans|launches|posts|reports|expects|sees|cuts|hikes|acquires|merges|signs)\b/i
  );
  if (verbMatch && isLikelyCompanyName(verbMatch[1])) {
    const candidate = verbMatch[1].trim();
    return {
      stock: candidate,
      ticker: candidate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    };
  }

  // Pattern 4: "... upgrades/downgrades <Company> ..."
  const brokMatch = headline.match(
    /(?:upgrades|downgrades|initiates|reiterates|maintains\s+buy\s+on|buys|sells)\s+([A-Z][A-Za-z0-9.&'\-]+(?:\s+[A-Z][A-Za-z0-9.&'\-]+){0,2})/
  );
  if (brokMatch && isLikelyCompanyName(brokMatch[1])) {
    const candidate = brokMatch[1].trim();
    return {
      stock: candidate,
      ticker: candidate.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    };
  }

  return null;
}

function classifyCatalyst(text: string): {
  type: string;
  whyTemplate: (company: string, sector: string, hint: string) => string;
} {
  if (/\b(upgrade|upgrades|target price|target raised|overweight|outperform)\b|initiates.*buy/i.test(text)) {
    return {
      type: 'Brokerage Upgrade',
      whyTemplate: (c, s, h) =>
        `Institutional brokerage upgrades signal improving earnings visibility and potential re-rating triggers for ${c} in the ${s} space. ${h}`,
    };
  }
  if (/\b(downgrade|downgrades|target cut|underperform|underweight|reduce)\b/i.test(text)) {
    return {
      type: 'Brokerage Downgrade',
      whyTemplate: (c, s, h) =>
        `Brokerage downgrades flag valuation stretch or earnings risk for ${c}, prompting institutional de-rating across ${s} peers. ${h}`,
    };
  }
  if (/\b(margin|margins|price hike|price hikes|input cost|inflation moderat\w*|procurement|ebitda)\b/i.test(text)) {
    return {
      type: 'Margin & Pricing',
      whyTemplate: (c, s, h) =>
        `Input-cost moderation combined with pricing power expands gross and EBITDA margins directly into ${c}'s bottom line (${s}). ${h}`,
    };
  }
  if (/\b(order win|orders|contract|capex|expansion|project|tender|awarded|bags)\b/i.test(text)) {
    return {
      type: 'Order Win / Capex',
      whyTemplate: (c, s, h) =>
        `New order wins or capex expansion strengthen ${c}'s revenue backlog and asset utilization within ${s}. ${h}`,
    };
  }
  if (/\b(offload|stake sale|block deal|qip|fundraise|debt raise|dilution)\b/i.test(text)) {
    return {
      type: 'Capital / Stake Activity',
      whyTemplate: (c, s, h) =>
        `Equity supply (block/stake sales) affects short-term float absorption, whereas debt/equity raises bolster ${c}'s balance-sheet runway in ${s}. ${h}`,
    };
  }
  if (/\b(profit|revenue|q[1-4]|earnings|results|sales volume|dispatches)\b/i.test(text)) {
    return {
      type: 'Earnings & Operating Data',
      whyTemplate: (c, s, h) =>
        `Quarterly financial or operational numbers reset street EPS estimates and relative valuation for ${c} and ${s} peers. ${h}`,
    };
  }
  if (/\b(sebi|rbi|usfda|penalty|probe|tariff|gst|policy|regulation|approval)\b/i.test(text)) {
    return {
      type: 'Regulatory / Policy',
      whyTemplate: (c, s, h) =>
        `Policy, regulatory, or compliance rulings change operating economics, approval timelines, or compliance costs for ${c} across ${s}. ${h}`,
    };
  }
  if (/\b(acquire|acquisition|merger|demerger|joint venture|buyout)\b/i.test(text)) {
    return {
      type: 'M&A / Restructuring',
      whyTemplate: (c, s, h) =>
        `Strategic M&A or corporate restructuring alters ${c}'s market share, synergies, and capital allocation profile in ${s}. ${h}`,
    };
  }
  if (/\b(upper circuit|lower circuit|heavy volumes|rallies|jumps|surges|ytd returns|52-week)\b/i.test(text)) {
    return {
      type: 'Momentum & Volume',
      whyTemplate: (c, s, h) =>
        `Sharp price momentum and elevated trading volumes indicate active institutional or retail accumulation/distribution in ${c} within ${s}. ${h}`,
    };
  }
  return {
    type: 'Sector & Market Catalyst',
    whyTemplate: (c, s, h) =>
      `This development shifts sentiment, institutional positioning, and near-term demand/cost expectations for ${c} (${s}). ${h}`,
  };
}

export function analyzeNewsHeuristic(
  headline: string,
  source: string,
  snippet?: string,
  link = '',
  publishedAt?: string
): NewsAnalysis {
  const text = `${headline} ${snippet ?? ''}`.trim();
  const bullWords =
    /(buy|surge|rally|reclaim|overtake|jump|gain|growth|beat|profit|order|win|upgrade|approval|bull|high|expand|rebound|restore|moderates|inflow|foreign buying|tariff hike|debt raise|up \d)/i;
  const bearWords =
    /(sell|exit|offload|stake sale|drop|fall|slump|deficit|loss|downgrade|penalty|probe|crash|weak|risk|cut|slow|down \d|subscriber loss)/i;
  const isBull = bullWords.test(text);
  const isBear = bearWords.test(text);

  let direction: 'Bullish' | 'Bearish' | 'Neutral' = 'Neutral';
  let overallImpact: 'Positive' | 'Negative' | 'Mixed' | 'Neutral' = 'Neutral';
  let action: 'Buy' | 'Sell' | 'Hold' | 'Watch' = 'Watch';

  if (isBull && !isBear) {
    direction = 'Bullish';
    overallImpact = 'Positive';
    action = /buy|upgrade|order|reclaim|rebound|beat/i.test(text) ? 'Buy' : 'Watch';
  } else if (isBear && !isBull) {
    direction = 'Bearish';
    overallImpact = 'Negative';
    action = /offload|exit|downgrade|loss|penalty/i.test(text) ? 'Sell' : 'Watch';
  } else if (isBull && isBear) {
    // Headlines like "upgrade on capex which may arrest subscriber loss" -> check primary catalyst
    if (/upgrade|buy|rebound|restore/i.test(headline)) {
      direction = 'Bullish';
      overallImpact = 'Positive';
      action = 'Buy';
    } else {
      direction = 'Neutral';
      overallImpact = 'Mixed';
      action = 'Hold';
    }
  }

  const sectorRule = inferSector(text);
  const matched = KNOWN_ENTITIES.filter((e) => e.pattern.test(text)).slice(0, 2);
  let targets: { stock: string; ticker: string; sector: string; peers: string[] }[];

  if (matched.length > 0) {
    targets = matched.map((m) => ({
      stock: m.stock,
      ticker: m.ticker,
      sector: m.sector,
      peers: m.peers,
    }));
  } else {
    const extracted = extractHeadlineCompany(headline);
    if (extracted) {
      targets = [
        {
          stock: extracted.stock,
          ticker: extracted.ticker,
          sector: sectorRule.sector,
          peers: sectorRule.peers,
        },
      ];
    } else {
      targets = [
        {
          stock:
            sectorRule.sector === 'Broad Market / Equities'
              ? 'Broader Indian Equities'
              : `${sectorRule.sector} Leaders`,
          ticker: sectorRule.peers[0] ?? 'NIFTY50',
          sector: sectorRule.sector,
          peers: sectorRule.peers,
        },
      ];
    }
  }

  const catalyst = classifyCatalyst(text);
  const isStakeSale = /offload|stake sale|sells/i.test(text);
  const isMacro = /gdp|fiscal|rbi|nifty|sensex|ipo/i.test(text);

  const stocks: StockImpact[] = targets.map((t) => {
    const moveMag = isMacro ? 1.5 : isStakeSale ? 3.0 : direction === 'Neutral' ? 1.3 : 2.6;
    const signedMove = direction === 'Bearish' ? -moveMag : direction === 'Bullish' ? moveMag : 0;
    const predictedMovePct =
      direction === 'Bullish'
        ? `+${(moveMag - 0.8).toFixed(1)}% to +${(moveMag + 1.4).toFixed(1)}%`
        : direction === 'Bearish'
          ? `-${(moveMag - 0.8).toFixed(1)}% to -${(moveMag + 1.4).toFixed(1)}%`
          : `-${moveMag.toFixed(1)}% to +${moveMag.toFixed(1)}%`;

    const weightage =
      catalyst.type === 'Brokerage Upgrade' || catalyst.type === 'Earnings & Operating Data'
        ? 60
        : isStakeSale
          ? 55
          : isMacro
            ? 35
            : direction === 'Neutral'
              ? 25
              : 48;

    return {
      stock: t.stock,
      ticker: t.ticker,
      sector: t.sector,
      catalystType: catalyst.type,
      whyAffected: catalyst.whyTemplate(t.stock, t.sector, sectorRule.reasonHint),
      howItAffects: isStakeSale
        ? `Large block/stake supply creates immediate overhang on ${t.stock} price discovery until institutional buyers absorb the float.`
        : direction === 'Bullish'
          ? `Constructive ${catalyst.type.toLowerCase()} catalyst strengthens earnings/margin expectations and buying interest in ${t.stock}.`
          : direction === 'Bearish'
            ? `Negative ${catalyst.type.toLowerCase()} trigger raises near-term margin or valuation pressure on ${t.stock}.`
            : `Developing ${t.sector} catalyst; traders await volume and price confirmation before committing directionally.`,
      futureOutlook:
        direction === 'Bullish'
          ? `Follow-through upside is possible over 1–2 weeks if ${t.sector} peers and broader Nifty sentiment stay supportive.`
          : direction === 'Bearish'
            ? `Likely to stay under near-term pressure until institutional absorption or earnings stabilization emerges.`
            : `Expect range-bound consolidation while the market weighs execution risks and sector cues.`,
      affectedPeers: t.peers,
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
      confidence: direction === 'Neutral' ? 48 : 66,
      horizon: isMacro ? '1-2 weeks' : '2-5 trading days',
      pros:
        direction === 'Bullish'
          ? [
              `Clear ${catalyst.type.toLowerCase()} driver for ${t.stock} (${t.sector})`,
              `Potential sympathy momentum across ${t.peers.slice(0, 2).join(', ')}`,
            ]
          : direction === 'Bearish'
            ? [
                'Defines clear risk trigger to trim exposure or hedge',
                'Post-event overhang resolution can offer lower re-entry later',
              ]
            : [
                'Avoids whipsaw risk until directional breakout confirms',
                `Can track sector peers (${t.peers.slice(0, 2).join(', ')}) for relative strength`,
              ],
      cons:
        direction === 'Bullish'
          ? [
              'Gap-up moves can attract intraday profit booking',
              'Execution or raw-material volatility can cap upside — verify with Groq AI or filings',
            ]
          : direction === 'Bearish'
            ? [
                'Sharp short-covering bounces possible on institutional buying',
                'Check key technical supports and delivery volumes before acting',
              ]
            : [
                'Headline lacks quantified guidance on EPS/margin impact',
                'Heuristic mode — add free Groq API key for deep multi-factor LLM reasoning',
              ],
      rationale: `${headline.slice(0, 120)}${headline.length > 120 ? '…' : ''}`,
    };
  });

  return {
    headline,
    source,
    link,
    publishedAt,
    summary: snippet && snippet.length > 25 ? snippet : headline,
    primarySector: targets[0]?.sector ?? sectorRule.sector,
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
        sector: s.sector || parsed.primarySector || 'Broad Market',
        catalystType: s.catalystType || 'Market Catalyst',
        whyAffected: s.whyAffected || s.howItAffects || s.rationale || '',
        howItAffects: s.howItAffects || s.rationale || '',
        futureOutlook: s.futureOutlook || '',
        affectedPeers: Array.isArray(s.affectedPeers) ? s.affectedPeers : [],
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
    primarySector: parsed.primarySector ?? stocks[0]?.sector ?? 'Broad Market',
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
