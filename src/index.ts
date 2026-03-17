import { config } from './config.js';
import { initDatabase, closeDatabase } from './db/database.js';
import { connectWithRetry, disconnectBrowser } from './scraper/browser.js';
import { Scheduler } from './scraper/scheduler.js';
import { createServer } from './api/server.js';

async function main() {
  console.log('=== FB Group Aggregator ===');
  console.log(`Monitoring ${config.groups.length} groups`);
  console.log(`API server will start on http://${config.apiHost}:${config.apiPort}`);
  console.log('');

  // 1. Initialize database
  console.log('Initializing database...');
  initDatabase();

  // 2. Create scheduler
  const scheduler = new Scheduler();

  // 3. Start API server
  const server = await createServer(scheduler);
  await server.listen({ port: config.apiPort, host: config.apiHost });
  console.log(`Dashboard available at http://${config.apiHost}:${config.apiPort}`);

  // 4. Connect to Chrome via CDP
  console.log('');
  console.log('Connecting to Chrome (make sure to run scripts/launch-chrome.bat first)...');
  const context = await connectWithRetry();

  // 5. Start pollers
  await scheduler.startAll(config.groups, context);

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\nShutting down...');
    await scheduler.stopAll();
    await disconnectBrowser();
    await server.close();
    closeDatabase();
    console.log('Goodbye!');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
