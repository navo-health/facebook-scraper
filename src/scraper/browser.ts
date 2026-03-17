import { chromium, Browser, BrowserContext } from 'playwright';
import { config } from '../config.js';

let browser: Browser | null = null;
let context: BrowserContext | null = null;

export async function connectBrowser(): Promise<BrowserContext> {
  if (context) {
    try {
      // Test if connection is still alive
      await context.pages();
      return context;
    } catch {
      console.log('CDP connection lost, reconnecting...');
      browser = null;
      context = null;
    }
  }

  console.log(`Connecting to Chrome at ${config.cdpEndpoint}...`);
  browser = await chromium.connectOverCDP(config.cdpEndpoint);
  context = browser.contexts()[0]!;

  if (!context) {
    throw new Error('No browser context found. Make sure Chrome is open with a page.');
  }

  console.log('Connected to Chrome successfully.');
  return context;
}

export async function connectWithRetry(maxRetries = Infinity, intervalMs = 5000): Promise<BrowserContext> {
  let attempts = 0;

  while (attempts < maxRetries) {
    try {
      return await connectBrowser();
    } catch (err) {
      attempts++;
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`CDP connection attempt ${attempts} failed: ${msg}`);
      console.log(`Retrying in ${intervalMs / 1000}s... (Make sure Chrome is launched with --remote-debugging-port=9222)`);
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  }

  throw new Error(`Failed to connect to Chrome after ${maxRetries} attempts`);
}

export async function disconnectBrowser(): Promise<void> {
  if (browser) {
    try {
      // Disconnect without closing the user's Chrome
      await browser.close();
    } catch {
      // Ignore close errors
    }
    browser = null;
    context = null;
  }
}

export function getBrowser(): Browser | null {
  return browser;
}
