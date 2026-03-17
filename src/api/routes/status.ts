import { FastifyInstance } from 'fastify';
import { Scheduler } from '../../scraper/scheduler.js';
import { getBrowser } from '../../scraper/browser.js';
import { config } from '../../config.js';

export function registerStatusRoutes(fastify: FastifyInstance, scheduler: Scheduler): void {
  fastify.get('/api/status', async () => {
    return {
      connected: getBrowser() !== null,
      pollers: scheduler.getStatus(),
      uptime: process.uptime(),
      postsPerGroup: config.postsPerGroup,
    };
  });

  // Allow updating postsPerGroup at runtime
  fastify.patch('/api/config', async (request) => {
    const body = request.body as { postsPerGroup?: number };
    if (body.postsPerGroup && body.postsPerGroup >= 5 && body.postsPerGroup <= 100) {
      (config as any).postsPerGroup = body.postsPerGroup;
      return { postsPerGroup: config.postsPerGroup };
    }
    return { error: 'postsPerGroup must be between 5 and 100' };
  });
}
