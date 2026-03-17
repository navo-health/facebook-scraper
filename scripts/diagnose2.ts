import { chromium } from 'playwright';

async function diagnose() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0]!;
  const pages = context.pages();

  // Find first group page
  const page = pages.find(p => p.url().includes('facebook.com/groups/'));
  if (!page) { console.log('No group page found'); process.exit(1); }

  console.log(`Analyzing: ${page.url()}\n`);

  const info = await page.evaluate(() => {
    const results: string[] = [];

    // 1. Check if there's a role="feed" container
    const feeds = document.querySelectorAll('div[role="feed"]');
    results.push(`=== Feed containers (role="feed"): ${feeds.length} ===`);
    for (const feed of feeds) {
      const children = feed.children;
      results.push(`  Feed with ${children.length} direct children`);
      for (let i = 0; i < Math.min(children.length, 5); i++) {
        const child = children[i]!;
        const role = child.getAttribute('role') || '(none)';
        const ariaLabel = child.getAttribute('aria-label') || '(none)';
        const tagName = child.tagName;
        const classCount = child.classList.length;

        // Check what's inside each child
        const innerArticles = child.querySelectorAll('div[role="article"]');
        const innerLinks = child.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"]');
        const innerImages = child.querySelectorAll('img[src*="scontent"]');
        const innerText = child.querySelectorAll('div[dir="auto"]');

        results.push(`  Child ${i}: <${tagName}> role="${role}" aria-label="${ariaLabel}" classes=${classCount}`);
        results.push(`    articles:${innerArticles.length} links:${innerLinks.length} images:${innerImages.length} textBlocks:${innerText.length}`);

        // Show first link href
        if (innerLinks.length > 0) {
          results.push(`    first link: ${(innerLinks[0] as HTMLAnchorElement).href.substring(0, 120)}`);
        }
      }
    }

    // 2. Check for role="main" content
    const mainEl = document.querySelector('div[role="main"]');
    if (mainEl) {
      results.push(`\n=== Main content area ===`);
      const mainArticles = mainEl.querySelectorAll('div[role="article"]');
      results.push(`  Articles in main: ${mainArticles.length}`);

      // Check for any large content blocks that could be posts
      const largeDivs = mainEl.querySelectorAll(':scope > div > div > div');
      results.push(`  Deeply nested divs: ${largeDivs.length}`);
    }

    // 3. Look for potential post containers using other patterns
    // Facebook may use data attributes for posts
    const dataContents = document.querySelectorAll('[data-pagelet*="FeedUnit"], [data-pagelet*="GroupFeed"]');
    results.push(`\n=== Data-pagelet feed units: ${dataContents.length} ===`);
    for (let i = 0; i < Math.min(dataContents.length, 3); i++) {
      const el = dataContents[i]!;
      const pagelet = el.getAttribute('data-pagelet');
      const innerText = el.querySelectorAll('div[dir="auto"]');
      const innerLinks = el.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"]');
      results.push(`  Pagelet: "${pagelet}" textBlocks:${innerText.length} links:${innerLinks.length}`);
    }

    // 4. Try finding elements with specific FB structure patterns
    // Look for links that go to posts WITHOUT comment_id
    const allPostLinks = document.querySelectorAll('a[href*="/groups/"][href*="/posts/"], a[href*="/groups/"][href*="/permalink/"]');
    const cleanLinks: string[] = [];
    const commentLinks: string[] = [];
    for (const link of allPostLinks) {
      const href = (link as HTMLAnchorElement).href;
      if (href.includes('comment_id')) {
        commentLinks.push(href.substring(0, 100));
      } else {
        cleanLinks.push(href.substring(0, 100));
      }
    }
    results.push(`\n=== All post/permalink links ===`);
    results.push(`  Clean links (no comment_id): ${cleanLinks.length}`);
    cleanLinks.slice(0, 5).forEach(l => results.push(`    ${l}`));
    results.push(`  Comment links (has comment_id): ${commentLinks.length}`);
    commentLinks.slice(0, 3).forEach(l => results.push(`    ${l}`));

    // 5. Check page tabs/navigation
    const tabs = document.querySelectorAll('a[role="tab"], div[role="tab"]');
    results.push(`\n=== Tabs: ${tabs.length} ===`);
    for (const tab of tabs) {
      results.push(`  Tab: "${tab.textContent?.trim()}" href="${(tab as HTMLAnchorElement).href?.substring(0, 80) || '(none)'}"`);
    }

    // 6. Check current "selected" tab or active view
    const selectedTab = document.querySelector('[role="tab"][aria-selected="true"]');
    if (selectedTab) {
      results.push(`\n=== Selected tab: "${selectedTab.textContent?.trim()}" ===`);
    }

    return results.join('\n');
  });

  console.log(info);
  process.exit(0);
}

diagnose().catch(console.error);
