import {
  BaseWorkflow,
  FatalError,
  isWorkflowControlFlowSignal,
  type StepOptions,
  type WorkflowCtx,
} from '@adonis-agora/durable'
import encryption from '@adonisjs/core/services/encryption'
import logger from '@adonisjs/core/services/logger'
import mail from '@adonisjs/mail/services/main'

import SecurityNoticeNotification from '#auth/mails/security_notice_notification'
import User from '#auth/models/user'
import type { AccessChange } from '#auth/types/access_change'
import { DeliveryFailed, deliveryFailureReason } from '#core/utils/delivery_failure'

/** Binds the encrypted address to its account, so the value opens nowhere else. */
export const previousEmailPurpose = (userId: number) => `security_notice.${userId}`

/** Plain data, kept in the run and shown by its console. */
export interface SendSecurityNoticeInput {
  userId: number
  changes: AccessChange[]
  /** When it changed, in ISO. */
  at: string
  /** No row keeps the address an account had, so the run does, but not readable. */
  previousEmailEncrypted?: string
}

/**
 * Tells the owner of an account that its ways in changed. Not a notification
 * anyone may turn off: it does not go through Facteur nor its preferences. When
 * the address itself changed, the previous one is told too, in a step of its
 * own: it may be the only one its owner still reads.
 */
export default class SendSecurityNoticeWorkflow extends BaseWorkflow {
  static workflow = { name: 'auth.send-security-notice', version: '1' }
  static mailRetries: StepOptions = { retries: 5, backoff: 'exp', backoffMs: 1000 }

  async run(ctx: WorkflowCtx, input: SendSecurityNoticeInput) {
    const recipients = input.previousEmailEncrypted
      ? (['previous', 'current'] as const)
      : (['current'] as const)

    let failure: unknown
    for (const recipient of recipients) {
      try {
        await ctx.localStep(
          `mail:${recipient}`,
          () => send(input, recipient),
          SendSecurityNoticeWorkflow.mailRetries
        )
      } catch (error) {
        if (isWorkflowControlFlowSignal(error)) throw error
        logger.error(
          { userId: input.userId, recipient, reason: deliveryFailureReason(error) },
          'the security notice could not be delivered'
        )
        failure = error
      }
    }
    // Only now, so that one address failing does not keep the other from its notice.
    if (failure) throw failure
  }
}

async function send(input: SendSecurityNoticeInput, recipient: 'previous' | 'current') {
  const user = await User.find(input.userId)
  if (!user) return { sent: false }

  const address =
    recipient === 'current'
      ? user.email
      : encryption.decrypt<string>(input.previousEmailEncrypted!, previousEmailPurpose(user.id))
  // The key it was encrypted with is gone: trying again would not bring it back.
  if (!address) throw new FatalError('the previous address can no longer be decrypted')

  try {
    await mail.send(
      new SecurityNoticeNotification(address, {
        locale: user.locale,
        changes: input.changes,
        at: input.at,
        stillSignsIn: recipient === 'current',
      })
    )
  } catch (error) {
    throw new DeliveryFailed(error)
  }
  return { sent: true }
}
