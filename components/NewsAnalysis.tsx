'use client';

import React from 'react';
import {
  AlertTriangle,
  ExternalLink,
  KeyRound,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  X,
} from 'lucide-react';
import type { NewsAnalysis as NewsAnalysisItem } from '@/lib/groq';
import { SignalBadge } from './SignalBadge';

type NewsResponse = {
  items: NewsAnalysisItem[];
  errors: string[];
  sourcesOk: string[];
  groqConfigured: boolean;
  updatedAt: string;
};

const STORAGE_KEY_GROQ = 'ima_groq_api_key';
const STORAGE_KEY_DISCLAIMER = 'ima_news_disclaimer_accepted';

export function NewsAnalysisPage() {
  const [items, setItems] = React.useState<NewsAnalysisItem[]>([]);
  const [sourcesOk, setSourcesOk] = React.useState<string[]>([]);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [groqConfigured, setGroqConfigured] = React.useState(false);
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const [selectedSource, setSelectedSource] = React.useState<string>('All');
  const [selectedSector, setSelectedSector] = React.useState<string>('All');
  const [selectedImpact, setSelectedImpact] = React.useState<string>('All');
  const [query, setQuery] = React.useState('');

  const [customHeadline, setCustomHeadline] = React.useState('');
  const [customSnippet, setCustomSnippet] = React.useState('');
  const [analyzingCustom, setAnalyzingCustom] = React.useState(false);
  const [customError, setCustomError] = React.useState<string | null>(null);

  const [showDisclaimer, setShowDisclaimer] = React.useState(false);
  const [showKeyModal, setShowKeyModal] = React.useState(false);
  const [groqKeyInput, setGroqKeyInput] = React.useState('');

  React.useEffect(() => {
    try {
      const ack = sessionStorage.getItem(STORAGE_KEY_DISCLAIMER);
      if (!ack) setShowDisclaimer(true);
      const savedKey = localStorage.getItem(STORAGE_KEY_GROQ) ?? '';
      if (savedKey) setGroqKeyInput(savedKey);
    } catch {
      setShowDisclaimer(true);
    }
  }, []);

  const fetchFeed = React.useCallback(async (isManual = false, overrideKey?: string) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      let key = overrideKey;
      if (key === undefined) {
        try {
          key = localStorage.getItem(STORAGE_KEY_GROQ) ?? '';
        } catch {
          key = '';
        }
      }
      const headers: HeadersInit = {};
      if (key) headers['x-groq-key'] = key;

      const res = await fetch('/api/news', { headers, cache: 'no-store' });
      const data: NewsResponse = await res.json();
      setItems(data.items ?? []);
      setSourcesOk(data.sourcesOk ?? []);
      setErrors(data.errors ?? []);
      setGroqConfigured(Boolean(data.groqConfigured));
      setUpdatedAt(data.updatedAt ?? null);
    } catch (e) {
      setErrors([`Failed to load news: ${(e as Error).message}`]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    fetchFeed(false);
  }, [fetchFeed]);

  function acceptDisclaimer() {
    try {
      sessionStorage.setItem(STORAGE_KEY_DISCLAIMER, '1');
    } catch {
      // ignore
    }
    setShowDisclaimer(false);
  }

  function saveGroqKey(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = groqKeyInput.trim();
    try {
      if (trimmed) localStorage.setItem(STORAGE_KEY_GROQ, trimmed);
      else localStorage.removeItem(STORAGE_KEY_GROQ);
    } catch {
      // ignore
    }
    setShowKeyModal(false);
    fetchFeed(true, trimmed);
  }

  async function handleCustomAnalyze(e: React.FormEvent) {
    e.preventDefault();
    if (customHeadline.trim().length < 8) {
      setCustomError('Please enter a headline of at least 8 characters.');
      return;
    }
    setCustomError(null);
    setAnalyzingCustom(true);
    try {
      let savedKey = '';
      try {
        savedKey = localStorage.getItem(STORAGE_KEY_GROQ) ?? '';
      } catch {
        savedKey = '';
      }
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (savedKey) headers['x-groq-key'] = savedKey;

      const res = await fetch('/api/news', {
        method: 'POST',
        headers,
        body: JSON.stringify({ headline: customHeadline.trim(), snippet: customSnippet.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.item) {
        setItems((prev) => [json.item, ...prev]);
        setCustomHeadline('');
        setCustomSnippet('');
        setSelectedSource('All');
        setSelectedSector('All');
        setSelectedImpact('All');
      }
    } catch (err) {
      setCustomError((err as Error).message || 'Failed to analyze headline');
    } finally {
      setAnalyzingCustom(false);
    }
  }

  const allSources = React.useMemo(() => {
    const set = new Set<string>(['All']);
    items.forEach((it) => set.add(it.source));
    return Array.from(set);
  }, [items]);

  const allSectors = React.useMemo(() => {
    const set = new Set<string>(['All']);
    items.forEach((it) => {
      if (it.primarySector) set.add(it.primarySector);
    });
    return Array.from(set);
  }, [items]);

  const stats = React.useMemo(() => {
    const pos = items.filter((i) => i.overallImpact === 'Positive').length;
    const neg = items.filter((i) => i.overallImpact === 'Negative').length;
    return { total: items.length, pos, neg };
  }, [items]);

  const filteredItems = React.useMemo(() => {
    return items.filter((it) => {
      if (selectedSource !== 'All' && it.source !== selectedSource) return false;
      if (selectedSector !== 'All' && it.primarySector !== selectedSector) return false;
      if (selectedImpact !== 'All' && it.overallImpact !== selectedImpact) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${it.headline} ${it.summary} ${it.primarySector ?? ''} ${it.stocks
          .map((s) => `${s.stock} ${s.ticker} ${s.sector ?? ''} ${s.whyAffected ?? ''} ${(s.affectedPeers ?? []).join(' ')}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedSource, selectedSector, selectedImpact, query]);

  return (
    <section className="space-y-6">
      {/* Disclaimer Pop-up Modal */}
      {showDisclaimer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1412]/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="disclaimer-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-[0_24px_60px_rgba(26,20,18,0.18)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E7] border border-[#F3D9B1]">
                  <AlertTriangle className="h-5 w-5 text-[#B86E14]" />
                </span>
                <div>
                  <h2 id="disclaimer-title" className="text-lg font-extrabold text-[#1A1412]">
                    Market Prediction &amp; AI Disclaimer
                  </h2>
                  <p className="text-xs text-[#6E6863]">
                    Please review before viewing stock impact projections
                  </p>
                </div>
              </div>
              <button
                onClick={acceptDisclaimer}
                aria-label="Close disclaimer"
                className="rounded-lg p-1.5 text-[#6E6863] hover:bg-[#F3F0EB] hover:text-[#1A1412]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#E5E2DC] bg-[#FAF9F7] p-4 text-xs text-[#4B4540] leading-relaxed">
              <p>
                <strong>1. Not Investment Advice:</strong> All stock impacts, Buy/Sell/Hold stances,
                trend predictions, trend weightages, and predicted percentage moves are{' '}
                <span className="text-[#5B1FD6] font-semibold">
                  experimental AI / algorithmic estimates
                </span>{' '}
                for educational and informational purposes only.
              </p>
              <p>
                <strong>2. Probabilistic Projections:</strong> News headlines are only one driver of
                price action. Actual returns can differ sharply due to earnings, liquidity, global
                shocks, or institutional flows.
              </p>
              <p>
                <strong>3. Do Your Own Research:</strong> We are not a SEBI-registered investment
                advisor. Verify official NSE/BSE filings and consult a qualified financial advisor
                before trading.
              </p>
            </div>

            <div className="flex justify-end">
              <button onClick={acceptDisclaimer} className="btn-primary px-5 py-2.5">
                I Understand &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Groq Key Modal */}
      {showKeyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1412]/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveGroqKey}
            className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#5B1FD6]" />
                <h2 className="text-base font-bold text-[#1A1412]">Configure Free Groq API Key</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="rounded-lg p-1 text-[#6E6863] hover:bg-[#F3F0EB] hover:text-[#1A1412]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#554F4B] leading-relaxed">
              Get a free API key from{' '}
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5B1FD6] font-semibold underline"
              >
                console.groq.com/keys
              </a>{' '}
              (Llama 3.3 70B free tier). Save it here for this browser or add{' '}
              <code className="rounded bg-[#F3F0EB] px-1 py-0.5 text-[#1A1412]">
                GROQ_API_KEY=...
              </code>{' '}
              in <code className="rounded bg-[#F3F0EB] px-1 py-0.5 text-[#1A1412]">.env.local</code>.
            </p>
            <input
              type="password"
              value={groqKeyInput}
              onChange={(e) => setGroqKeyInput(e.target.value)}
              placeholder="gsk_..."
              className="w-full rounded-lg border border-[#DEDAD3] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1A1412] focus:border-[#5B1FD6] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowKeyModal(false)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save &amp; Re-Analyze
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Editorial Header + Custom Analyzer */}
      <div className="card space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFE9FC] text-[#5B1FD6]">
                <Newspaper className="h-4 w-4" />
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1412]">
                Live Investing News &amp; Stock Impact
              </h1>
              <span
                className={`badge ${
                  groqConfigured
                    ? 'bg-[#E8F6EF] text-[#146C43] border border-[#BDE5CF]'
                    : 'bg-[#EFE9FC] text-[#5B1FD6] border border-[#DED2FA]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {groqConfigured ? 'Groq AI (Llama 3.3 70B)' : 'Heuristic Preview Mode'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#554F4B]">
              Fresh market news from Livemint, Economic Times, Business Standard, Moneycontrol &amp; Market Wire — mapped to affected companies, sectors, why they are impacted &amp; projected % move.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowDisclaimer(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F3D9B1] bg-[#FDF4E7] px-3 py-2 text-xs font-semibold text-[#9C5C0E] hover:bg-[#FBEAD2] transition-colors"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Disclaimer
            </button>
            <button onClick={() => setShowKeyModal(true)} className="btn-outline">
              <KeyRound className="h-3.5 w-3.5 text-[#5B1FD6]" />
              {groqConfigured ? 'Groq Key' : 'Add Free Groq Key'}
            </button>
            <button
              onClick={() => fetchFeed(true)}
              disabled={refreshing}
              className="btn-dark"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh News
            </button>
          </div>
        </div>

        {/* Custom Headline Analyzer (Miter input + violet CTA bar) */}
        <form
          onSubmit={handleCustomAnalyze}
          className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F7] p-4 space-y-2.5"
        >
          <div className="text-xs font-bold text-[#1A1412] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#5B1FD6]" />
            Analyze Any Custom News Headline or Market Rumor
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customHeadline}
              onChange={(e) => setCustomHeadline(e.target.value)}
              placeholder="Paste headline e.g. RBI keeps repo rate unchanged, signals stance for PSU banks..."
              className="flex-1 rounded-lg border border-[#DEDAD3] bg-white px-3.5 py-2.5 text-xs text-[#1A1412] placeholder:text-[#8A837C] focus:border-[#5B1FD6] focus:outline-none"
            />
            <input
              type="text"
              value={customSnippet}
              onChange={(e) => setCustomSnippet(e.target.value)}
              placeholder="Optional context..."
              className="sm:w-56 rounded-lg border border-[#DEDAD3] bg-white px-3.5 py-2.5 text-xs text-[#1A1412] placeholder:text-[#8A837C] focus:border-[#5B1FD6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={analyzingCustom}
              className="btn-primary px-5 py-2.5 shrink-0"
            >
              {analyzingCustom ? 'Analyzing…' : 'Predict Impact'}
            </button>
          </div>
          {customError && <div className="text-xs text-[#C6361C]">{customError}</div>}
        </form>

        {/* Source & Sector Filters & Search */}
        <div className="space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {allSources.map((src) => (
                <button
                  key={src}
                  onClick={() => setSelectedSource(src)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                    selectedSource === src
                      ? 'bg-[#1D1614] text-white'
                      : 'bg-[#F3F0EB] text-[#554F4B] hover:bg-[#E7E3DC] hover:text-[#1A1412]'
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A837C]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter company, sector, ticker..."
                className="w-full rounded-lg border border-[#DEDAD3] bg-white pl-8 pr-3 py-1.5 text-xs text-[#1A1412] placeholder:text-[#8A837C] focus:border-[#5B1FD6] focus:outline-none"
              />
            </div>
          </div>

          {allSectors.length > 2 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#6E6863] mr-1">Sector:</span>
              {allSectors.map((sec) => (
                <button
                  key={sec}
                  onClick={() => setSelectedSector(sec)}
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-all border ${
                    selectedSector === sec
                      ? 'border-[#5B1FD6] bg-[#EFE9FC] text-[#5B1FD6]'
                      : 'border-[#E5E2DC] bg-white text-[#554F4B] hover:bg-[#FAF9F7]'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>
          )}
        </div>

        {sourcesOk.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A736D]">
            <span>Active feeds: {sourcesOk.join(' • ')}</span>
            {updatedAt && (
              <span className="tabular">
                Updated {new Date(updatedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hairline KPI Strip */}
      {!loading && (
        <div className="rounded-xl border border-[#E5E2DC] bg-white overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC]">
            <button
              onClick={() => setSelectedImpact('All')}
              className={`p-4 text-left transition-colors hover:bg-[#FAF9F7] ${
                selectedImpact === 'All' ? 'bg-[#FAF9F7]' : ''
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6863]">
                Analyzed Stories
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#1A1412] tabular">{stats.total}</div>
            </button>
            <button
              onClick={() => setSelectedImpact(selectedImpact === 'Positive' ? 'All' : 'Positive')}
              className={`p-4 text-left transition-colors hover:bg-[#F3FBF7] ${
                selectedImpact === 'Positive' ? 'bg-[#E8F6EF]/60' : ''
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#146C43]">
                Positive Catalysts
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#146C43] tabular">{stats.pos}</div>
            </button>
            <button
              onClick={() => setSelectedImpact(selectedImpact === 'Negative' ? 'All' : 'Negative')}
              className={`p-4 text-left transition-colors hover:bg-[#FEF6F4] ${
                selectedImpact === 'Negative' ? 'bg-[#FDECE8]/60' : ''
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C6361C]">
                Negative Catalysts
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#C6361C] tabular">{stats.neg}</div>
            </button>
            <div className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6863]">
                Live Portals
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#5B1FD6] tabular">
                {sourcesOk.length}
              </div>
            </div>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="rounded-xl border border-[#E5E2DC] bg-white px-4 py-2.5 text-xs text-[#6E6863]">
          Feed notices: {errors.join(' | ')}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="card animate-pulse h-80" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="card text-center py-14 text-sm text-[#6E6863]">
          No matching investing news found. Try clearing your filter or refreshing.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredItems.map((it, idx) => {
            const impactSignal =
              it.overallImpact === 'Positive'
                ? 'bullish'
                : it.overallImpact === 'Negative'
                  ? 'bearish'
                  : 'neutral';

            return (
              <article
                key={`${it.headline}-${idx}`}
                className="card-interactive flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#F3F0EB] border border-[#E5E2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#1A1412]">
                        {it.source}
                      </span>
                      <SignalBadge signal={impactSignal} label={it.overallImpact} />
                      {it.primarySector && (
                        <span className="rounded-md bg-[#EFE9FC] border border-[#DED2FA] px-2 py-0.5 text-[10px] font-semibold text-[#5B1FD6]">
                          {it.primarySector}
                        </span>
                      )}
                      <span className="text-[10px] rounded-md bg-[#FAF9F7] border border-[#E5E2DC] px-2 py-0.5 font-medium text-[#6E6863]">
                        {it.analysisMode === 'groq-ai' ? 'Groq AI' : 'Analyst Engine'}
                      </span>
                    </div>
                    {it.publishedAt && (
                      <span className="text-[11px] font-medium text-[#146C43] tabular">{it.publishedAt}</span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-base font-extrabold text-[#1A1412] leading-snug">
                      {it.headline}
                    </h2>
                    {it.summary && it.summary !== it.headline && (
                      <p className="mt-1.5 text-xs text-[#554F4B] leading-relaxed">{it.summary}</p>
                    )}
                  </div>

                  <div className="space-y-3">
                    {it.stocks.map((s, si) => {
                      const dirSignal =
                        s.direction === 'Bullish'
                          ? 'bullish'
                          : s.direction === 'Bearish'
                            ? 'bearish'
                            : 'neutral';
                      const moveColor =
                        s.predictedMoveNumeric > 0
                          ? 'text-[#146C43] bg-[#E8F6EF] border-[#BDE5CF]'
                          : s.predictedMoveNumeric < 0
                            ? 'text-[#C6361C] bg-[#FDECE8] border-[#F8C8BE]'
                            : 'text-[#1A1412] bg-[#F3F0EB] border-[#DFDBD4]';

                      return (
                        <div
                          key={si}
                          className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F7] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-extrabold text-[#1A1412]">{s.stock}</span>
                              {s.ticker && (
                                <span className="rounded bg-[#EFE9FC] border border-[#DED2FA] px-2 py-0.5 text-[10px] font-mono font-bold text-[#5B1FD6]">
                                  NSE: {s.ticker}
                                </span>
                              )}
                              {s.sector && (
                                <span className="rounded bg-white border border-[#E5E2DC] px-2 py-0.5 text-[10px] font-semibold text-[#4B4540]">
                                  Sector: {s.sector}
                                </span>
                              )}
                              {s.catalystType && (
                                <span className="rounded bg-[#FDF4E7] border border-[#F3D9B1] px-2 py-0.5 text-[10px] font-semibold text-[#8F5B24]">
                                  {s.catalystType}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  s.action === 'Buy'
                                    ? 'bg-[#178A58] text-white'
                                    : s.action === 'Sell'
                                      ? 'bg-[#DC4426] text-white'
                                      : 'bg-[#1D1614] text-white'
                                }`}
                              >
                                {s.action}
                              </span>
                              <SignalBadge signal={dirSignal} label={s.direction} />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center tabular">
                            <div className={`rounded-lg border px-2 py-2 ${moveColor}`}>
                              <div className="text-[10px] uppercase tracking-wider opacity-80 font-semibold">
                                Predicted Move
                              </div>
                              <div className="text-xs font-extrabold mt-0.5">{s.predictedMovePct}</div>
                            </div>
                            <div className="rounded-lg border border-[#E5E2DC] bg-white px-2 py-2">
                              <div className="text-[10px] uppercase tracking-wider text-[#7A736D] font-semibold">
                                Trend Call
                              </div>
                              <div
                                className="text-xs font-bold text-[#1A1412] mt-0.5 truncate"
                                title={s.trendPrediction}
                              >
                                {s.trendPrediction}
                              </div>
                            </div>
                            <div className="rounded-lg border border-[#E5E2DC] bg-white px-2 py-2">
                              <div className="text-[10px] uppercase tracking-wider text-[#7A736D] font-semibold">
                                Horizon ({s.confidence}%)
                              </div>
                              <div className="text-xs font-bold text-[#1A1412] mt-0.5">
                                {s.horizon}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-lg bg-white px-3 py-2 border border-[#E5E2DC]">
                            <div className="flex justify-between text-[11px] mb-1 tabular">
                              <span className="text-[#554F4B] font-semibold">
                                Approx. Weightage in Trend
                              </span>
                              <span className="font-bold text-[#5B1FD6]">
                                {s.trendWeightagePct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
                              <div
                                className="h-full rounded-full bg-[#5B1FD6]"
                                style={{ width: `${s.trendWeightagePct}%` }}
                              />
                            </div>
                          </div>

                          <div className="space-y-2 text-xs leading-relaxed">
                            {s.whyAffected && (
                              <div className="rounded-lg border border-[#DED2FA] bg-white p-2.5 text-[#3B3531]">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5B1FD6] mb-0.5">
                                  Why Company &amp; Sector Are Affected
                                </div>
                                <p>{s.whyAffected}</p>
                              </div>
                            )}
                            <p className="text-[#4B4540]">
                              <strong className="text-[#1A1412]">Stock Impact:</strong>{' '}
                              {s.howItAffects}
                            </p>
                            {s.futureOutlook && (
                              <p className="text-[#554F4B] flex items-start gap-1.5">
                                <TrendingUp className="h-3.5 w-3.5 text-[#5B1FD6] shrink-0 mt-0.5" />
                                <span>
                                  <strong className="text-[#1A1412]">Future outlook:</strong>{' '}
                                  {s.futureOutlook}
                                </span>
                              </p>
                            )}
                            {s.affectedPeers && s.affectedPeers.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6863]">
                                  Sector Peers to Watch:
                                </span>
                                {s.affectedPeers.map((peer) => (
                                  <span
                                    key={peer}
                                    className="rounded border border-[#E5E2DC] bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#1A1412]"
                                  >
                                    {peer}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                            <div className="rounded-lg bg-[#F3FBF7] border border-[#BDE5CF] p-3">
                              <div className="flex items-center gap-1.5 font-bold text-[#146C43] mb-1.5">
                                <ThumbsUp className="h-3.5 w-3.5" /> Pros of Position
                              </div>
                              <ul className="list-disc pl-4 space-y-1 text-[#3D4A43] text-[11px] leading-snug">
                                {s.pros.map((p, pi) => (
                                  <li key={pi}>{p}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded-lg bg-[#FEF6F4] border border-[#F8C8BE] p-3">
                              <div className="flex items-center gap-1.5 font-bold text-[#C6361C] mb-1.5">
                                <ThumbsDown className="h-3.5 w-3.5" /> Cons / Risks
                              </div>
                              <ul className="list-disc pl-4 space-y-1 text-[#5A3E39] text-[11px] leading-snug">
                                {s.cons.map((c, ci) => (
                                  <li key={ci}>{c}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {it.link && (
                  <div className="pt-2.5 border-t border-[#ECE9E2] flex items-center justify-between">
                    <a
                      href={it.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B1FD6] hover:underline"
                    >
                      Read full source article
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-[#F3D9B1] bg-[#FDF4E7] p-4 text-xs text-[#6B4A1B]">
        <strong>Disclaimer:</strong> News sentiment, trend weightages, and predicted percentage moves
        are AI/heuristic estimates for educational research only. They do not constitute
        SEBI-registered investment advice.
      </div>
    </section>
  );
}
