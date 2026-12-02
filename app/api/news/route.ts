import { NextRequest, NextResponse } from 'next/server';
import { fetchNews } from '@/lib/news';
import { analyzeNews } from '@/lib/groq';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const customApiKey = req.headers.get('x-groq-key') || undefined;
    const groqConfigured = Boolean(customApiKey?.trim() || process.env.GROQ_API_KEY?.trim());

    const { items, errors, sourcesOk } = await fetchNews(22);

    const analyzed = await Promise.all(
      items.slice(0, 18).map((it) =>
        analyzeNews(it.title, it.source, {
          snippet: it.snippet,
          link: it.link,
          publishedAt: it.publishedAt,
          customApiKey,
        })
      )
    );

    return NextResponse.json(
      {
        items: analyzed,
        errors,
        sourcesOk,
        groqConfigured,
        updatedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        items: [],
        errors: [(err as Error).message || 'Failed to load news'],
        sourcesOk: [],
        groqConfigured: false,
        updatedAt: new Date().toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const headline = String(body?.headline ?? '').trim();
    const snippet = body?.snippet ? String(body.snippet).trim() : undefined;
    const customApiKey = req.headers.get('x-groq-key') || undefined;

    if (!headline || headline.length < 8) {
      return NextResponse.json(
        { error: 'Please enter a news headline (at least 8 characters).' },
        { status: 400 }
      );
    }

    const analysis = await analyzeNews(headline, 'Custom Input', {
      snippet,
      customApiKey,
    });

    return NextResponse.json({ item: analysis }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}
