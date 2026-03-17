import { FastifyInstance } from 'fastify';
import { getLatestPosts, getPostById } from '../../db/database.js';

export function registerPostsRoutes(fastify: FastifyInstance): void {
  fastify.get('/api/posts', async (request) => {
    const query = request.query as { limit?: string; group_id?: string };
    const limit = Math.min(parseInt(query.limit || '20', 10), 100);
    const groupId = query.group_id || undefined;

    return getLatestPosts(limit, groupId);
  });

  fastify.get('/api/posts/:postId', async (request, reply) => {
    const { postId } = request.params as { postId: string };
    const post = getPostById(postId);

    if (!post) {
      return reply.status(404).send({ error: 'Post not found' });
    }

    return post;
  });
}
