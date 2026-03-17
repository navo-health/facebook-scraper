import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { insertImage } from '../db/database.js';

const MAX_CONCURRENT = 3;
let activeDownloads = 0;
const queue: { postId: string; url: string; index: number }[] = [];

export function queueImageDownloads(postId: string, urls: string[]): void {
  for (let i = 0; i < urls.length; i++) {
    queue.push({ postId, url: urls[i]!, index: i });
  }
  processQueue();
}

async function processQueue(): Promise<void> {
  while (queue.length > 0 && activeDownloads < MAX_CONCURRENT) {
    const item = queue.shift();
    if (!item) break;

    activeDownloads++;
    downloadImage(item.postId, item.url, item.index)
      .catch(err => {
        console.error(`Failed to download image for post ${item.postId}:`, err);
      })
      .finally(() => {
        activeDownloads--;
        processQueue();
      });
  }
}

async function downloadImage(postId: string, url: string, index: number): Promise<void> {
  // Ensure image directory exists
  if (!fs.existsSync(config.imageDir)) {
    fs.mkdirSync(config.imageDir, { recursive: true });
  }

  const filename = `${postId}_${index}.jpg`;
  const filepath = path.join(config.imageDir, filename);

  // Skip if already downloaded
  if (fs.existsSync(filepath)) return;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} downloading ${url}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filepath, buffer);

    // Record in database
    insertImage({
      post_id: postId,
      original_url: url,
      local_path: `/images/${filename}`,
    });

    console.log(`Downloaded image: ${filename}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Image download failed (${filename}): ${msg}`);
  }
}
