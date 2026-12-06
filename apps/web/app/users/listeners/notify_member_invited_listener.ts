import logger from '@adonisjs/core/services/logger'
import type { EventsList } from '@adonisjs/core/types'

import NotifyMemberInvitedWorkflow from '#users/workflows/notify_member_invited_workflow'

/** Schedules the notice to the administrators that someone was invited; the workflow sends it. */
export default class NotifyMemberInvited {
  async handle({ user, invitedBy }: EventsList['user:registered']) {
    if (!invitedBy) return
    // The invitation is already committed and its mail on its way: a notice
    // that cannot be scheduled must not turn the invite into an error.
    try {
      await NotifyMemberInvitedWorkflow.dispatch({ userId: user.id, invitedById: invitedBy.id })
    } catch (error) {
      logger.error({ err: error, userId: user.id }, 'the invitation notice could not be scheduled')
    }
  }
}
