import { Page, BrowserContext } from 'playwright';
import { GroupConfig, config } from '../config.js';
import { extractPosts } from './extractor.js';
import { insertPost, postExists, updatePostPosition } from '../db/database.js';
import { queueImageDownloads } from '../images/downloader.js';
import { postBus } from '../events.js';
import { randomDelay } from '../utils.js';

export class GroupPoller {
  private page: Page | null = null;
  private running = false;
  private lastPollTime: Date | null = null;

  constructor(
    private group: GroupConfig,
    private context: BrowserContext,
  ) {}

  get groupId(): string {
    return this.group.id;
  }

  get groupName(): string {
    return this.group.name;
  }

  get lastPoll(): Date | null {
    return this.lastPollTime;
  }

  async start(): Promise<void> {
    this.running = true;
    this.page = await this.context.newPage();
    console.log(`[${this.group.name}] Poller started for group: ${this.group.id}`);

    // Initial navigation
    await this.navigateToGroup();

    // Begin poll loop
    while (this.running) {
      try {
        await this.pollCycle();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[${this.group.name}] Poll cycle error: ${msg}`);
      }

      if (!this.running) break;

      // Random wait before next cycle (45-75s)
      const waitMs = 45000 + Math.random() * 30000;
      console.log(`[${this.group.name}] Next poll in ${(waitMs / 1000).toFixed(0)}s`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, waitMs);
        // Allow cleanup to break the wait
        const check = setInterval(() => {
          if (!this.running) {
            clearTimeout(timer);
            clearInterval(check);
            resolve();
          }
        }, 1000);
      });
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.page) {
      try {
        await this.page.close();
      } catch {
        // Page may already be closed
      }
      this.page = null;
    }
    console.log(`[${this.group.name}] Poller stopped.`);
  }

  private async navigateToGroup(): Promise<void> {
    if (!this.page) return;

    const url = `https://www.facebook.com/groups/${this.group.id}?sorting_setting=CHRONOLOGICAL`;
    console.log(`[${this.group.name}] Navigating to ${url}`);

    await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await this.page.waitForSelector('div[role="feed"]', { timeout: 15000 }).catch(() => {
      console.log(`[${this.group.name}] No feed found on initial load, page may need login`);
    });

    // Random initial wait to simulate human behavior
    await randomDelay(2000, 5000);
  }

  private async pollCycle(): Promise<void> {
    if (!this.page) return;

    console.log(`[${this.group.name}] Starting poll cycle...`);

    // Occasional idle cycle (~10% chance) to simulate human absence
    if (Math.random() < 0.1) {
      console.log(`[${this.group.name}] Idle cycle (skipping extraction)`);
      this.lastPollTime = new Date();
      return;
    }

    // Scroll to top to see newest posts
    await this.page.evaluate(() => window.scrollTo(0, 0));
    await randomDelay(1500, 3000);

    // Reload to get fresh content
    try {
      await this.page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
      await this.page.waitForSelector('div[role="feed"]', { timeout: 15000 });
    } catch {
      console.log(`[${this.group.name}] Reload timeout, re-navigating...`);
      await this.navigateToGroup();
    }

    await randomDelay(2000, 4000);

    // Scroll down to load more posts
    // Facebook lazy-loads ~2-3 items per scroll. Scale scroll count based on desired posts.
    const targetPosts = config.postsPerGroup;
    const scrollCount = Math.ceil(targetPosts / 2) + Math.floor(Math.random() * 3);
    let prevFeedCount = 0;

    for (let i = 0; i < scrollCount; i++) {
      const scrollDistance = 800 + Math.floor(Math.random() * 600);
      await this.page.evaluate((dist) => window.scrollBy(0, dist), scrollDistance);

      // Wait for new content to render (not just a blind delay)
      await randomDelay(1500, 3000);

      // Check if new feed items appeared; if not, wait a bit more
      const feedCount = await this.page.evaluate(() => {
        const feed = document.querySelector('div[role="feed"]');
        return feed ? feed.children.length : 0;
      });

      if (feedCount === prevFeedCount && i > 2) {
        // No new items loaded — wait extra for lazy load
        await randomDelay(2000, 4000);
      }
      prevFeedCount = feedCount;
    }

    // Scroll back to top
    await this.page.evaluate(() => window.scrollTo(0, 0));
    await randomDelay(1000, 2000);

    // Extract posts
    const extracted = await extractPosts(this.page, this.group.id);
    console.log(`[${this.group.name}] Extracted ${extracted.length} posts from DOM`);

    let newCount = 0;
    for (const post of extracted) {
      const exists = postExists(post.post_id);

      if (exists) {
        // Update feed_position and last_seen_at for existing posts every cycle
        updatePostPosition(post.post_id, post.feedIndex);
        continue;
      }

      const wasInserted = insertPost({
        post_id: post.post_id,
        group_id: this.group.id,
        group_name: this.group.name,
        content: post.content,
        permalink: post.permalink,
        timestamp: post.timestamp,
        image_count: post.imageUrls.length,
        feed_position: post.feedIndex,
      });

      if (wasInserted) {
        newCount++;

        // Queue image downloads
        if (post.imageUrls.length > 0) {
          queueImageDownloads(post.post_id, post.imageUrls);
        }

        // Emit event for SSE
        postBus.emit('new-post', {
          post_id: post.post_id,
          group_id: this.group.id,
          group_name: this.group.name,
          content: post.content,
          permalink: post.permalink,
          timestamp: post.timestamp,
          scraped_at: new Date().toISOString(),
          image_count: post.imageUrls.length,
          feed_position: post.feedIndex,
          images: post.imageUrls.map((url, i) => ({
            original_url: url,
            local_path: `/images/${post.post_id}_${i}.jpg`,
          })),
        });
      }
    }

    this.lastPollTime = new Date();
    if (newCount > 0) {
      console.log(`[${this.group.name}] Found ${newCount} new posts`);
    }
  }
}
