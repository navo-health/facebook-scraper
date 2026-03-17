// Centralized CSS selectors for Facebook group scraping.
// Update these when Facebook changes its DOM structure.

export const SELECTORS = {
  // Each post in the feed is an ARIA article
  postArticle: 'div[role="article"]',

  // The feed container (posts are direct descendants)
  feedContainer: 'div[role="feed"]',

  // Permalink anchors containing post IDs
  // These match both post links AND comment links — filtering happens in extractor
  permalink: [
    'a[href*="/groups/"][href*="/permalink/"]',
    'a[href*="/groups/"][href*="/posts/"]',
  ],

  // Post text content — try multiple selectors
  postText: [
    'div[data-ad-preview="message"]',
    'div[dir="auto"]',
  ],

  // Images within a post (fbcdn-hosted)
  postImage: 'img[src*="scontent"]',

  // Timestamp: the post header link that contains the time
  // Facebook puts timestamp text inside an <a> that links to the post
  timestamp: [
    'abbr[data-utime]',
    'span[id] > span > a[role="link"]',
  ],
} as const;
