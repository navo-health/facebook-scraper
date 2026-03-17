import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCors from '@fastify/cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { registerPostsRoutes } from './routes/posts.js';
import { registerGroupsRoutes } from './routes/groups.js';
import { registerStatusRoutes } from './routes/status.js';
import { registerStreamRoute } from './routes/stream.js';
import { Scheduler } from '../scraper/scheduler.js';

export async function createServer(scheduler: Scheduler) {
  const fastify = Fastify({
    logger: {
      level: 'info',
    },
  });

  // CORS
  await fastify.register(fastifyCors, { origin: true });

  // Serve frontend from public/ (first registration gets decorateReply: true)
  const publicDir = path.resolve(__dirname, '../../public');
  await fastify.register(fastifyStatic, {
    root: publicDir,
    prefix: '/',
  });

  // Serve downloaded images from data/images/ (second registration must use decorateReply: false)
  await fastify.register(fastifyStatic, {
    root: config.imageDir,
    prefix: '/images/',
    decorateReply: false,
  });

  // Register API routes
  registerPostsRoutes(fastify);
  registerGroupsRoutes(fastify);
  registerStatusRoutes(fastify, scheduler);
  registerStreamRoute(fastify);

  return fastify;
}
