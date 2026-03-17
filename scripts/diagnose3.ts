import { chromium } from 'playwright';

async function diagnose() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0]!;
  const pages = context.pages();

  const page = pages.find(p => p.url().includes('facebook.com/groups/'));
  if (!page) { console.log('No group page found'); process.exit(1); }

  console.log(`Analyzing: ${page.url()}\n`);

  const info = await page.evaluate(() => {
    const results: string[] = [];
    const feed = document.querySelector('div[role="feed"]');
    if (!feed) { return 'No feed found'; }

    const children = feed.children;
    results.push(`Feed has ${children.length} direct children\n`);

    for (let i = 0; i < Math.min(children.length, 5); i++) {
      const child = children[i]! as HTMLElement;
      results.push(`=== Feed Item ${i} ===`);

      // Get ALL text blocks at the top level (not inside comments/articles)
      const allText = child.querySelectorAll('div[dir="auto"]');
      const postTexts: string[] = [];
      const commentTexts: string[] = [];

      for (const t of allText) {
        const text = t.textContent?.trim();
        if (!text) continue;
        const inArticle = t.closest('div[role="article"]');
        if (inArticle) {
          commentTexts.push(text.substring(0, 80));
        } else {
          postTexts.push(text.substring(0, 80));
        }
      }

      results.push(`  Post-level text blocks (${postTexts.length}):`);
      postTexts.forEach(t => results.push(`    "${t}"`));
      results.push(`  Comment-level text blocks (${commentTexts.length}):`);
      commentTexts.forEach(t => results.push(`    "${t}"`));

      // Get links NOT inside articles
      const allLinks = child.querySelectorAll('a[href]');
      const postLinks: string[] = [];
      for (const link of allLinks) {
        const href = (link as HTMLAnchorElement).href;
        const inArticle = link.closest('div[role="article"]');
        if (inArticle) continue;
        if (href.includes('/posts/') || href.includes('/permalink/')) {
          postLinks.push(href.substring(0, 120));
        }
      }
      results.push(`  Post-level post/permalink links (${postLinks.length}):`);
      postLinks.forEach(l => results.push(`    ${l}`));

      // Check for any links at all at post level (not in comments)
      const allPostLevelLinks: {href: string, text: string}[] = [];
      for (const link of allLinks) {
        if (link.closest('div[role="article"]')) continue;
        const href = (link as HTMLAnchorElement).href;
        const text = link.textContent?.trim() || '';
        if (href.includes('/groups/') && text.length < 50) {
          allPostLevelLinks.push({href: href.substring(0, 120), text: text.substring(0, 40)});
        }
      }
      results.push(`  All group links at post level (${allPostLevelLinks.length}):`);
      allPostLevelLinks.slice(0, 8).forEach(l => results.push(`    "${l.text}" -> ${l.href}`));

      // Images NOT inside articles
      const imgs = child.querySelectorAll('img[src*="scontent"]');
      let postImgs = 0;
      for (const img of imgs) {
        if (!img.closest('div[role="article"]')) postImgs++;
      }
      results.push(`  Post-level images: ${postImgs}`);

      // Check for timestamp-like elements at post level
      const abbrs = child.querySelectorAll('abbr');
      for (const abbr of abbrs) {
        if (abbr.closest('div[role="article"]')) continue;
        results.push(`  ABBR: "${abbr.textContent}" data-utime="${abbr.getAttribute('data-utime')}"`);
      }

      // Any aria-label or accessible name on the feed item
      const ariaLabel = child.getAttribute('aria-label');
      if (ariaLabel) results.push(`  aria-label: "${ariaLabel}"`);

      results.push('');
    }

    return results.join('\n');
  });

  console.log(info);
  process.exit(0);
}

diagnose().catch(console.error);
