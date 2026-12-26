import logger from '@adonisjs/core/services/logger'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'

export interface DeleteTokenInput {
  owner: User
  tokenId: string
}

/**
 * Revokes one of the owner's API tokens, auditing it only when one was
 * deleted. The revocation comes first and stands even if the audit fails,
 * which surfaces as an error: a leaked token must not outlive that failure.
 */
export default class DeleteToken {
  async handle(input: DeleteTokenInput): Promise<void> {
    const deleted = await User.accessTokens.delete(input.owner, input.tokenId)
    if (!deleted) return

    try {
      await input.owner.auditCustom(AUDIT_EVENTS.TOKEN_REVOKED, { old: { tokenId: input.tokenId } })
    } catch (error) {
      // The log then holds the only record of which token went.
      logger.error(
        { err: error, userId: input.owner.id, tokenId: input.tokenId },
        'an API token was revoked without its audit row'
      )
      throw error
    }
  }
}
