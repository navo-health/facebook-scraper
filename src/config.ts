import 'dotenv/config';
import path from 'path';

export interface GroupConfig {
  id: string;
  name: string;
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required env var: ${key}`);
  return value;
}

const groupIds = requireEnv('FB_GROUPS').split(',').map(s => s.trim());
const groupNames = requireEnv('FB_GROUP_NAMES').split(',').map(s => s.trim());

if (groupIds.length !== groupNames.length) {
  throw new Error('FB_GROUPS and FB_GROUP_NAMES must have the same number of entries');
}

export const config = {
  cdpEndpoint: process.env['CDP_ENDPOINT'] || 'http://localhost:9222',

  groups: groupIds.map((id, i) => ({
    id,
    name: groupNames[i]!,
  })) as GroupConfig[],

  pollIntervalBaseMs: parseInt(process.env['POLL_INTERVAL_BASE_MS'] || '45000', 10),
  pollJitterMs: parseInt(process.env['POLL_JITTER_MS'] || '30000', 10),

  apiPort: parseInt(process.env['API_PORT'] || '3000', 10),
  apiHost: process.env['API_HOST'] || '127.0.0.1',

  imageDir: path.resolve(process.env['IMAGE_DIR'] || './data/images'),
  dbPath: path.resolve(process.env['DB_PATH'] || './data/fb-aggregator.db'),

  // How many posts to scrape per group per cycle (controls scroll depth)
  postsPerGroup: parseInt(process.env['POSTS_PER_GROUP'] || '20', 10),
} as const;
