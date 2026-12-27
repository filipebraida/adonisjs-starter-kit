import {
  BaseWorkflow,
  isWorkflowControlFlowSignal,
  type StepOptions,
  type WorkflowCtx,
} from '@adonis-agora/durable'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import facteur from '@facteurjs/adonisjs/services/main'

import User from '#auth/models/user'
import Authorizer from '#core/authz/authorizer'
import { DeliveryFailed, deliveryFailureReason } from '#core/utils/delivery_failure'
import { CAPABILITIES_USERS } from '#users/enums/capability'
import MemberInvitedNotification, {
  type MemberInvitedParams,
} from '#users/notifications/member_invited_notification'

/** What the notice needs, kept in the run: plain data, never the model. */
export interface NotifyMemberInvitedInput {
  userId: number
  invitedById: number
}

type Channel = 'inbox' | 'mail'

/**
 * Tells whoever may open the users list (the administrators, and any role
 * given that capability), but the one who invited and the person invited, of
 * an invitation. Each one's inbox item and mail is its own checkpointed
 * step: a mail provider outage retries that mail alone, without notifying
 * anyone twice, and one failure leaves the others their notice.
 */
export default class NotifyMemberInvitedWorkflow extends BaseWorkflow {
  static workflow = { name: 'users.notify-member-invited', version: '1' }
  static mailRetries: StepOptions = { retries: 5, backoff: 'exp', backoffMs: 1000 }

  async run(ctx: WorkflowCtx, input: NotifyMemberInvitedInput) {
    // Checkpointed: a replay must walk the same people, whoever gained or lost a role since.
    const { adminIds, member } = await ctx.localStep('recipients', async () => {
      const invited = await User.findOrFail(input.userId)
      await User.preComputeUrls(invited)
      const authorizer = await app.container.make(Authorizer)
      const candidates = await User.query()
        .whereNotIn('id', [invited.id, input.invitedById])
        .has('roles')
        .orderBy('id')
      const ids: number[] = []
      for (const candidate of candidates) {
        // The notice links to the users list: only who may open it is told.
        if (await authorizer.can(candidate, CAPABILITIES_USERS.usersViewList)) {
          ids.push(candidate.id)
        }
      }
      return { adminIds: ids, member: invited.toInboxActor() }
    })

    // Every inbox item first: a mail waiting on its retries must not hold them back.
    for (const id of adminIds) await deliver(ctx, 'inbox', id, input.userId, member)
    const { mailRetries } = NotifyMemberInvitedWorkflow
    for (const id of adminIds) await deliver(ctx, 'mail', id, input.userId, member, mailRetries)
  }
}

/**
 * One channel to one admin, as its own step. A failure past the step's
 * retries is logged and the run goes on to the next one.
 */
async function deliver(
  ctx: WorkflowCtx,
  channel: Channel,
  adminId: number,
  userId: number,
  member: MemberInvitedParams['member'],
  options?: StepOptions
) {
  try {
    await ctx.localStep(
      `${channel}:${adminId}`,
      async () => {
        const admin = await User.find(adminId)
        if (!admin) return
        try {
          await facteur
            .notification(MemberInvitedNotification)
            .params({ member })
            .to(admin)
            .via({ [channel]: true })
            .throwOnError()
            .send()
        } catch (error) {
          // Facteur wraps what the channel threw. The run keeps what a step
          // throws: only the reason, as in the log.
          const [cause = error] = error instanceof AggregateError ? error.errors : []
          throw new DeliveryFailed(cause)
        }
      },
      options
    )
  } catch (error) {
    if (isWorkflowControlFlowSignal(error)) throw error
    logger.error(
      { adminId, userId, channel, reason: deliveryFailureReason(error) },
      'the invitation notice failed on a channel'
    )
  }
}
