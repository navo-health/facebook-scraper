import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PostRow {
  post_id: string;
  group_id: string;
  group_name: string | null;
  content: string | null;
  permalink: string;
  timestamp: string | null;
  scraped_at: string;
  image_count: number;
  feed_position: number;
  last_seen_at: string;
}

export interface ImageRow {
  id: number;
  post_id: string;
  original_url: string;
  local_path: string;
  downloaded_at: string;
}

export interface PostWithImages extends PostRow {
  images: ImageRow[];
}

let db: Database.Database;

export function initDatabase(): void {
  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);

  // Migrate: add columns if they don't exist (for existing DBs)
  try { db.exec('ALTER TABLE posts ADD COLUMN feed_position INTEGER DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE posts ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT (datetime(\'now\'))'); } catch {}
}

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDatabase() first.');
  return db;
}

export function insertPost(post: {
  post_id: string;
  group_id: string;
  group_name: string;
  content: string | null;
  permalink: string;
  timestamp: string | null;
  image_count: number;
  feed_position: number;
}): boolean {
  const now = new Date().toISOString();
  const stmt = getDb().prepare(`
    INSERT OR IGNORE INTO posts (post_id, group_id, group_name, content, permalink, timestamp, image_count, feed_position, last_seen_at)
    VALUES (@post_id, @group_id, @group_name, @content, @permalink, @timestamp, @image_count, @feed_position, @last_seen_at)
  `);
  const result = stmt.run({ ...post, last_seen_at: now });
  return result.changes > 0;
}

// Update feed_position and last_seen_at for existing posts on every poll cycle
export function updatePostPosition(postId: string, feedPosition: number): void {
  const now = new Date().toISOString();
  getDb().prepare(
    'UPDATE posts SET feed_position = ?, last_seen_at = ? WHERE post_id = ?'
  ).run(feedPosition, now, postId);
}

export function insertImage(image: {
  post_id: string;
  original_url: string;
  local_path: string;
}): void {
  getDb().prepare(`
    INSERT INTO images (post_id, original_url, local_path)
    VALUES (@post_id, @original_url, @local_path)
  `).run(image);
}

export function postExists(postId: string): boolean {
  const row = getDb().prepare('SELECT 1 FROM posts WHERE post_id = ?').get(postId);
  return !!row;
}

export function getLatestPosts(limit: number = 20, groupId?: string): PostWithImages[] {
  let posts: PostRow[];

  // Order by last_seen_at DESC (most recently polled group first),
  // then feed_position ASC (Facebook's feed order within that group)
  if (groupId) {
    posts = getDb().prepare(
      'SELECT * FROM posts WHERE group_id = ? ORDER BY feed_position ASC LIMIT ?'
    ).all(groupId, limit) as PostRow[];
  } else {
    posts = getDb().prepare(
      'SELECT * FROM posts ORDER BY last_seen_at DESC, feed_position ASC LIMIT ?'
    ).all(limit) as PostRow[];
  }

  const imgStmt = getDb().prepare('SELECT * FROM images WHERE post_id = ?');

  return posts.map(post => ({
    ...post,
    images: imgStmt.all(post.post_id) as ImageRow[],
  }));
}

export function getPostById(postId: string): PostWithImages | null {
  const post = getDb().prepare('SELECT * FROM posts WHERE post_id = ?').get(postId) as PostRow | undefined;
  if (!post) return null;

  const images = getDb().prepare('SELECT * FROM images WHERE post_id = ?').all(postId) as ImageRow[];
  return { ...post, images };
}

export function getGroups(): { group_id: string; group_name: string; post_count: number }[] {
  return getDb().prepare(`
    SELECT group_id, group_name, COUNT(*) as post_count
    FROM posts
    GROUP BY group_id
    ORDER BY group_name
  `).all() as { group_id: string; group_name: string; post_count: number }[];
}

export function closeDatabase(): void {
  if (db) db.close();
}
