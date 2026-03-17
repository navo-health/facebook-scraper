import { BrowserContext } from 'playwright';
import { GroupConfig } from '../config.js';
import { GroupPoller } from './group-poller.js';

export class Scheduler {
  private pollers: GroupPoller[] = [];

  async startAll(groups: GroupConfig[], context: BrowserContext): Promise<void> {
    console.log(`Starting pollers for ${groups.length} groups...`);

    for (let i = 0; i < groups.length; i++) {
      const group = groups[i]!;
      const poller = new GroupPoller(group, context);
      this.pollers.push(poller);

      // Stagger starts: 0s, 15s, 30s, etc.
      const staggerDelay = i * 15000;

      if (staggerDelay > 0) {
        console.log(`[${group.name}] Starting in ${staggerDelay / 1000}s...`);
      }

      setTimeout(() => {
        poller.start().catch(err => {
          console.error(`[${group.name}] Poller crashed:`, err);
        });
      }, staggerDelay);
    }
  }

  async stopAll(): Promise<void> {
    console.log('Stopping all pollers...');
    await Promise.all(this.pollers.map(p => p.stop()));
    this.pollers = [];
  }

  getStatus(): { groupId: string; groupName: string; lastPoll: string | null }[] {
    return this.pollers.map(p => ({
      groupId: p.groupId,
      groupName: p.groupName,
      lastPoll: p.lastPoll?.toISOString() || null,
    }));
  }
}
