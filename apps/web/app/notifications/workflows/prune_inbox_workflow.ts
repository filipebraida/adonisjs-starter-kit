import { BaseWorkflow, type WorkflowCtx } from '@adonis-agora/durable'
import logger from '@adonisjs/core/services/logger'
import inbox from 'adonis-inertia-notifications/services/main'

/**
 * What `node ace inbox:prune` deletes, once a day: read or archived items
 * past `pruneAfterDays` (unread items are kept) and, once the app turns
 * digests or announcements on, their old rows too.
 */
export default class PruneInboxWorkflow extends BaseWorkflow {
  static workflow = { name: 'notifications.prune-inbox', version: '1' }
  static schedule = { everyMs: 86_400_000, overlap: 'skip' as const }

  async run(ctx: WorkflowCtx) {
    return await ctx.localStep('prune', async () => {
      try {
        const items = await inbox.prune()
        const digests = inbox.config.digests === null ? 0 : await inbox.digests.prune()
        const announcements = inbox.announcements.enabled ? await inbox.announcements.prune() : 0
        return { items, digests, announcements }
      } catch (error) {
        // A failed run alone is easy to miss, and the tables keep growing meanwhile.
        logger.error({ err: error }, 'inbox prune failed')
        throw error
      }
    })
  }
}
