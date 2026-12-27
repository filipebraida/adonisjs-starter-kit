import encryption from '@adonisjs/core/services/encryption'
import logger from '@adonisjs/core/services/logger'
import type { EventsList } from '@adonisjs/core/types'
import { DateTime } from 'luxon'

import SendSecurityNoticeWorkflow, {
  previousEmailPurpose,
} from '#auth/workflows/send_security_notice_workflow'

/** Schedules the message to the owner of an account whose ways in changed; the workflow sends it. */
export default class SendSecurityNotice {
  async handle({ user, changes, previousEmail }: EventsList['user:access_changed']) {
    // The change is already committed: a notice that cannot be scheduled must
    // not answer that it failed.
    try {
      await SendSecurityNoticeWorkflow.dispatch({
        userId: user.id,
        changes,
        at: DateTime.utc().toISO(),
        ...(previousEmail && {
          previousEmailEncrypted: encryption.encrypt(previousEmail, {
            purpose: previousEmailPurpose(user.id),
          }),
        }),
      })
    } catch (error) {
      logger.error({ err: error, userId: user.id }, 'the security notice could not be scheduled')
    }
  }
}
