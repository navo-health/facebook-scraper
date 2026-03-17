# FB Group Aggregator

A dashboard that consolidates posts from multiple private Facebook groups into a single live feed. Uses a human-in-the-loop Chrome session (Chrome DevTools Protocol) to access groups you're already logged into -- no API keys or tokens needed.

## How It Works

### Architecture

```
Chrome (logged into FB)
    ^
    |  CDP (port 9222)
    v
Node.js Scraper ──> SQLite DB ──> Fastify API ──> Browser Dashboard
                        |                ^
                        v                |
                   data/images/     SSE (live updates)
```

1. **Chrome session** -- You launch Chrome with remote debugging enabled and log into Facebook manually. The scraper connects to this existing session via CDP, so Facebook sees a normal logged-in user.

2. **Scraper** -- Playwright connects over CDP and opens each group's Discussion page in a separate tab. It scrolls down to load posts, then extracts content, images, and permalinks from the DOM. Groups are polled in parallel with randomized intervals (45-75s) to avoid bot-like patterns.

3. **Database** -- Posts are stored in SQLite (WAL mode) with deduplication by post ID. Each poll cycle updates feed positions so dashboard ordering matches Facebook's actual feed order.

4. **Image downloads** -- Facebook CDN image links expire. The scraper downloads all post images locally to `data/images/` so they remain viewable indefinitely. The dashboard falls back to the original URL if the local copy isn't available yet.

5. **Dashboard** -- A vanilla HTML/CSS/JS frontend served by Fastify. Uses Server-Sent Events (SSE) for real-time updates -- new posts appear automatically without refreshing. Includes dark mode toggle and a control to adjust how many posts to scrape per group.

### Key Technical Details

- **Post extraction**: Facebook's Discussion view uses `div[role="feed"]` direct children for posts (not `div[role="article"]`, which are comments). Post IDs are extracted from comment link URLs which embed the parent post ID.
- **Timestamps**: Facebook renders timestamps as individual character `<span>` elements, making them unextractable. The dashboard shows "Scraped X ago" based on when the post was first seen.
- **Ordering**: Posts track `feed_position` (their index in Facebook's feed) and `last_seen_at` (updated each poll cycle), ensuring the dashboard order matches what you see on Facebook.
- **Deduplication**: `INSERT OR IGNORE` on post_id primary key. Posts without comment links get a fallback hash-based ID.

## Prerequisites

- **Node.js** >= 18
- **Google Chrome** installed at the default location
- You must be a member of the Facebook groups you want to monitor

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure groups**

   Edit `.env` to set your groups:

   ```env
   # Comma-separated group IDs or URL slugs
   FB_GROUPS=1343933772408499,subtleazndating,subtleEngineeringtraits

   # Matching display names (same order)
   FB_GROUP_NAMES=Group 1343933772408499,Subtle Asian Dating,Subtle Engineering Traits
   ```

   Other settings you can adjust:

   | Variable | Default | Description |
   |---|---|---|
   | `CDP_ENDPOINT` | `http://localhost:9222` | Chrome remote debugging endpoint |
   | `POLL_INTERVAL_BASE_MS` | `45000` | Base polling interval (ms) |
   | `POLL_JITTER_MS` | `30000` | Random jitter added to poll interval (ms) |
   | `API_PORT` | `3000` | Dashboard server port |
   | `POSTS_PER_GROUP` | `20` | How many posts to scrape per group per cycle |
   | `IMAGE_DIR` | `./data/images` | Where downloaded images are stored |
   | `DB_PATH` | `./data/fb-aggregator.db` | SQLite database path |

3. **Launch Chrome with remote debugging**

   ```bash
   scripts\launch-chrome.bat
   ```

   This opens Chrome with a dedicated profile on port 9222. **Log into Facebook** in this browser window if you haven't already. Keep it open while the scraper runs.

4. **Start the scraper + dashboard**

   ```bash
   npm run dev
   ```

5. **Open the dashboard**

   Go to [http://localhost:3000](http://localhost:3000) in any browser.

## Usage

- **Filter by group** -- Click group name pills at the top to filter posts.
- **Dark mode** -- Toggle with the sun/moon button in the header.
- **Scrape limit** -- Adjust how many posts to scrape per group using the control at the top. Changes take effect on the next poll cycle.
- **Live updates** -- New posts appear automatically via SSE. No need to refresh.
- **Images** -- Click any image to view it in a lightbox. Images are served locally so they won't expire.

## Project Structure

```
src/
  index.ts              # Entry point - starts DB, server, browser, pollers
  config.ts             # Typed config from .env
  events.ts             # postBus EventEmitter for SSE
  utils.ts              # Utility functions
  db/
    database.ts         # SQLite operations (insert, query, dedup)
    schema.sql          # Table definitions
  scraper/
    browser.ts          # CDP connection with retry/reconnect
    extractor.ts        # DOM extraction logic (posts, images, IDs)
    group-poller.ts     # Per-group polling loop (navigate, scroll, extract, save)
    scheduler.ts        # Manages pollers with staggered starts
    selectors.ts        # CSS selectors
  api/
    server.ts           # Fastify setup, static file serving
    routes/
      posts.ts          # GET /api/posts
      groups.ts         # GET /api/groups
      status.ts         # GET /api/status, PATCH /api/config
      stream.ts         # GET /api/stream (SSE)
  images/
    downloader.ts       # Background image download queue
public/
  index.html            # Dashboard HTML
  style.css             # Light/dark theme styles
  app.js                # Frontend logic (rendering, SSE, filters)
scripts/
  launch-chrome.bat     # Launches Chrome with remote debugging
data/
  fb-aggregator.db      # SQLite database (created automatically)
  images/               # Downloaded post images
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/posts?limit=20&group_id=xxx` | Fetch posts (with images) |
| `GET` | `/api/groups` | List configured groups |
| `GET` | `/api/status` | Poller status + config |
| `PATCH` | `/api/config` | Update `postsPerGroup` at runtime |
| `GET` | `/api/stream` | SSE stream of new posts |

## Building for Production

```bash
npm run build
npm start
```
