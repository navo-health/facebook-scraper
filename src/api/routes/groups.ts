import { FastifyInstance } from 'fastify';
import { getGroups } from '../../db/database.js';
import { config } from '../../config.js';

export function registerGroupsRoutes(fastify: FastifyInstance): void {
  fastify.get('/api/groups', async () => {
    const dbGroups = getGroups();

    // Merge with config to include groups that may not have posts yet
    const configGroups = config.groups.map(g => {
      const dbGroup = dbGroups.find(db => db.group_id === g.id);
      return {
        group_id: g.id,
        group_name: g.name,
        post_count: dbGroup?.post_count || 0,
      };
    });

    return configGroups;
  });
}
