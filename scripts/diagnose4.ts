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
    if (!feed) return 'No feed found';

    // Focus on feed item 3 (which had post content "do WHAT with the daan??")
    const children = feed.children;

    for (let i = 1; i < Math.min(children.length, 6); i++) {
      const child = children[i]! as HTMLElement;
      results.push(`=== Feed Item ${i} ===`);

      // Look for ANY time-related elements at post level
      // Check all <a> tags with short text that could be timestamps
      const allLinks = child.querySelectorAll('a');
      const timeishLinks: string[] = [];
      for (const link of allLinks) {
        if (link.closest('div[role="article"]')) continue;
        const text = link.textContent?.trim() || '';
        const href = (link as HTMLAnchorElement).href || '';
        const ariaLabel = link.getAttribute('aria-label') || '';
        // Time patterns: "2h", "3d", "Just now", "March 5", "Yesterday", timestamps
        if (text && text.length < 30 && /\d|ago|just|now|hour|min|day|week|month|yesterday/i.test(text)) {
          timeishLinks.push(`"${text}" href="${href.substring(0, 80)}" aria="${ariaLabel}"`);
        }
        if (ariaLabel && /\d/.test(ariaLabel) && ariaLabel.length < 50) {
          timeishLinks.push(`aria-label: "${ariaLabel}" text="${text}" href="${href.substring(0, 80)}"`);
        }
      }
      results.push(`  Time-ish links (${timeishLinks.length}):`);
      timeishLinks.forEach(l => results.push(`    ${l}`));

      // Check all <span> elements for timestamps at post level
      const spans = child.querySelectorAll('span');
      const timeSpans: string[] = [];
      for (const span of spans) {
        if (span.closest('div[role="article"]')) continue;
        const text = span.textContent?.trim() || '';
        if (text && text.length > 0 && text.length < 20 && /^\d|just|now|ago|hour|min|day|week|month|yesterday/i.test(text)) {
          // Check if this span is not inside another span that we already counted
          if (!span.querySelector('span')) {
            timeSpans.push(`"${text}"`);
          }
        }
      }
      // Deduplicate
      const uniqueTimeSpans = [...new Set(timeSpans)];
      results.push(`  Time-ish spans (${uniqueTimeSpans.length}):`);
      uniqueTimeSpans.forEach(s => results.push(`    ${s}`));

      // Look for use-time elements, time tags, or data-timestamp
      const timeEls = child.querySelectorAll('time, [data-timestamp], [datetime]');
      results.push(`  <time> / data-timestamp elements: ${timeEls.length}`);

      // Check for aria-label containing time on the feed item itself or close children
      const ariaOnItem = child.getAttribute('aria-label');
      if (ariaOnItem) results.push(`  Item aria-label: "${ariaOnItem}"`);

      // Check for heading or strong elements (might contain poster name)
      const headings = child.querySelectorAll('h2, h3, h4, strong, [role="heading"]');
      const postHeadings: string[] = [];
      for (const h of headings) {
        if (h.closest('div[role="article"]')) continue;
        const text = h.textContent?.trim();
        if (text && text.length < 60) postHeadings.push(`"${text}"`);
      }
      results.push(`  Headings/strong (${postHeadings.length}):`);
      postHeadings.slice(0, 3).forEach(h => results.push(`    ${h}`));

      // Look for video elements
      const videos = child.querySelectorAll('video');
      let postVideos = 0;
      for (const v of videos) {
        if (!v.closest('div[role="article"]')) postVideos++;
      }
      if (postVideos > 0) results.push(`  Videos: ${postVideos}`);

      results.push('');
    }

    return results.join('\n');
  });

  console.log(info);
  process.exit(0);
}

diagnose().catch(console.error);
