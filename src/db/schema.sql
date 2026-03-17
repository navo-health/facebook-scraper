CREATE TABLE IF NOT EXISTS posts (
  post_id       TEXT PRIMARY KEY,
  group_id      TEXT NOT NULL,
  group_name    TEXT,
  content       TEXT,
  permalink     TEXT NOT NULL,
  timestamp     TEXT,
  scraped_at    TEXT NOT NULL DEFAULT (datetime('now')),
  image_count   INTEGER DEFAULT 0,
  feed_position INTEGER DEFAULT 0,
  last_seen_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS images (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id       TEXT NOT NULL REFERENCES posts(post_id),
  original_url  TEXT NOT NULL,
  local_path    TEXT NOT NULL,
  downloaded_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_posts_scraped_at ON posts(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_group_id ON posts(group_id);
CREATE INDEX IF NOT EXISTS idx_posts_ordering ON posts(last_seen_at DESC, feed_position ASC);
CREATE INDEX IF NOT EXISTS idx_images_post_id ON images(post_id);
