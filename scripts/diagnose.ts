import { chromium } from 'playwright';

async function diagnose() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0]!;
  const pages = context.pages();

  console.log(`Found ${pages.length} pages`);

  for (const page of pages) {
    const url = page.url();
    if (!url.includes('facebook.com/groups/')) continue;

    console.log(`\n=== Analyzing: ${url} ===\n`);

    const diagnostics = await page.evaluate(() => {
      const articles = document.querySelectorAll('div[role="article"]');
      const results: string[] = [];

      let count = 0;
      for (const article of articles) {
        if (count >= 3) break; // Only inspect first 3

        const isNested = !!article.parentElement?.closest('div[role="article"]');
        const ariaLabel = article.getAttribute('aria-label') || '(none)';

        results.push(`\n--- Article ${count + 1} (nested: ${isNested}, aria-label: "${ariaLabel}") ---`);

        // List ALL <a> tags with href containing "groups" or "posts" or "permalink"
        const allLinks = article.querySelectorAll('a[href]');
        const relevantLinks: string[] = [];
        for (const link of allLinks) {
          const href = (link as HTMLAnchorElement).href;
          if (href.includes('/groups/') || href.includes('/posts/') || href.includes('/permalink/')) {
            // Check if this link is inside a nested article
            const linkInNestedArticle = link.closest('div[role="article"]') !== article;
            relevantLinks.push(`  LINK (in-nested: ${linkInNestedArticle}): ${href.substring(0, 150)}`);
          }
        }
        results.push(`  Found ${relevantLinks.length} relevant links:`);
        relevantLinks.slice(0, 10).forEach(l => results.push(l));

        // List all dir="auto" text blocks (first 5)
        const textEls = article.querySelectorAll('div[dir="auto"]');
        const texts: string[] = [];
        for (const el of textEls) {
          const inNested = el.closest('div[role="article"]') !== article;
          const text = el.textContent?.trim()?.substring(0, 80) || '';
          if (text) texts.push(`  TEXT (in-nested: ${inNested}): "${text}"`);
        }
        results.push(`  Found ${texts.length} text blocks:`);
        texts.slice(0, 8).forEach(t => results.push(t));

        // List images
        const imgs = article.querySelectorAll('img[src*="scontent"]');
        results.push(`  Found ${imgs.length} scontent images`);

        count++;
      }

      results.unshift(`Total articles found: ${articles.length}`);
      return results.join('\n');
    });

    console.log(diagnostics);
  }

  process.exit(0);
}

diagnose().catch(console.error);
