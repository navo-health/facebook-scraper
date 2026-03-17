import { Page } from 'playwright';

export interface ExtractedPost {
  post_id: string;
  content: string | null;
  permalink: string;
  timestamp: string | null;
  imageUrls: string[];
  authorName: string | null;
  feedIndex: number;
}

/**
 * Extracts posts from a Facebook group's Discussion feed.
 *
 * Facebook's Discussion view structure:
 *   div[role="feed"]
 *     div  (feed item = a post with its top comments)
 *       div[dir="auto"]          ← post text (NOT inside role="article")
 *       img[src*="scontent"]     ← post images (NOT inside role="article")
 *       div[role="article"]      ← these are COMMENTS, not posts
 *         a[href*="/posts/?comment_id="]  ← comment links (contain post_id in path)
 *
 * The post's own permalink is NOT rendered as a link. We extract the post_id
 * from comment links (which embed the parent post_id in their URL path).
 */
export async function extractPosts(page: Page, groupId: string): Promise<ExtractedPost[]> {
  const posts = await page.evaluate((gId) => {
    const results: {
      post_id: string;
      content: string | null;
      permalink: string;
      timestamp: string | null;
      imageUrls: string[];
      authorName: string | null;
      feedIndex: number;
    }[] = [];
    let postIndex = 0;

    const feed = document.querySelector('div[role="feed"]');
    if (!feed) return results;

    const seenPostIds = new Set<string>();
    const children = feed.children;

    for (let i = 0; i < children.length; i++) {
      const item = children[i] as HTMLElement;
      if (!item) continue;

      // --- Step 1: Find post_id ---
      // Primary: extract from links containing /posts/ or /permalink/ (often comment links)
      // Fallback: look for share buttons, hidden inputs, or data attributes
      let postId: string | null = null;

      const allLinks = item.querySelectorAll('a[href]');
      for (const link of allLinks) {
        const href = (link as HTMLAnchorElement).href;
        if (!href) continue;

        const match = href.match(/\/groups\/[^/]+\/(?:posts|permalink)\/(\d+)/);
        if (match) {
          postId = match[1]!;
          break;
        }
      }

      // Fallback: look for post_id in share dialog links, action menus, or aria-labels
      if (!postId) {
        for (const link of allLinks) {
          const href = (link as HTMLAnchorElement).href;
          if (!href) continue;
          // Match story_fbid, fbid, or id params in URLs
          const fbidMatch = href.match(/[?&](?:story_fbid|fbid|id)=(\d+)/);
          if (fbidMatch) {
            postId = fbidMatch[1]!;
            break;
          }
          // Match /permalink/ with pfbid-style IDs
          const pfbMatch = href.match(/\/(?:permalink|posts)\/(pfbid[a-zA-Z0-9]+)/);
          if (pfbMatch) {
            postId = pfbMatch[1]!;
            break;
          }
        }
      }

      // Last resort: generate a stable ID from content hash if we have content
      if (!postId) {
        // Check if this item has any meaningful content first
        const hasText = item.querySelectorAll('div[dir="auto"]');
        let hasPostContent = false;
        for (const el of hasText) {
          if (el.closest('div[role="article"]')) continue;
          const text = el.textContent?.trim();
          if (text && text.length > 10) { hasPostContent = true; break; }
        }
        const hasPostImage = !!Array.from(item.querySelectorAll('img[src*="scontent"]'))
          .find(img => !img.closest('div[role="article"]') && !img.closest('a[href*="/user/"]'));

        if (hasPostContent || hasPostImage) {
          // Generate a hash from the first text block + group
          const firstText = Array.from(hasText)
            .filter(el => !el.closest('div[role="article"]'))
            .map(el => el.textContent?.trim())
            .find(t => t && t.length > 5) || '';
          // Simple hash
          let hash = 0;
          const hashInput = gId + firstText.substring(0, 100);
          for (let j = 0; j < hashInput.length; j++) {
            hash = ((hash << 5) - hash) + hashInput.charCodeAt(j);
            hash |= 0;
          }
          postId = 'gen_' + Math.abs(hash).toString(36);
        }
      }

      if (!postId) continue;

      // Skip duplicates
      if (seenPostIds.has(postId)) continue;
      seenPostIds.add(postId);

      // Construct a clean permalink
      const permalink = postId.startsWith('gen_')
        ? `https://www.facebook.com/groups/${gId}/`
        : `https://www.facebook.com/groups/${gId}/posts/${postId}/`;

      // --- Step 2: Extract post text ---
      // Get div[dir="auto"] text blocks that are NOT inside div[role="article"] (comments)
      let content: string | null = null;
      const textBlocks: string[] = [];
      const dirAutoEls = item.querySelectorAll('div[dir="auto"]');

      for (const el of dirAutoEls) {
        // Skip if inside a comment (div[role="article"])
        if (el.closest('div[role="article"]')) continue;

        const text = el.textContent?.trim();
        if (!text || text.length < 2) continue;

        // Skip common UI strings
        const lowerText = text.toLowerCase();
        if (['like', 'reply', 'share', 'comment', 'see more', 'see less',
             'write a comment', 'most relevant', 'all comments',
             'newest', 'oldest'].includes(lowerText)) continue;

        // Skip if it's just a number (reaction count, comment count)
        if (/^\d+$/.test(text)) continue;

        // Skip "X comments" or "X shares" patterns
        if (/^\d+\s+(comments?|shares?|likes?)$/i.test(text)) continue;

        textBlocks.push(text);
      }

      if (textBlocks.length > 0) {
        // Use the longest text block as post content
        // (short blocks are often poster name, group name, etc.)
        content = textBlocks.reduce((a, b) => a.length >= b.length ? a : b);
      }

      // --- Step 3: Extract images ---
      const imageUrls: string[] = [];
      const seenUrls = new Set<string>();
      const imageEls = item.querySelectorAll('img[src*="scontent"]');

      for (const img of imageEls) {
        // Skip images inside comments
        if (img.closest('div[role="article"]')) continue;

        const src = (img as HTMLImageElement).src;
        if (!src || seenUrls.has(src)) continue;

        // Skip tiny images (profile pics, icons, emojis)
        const imgEl = img as HTMLImageElement;
        const width = imgEl.naturalWidth || parseInt(imgEl.getAttribute('width') || '0');
        const height = imgEl.naturalHeight || parseInt(imgEl.getAttribute('height') || '0');
        if ((width > 0 && width < 80) || (height > 0 && height < 80)) continue;

        // Skip profile picture images (inside a link to user profile)
        const parentLink = img.closest('a[href*="/user/"]');
        if (parentLink) continue;

        seenUrls.add(src);
        imageUrls.push(src);
      }

      // --- Step 4: Extract author name ---
      let authorName: string | null = null;
      const headings = item.querySelectorAll('h2, h3, h4, strong, [role="heading"]');
      for (const h of headings) {
        if (h.closest('div[role="article"]')) continue;
        const text = h.textContent?.trim();
        if (text && text.length > 1 && text.length < 60) {
          // Skip group name (it typically contains "Follow" or matches the group)
          if (text.includes('· Follow') || text.includes('Verified account')) {
            // Clean up: "Michael Dayao" from "Michael Dayao  · Follow" etc.
            authorName = text.replace(/\s*(·|Verified account|Follow).*$/g, '').trim();
          } else {
            authorName = text;
          }
          break;
        }
      }

      // Skip feed items with no content AND no images (probably notifications)
      if (!content && imageUrls.length === 0) continue;

      results.push({
        post_id: postId,
        content,
        permalink,
        timestamp: null, // Facebook renders timestamps as individual char spans; use scraped_at instead
        imageUrls,
        authorName,
        feedIndex: postIndex++,
      });
    }

    return results;
  }, groupId);

  return posts;
}
