import { FastifyInstance } from 'fastify';
import { postBus } from '../../events.js';

export function registerStreamRoute(fastify: FastifyInstance): void {
  fastify.get('/api/stream', (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    // Send initial keepalive
    reply.raw.write(':ok\n\n');

    const onNewPost = (post: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(post)}\n\n`);
    };

    // Keepalive every 30s to prevent connection timeout
    const keepalive = setInterval(() => {
      reply.raw.write(':keepalive\n\n');
    }, 30000);

    postBus.on('new-post', onNewPost);

    request.raw.on('close', () => {
      postBus.off('new-post', onNewPost);
      clearInterval(keepalive);
    });
  });
}
