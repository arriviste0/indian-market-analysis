'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { marketPhase } from '@/lib/market-hours';

const NAV_ITEMS = [
  { href: '/', label: 'Other Markets' },
  { href: '/news', label: 'News & AI' },
  { href: '/sectors', label: 'Sectors & FII/DII' },
];

export function Navbar() {
  const pathname = usePathname();
  const [phase, setPhase] = React.useState<{ phase: string; label: string; ist: string } | null>(
    null
  );

  React.useEffect(() => {
    const update = () => setPhase(marketPhase());
    update();
    const id = setInterval(update, 30000);
    return () => clearInterval(id);
  }, []);

  const dotColor =
    phase?.phase === 'open'
      ? 'bg-[#178A58] animate-pulse'
      : phase?.phase === 'pre-open'
        ? 'bg-[#D99B26] animate-pulse'
        : 'bg-[#8A837C]';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E2DC] bg-white/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <svg
              viewBox="0 0 28 28"
              className="h-7 w-7 text-[#1A1412] transition-transform group-hover:scale-105"
              fill="none"
            >
              <path
                d="M14 2.5L24.5 8.5V19.5L14 25.5L3.5 19.5V8.5L14 2.5Z"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M14 2.5V14M14 14L24.5 8.5M14 14L3.5 8.5M14 14V25.5"
                stroke="currentColor"
                strokeWidth="1.7"
              />
            </svg>
            <span className="text-lg font-extrabold tracking-tight text-[#1A1412]">
              marketpulse
            </span>
          </Link>

          {/* Center Navigation */}
          <div className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    active
                      ? 'bg-[#EFE9FC] text-[#5B1FD6] font-semibold'
                      : 'text-[#4B4540] hover:bg-[#F7F5F2] hover:text-[#1A1412]'
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>

          {/* Right Status + CTA */}
          <div className="hidden sm:flex items-center gap-2">
            {phase && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DEDAD3] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1412] tabular">
                <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                <span>{phase.label}</span>
                <span className="text-[#7A736D]">• {phase.ist}</span>
              </span>
            )}
            <Link href={pathname === '/news' ? '/' : '/news'} className="btn-dark">
              {pathname === '/news' ? 'Market Cues' : 'AI News Desk'}
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
