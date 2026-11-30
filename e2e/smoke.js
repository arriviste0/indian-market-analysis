// Smoke test: verify all pages render expected headings.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:3000';

async function run() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });

  const sentimentTitle = await page.textContent('h2');
  if (!sentimentTitle?.includes('Global Market Cues')) {
    throw new Error('Other Markets page failed to load');
  }

  await page.click('text=News & AI Impact');
  await page.waitForLoadState('networkidle');
  const newsTitle = await page.textContent('h1');
  if (!newsTitle?.includes('News')) throw new Error('News page failed to load');

  await page.click('text=Sectors & FII/DII');
  await page.waitForLoadState('networkidle');
  const sectorsTitle = await page.textContent('h1');
  if (!sectorsTitle?.includes('Sectors')) throw new Error('Sectors page failed to load');

  console.log('✓ E2E smoke tests passed');
  await browser.close();
}

run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
