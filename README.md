# Indian Market Analysis

Free live Indian stock-market sentiment, sectoral/FII-DII radar, and AI-powered investing news analysis.

## Pages
- `/` — **Based on Other Markets**: NASDAQ & Dow Jones cues (+ S&P 500, FTSE, DAX, Nikkei, Hang Seng), India VIX (`> 15` volatility vs `< 15` stable), live GIFT Nifty gap signal, Nifty 50 Advances vs Declines breadth, FII/DII cash flow, USD/INR & Brent Crude, US 10Y Yield & DXY, plus 1-month Nifty 50 chart.
- `/news` — **News & AI Impact**: Live scraped investing news from Moneycontrol, Economic Times, Livemint, Times of India, and Groww; affected NSE stocks, how it affects them, future outlook, pros & cons of a position, trend prediction, approximate trend weightage %, predicted % move, custom headline analyzer, and mandatory disclaimer pop-up.
- `/sectors` — **Sectors & FII/DII Radar**: Live NSE sectoral rotation chart (Bank, IT, Auto, Pharma, Metal, Energy, FMCG), 10-day FII vs DII institutional flows, and macro/commodities watch.

## Setup
```bash
npm install
cp .env.example .env.local
# optional: add your free Groq API key from https://console.groq.com/keys to .env.local
# (or paste it directly in the News page UI; heuristic preview works without a key)
npm run dev
```

Open `http://localhost:3000`.

## Free Live Data Sources
- Yahoo Finance chart API (global indices, India indices, India VIX, sector indices, USD/INR, Brent/WTI crude, gold, US 10Y, DXY)
- `giftnifty.org` (live GIFT Nifty futures quote, prev close, RSI, SMAs, with Nifty spot fallback)
- Moneycontrol PriceAPI & Institutional Stats (Nifty 50 Advances/Declines + 10-day FII/DII cash flows, with NSE fallback)
- Economic Times, Livemint, Times of India RSS + Moneycontrol & Groww HTML scraping (live investing news)

## AI Analysis
- Groq `llama-3.3-70b-versatile` (free tier, with `llama-3.1-8b-instant` fallback) plus built-in heuristic fallback when no API key is configured.

> Disclaimer: For informational & educational purposes only. Not SEBI-registered investment advice.
