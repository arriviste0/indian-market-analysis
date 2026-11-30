import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'marketpulse — Indian Market Analysis & AI News Desk',
  description:
    'Live Indian stock market analysis based on global cues, India VIX, GIFT Nifty, breadth, FII/DII flows, and AI news impact.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${mono.variable}`}>
      <body className="font-sans">
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-7">{children}</main>
          <footer className="hatch-bg border-t border-[#E5E2DC] bg-white/80">
            <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 py-5 text-xs text-[#6E6863]">
              <span className="font-semibold text-[#1A1412]">marketpulse • Indian Equity Desk</span>
              <span>
                Free live data via Yahoo Finance, GIFT Nifty, Moneycontrol &amp; financial RSS. For
                informational purposes only — not SEBI-registered investment advice.
              </span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
