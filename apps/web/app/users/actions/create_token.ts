import logger from '@adonisjs/core/services/logger'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'

export interface CreateTokenInput {
  owner: User
  name?: string
}

export interface CreatedToken {
  type: string
  token: string
}

/**
 * Creates an API token for its owner and audits it. The secret is returned
 * here once and never stored in clear. The provider writes on a connection of
 * its own, so this is a compensation and not a transaction: when the audit
 * fails the token is deleted, and one that could not be deleted is logged. Its
 * secret was never handed out either way.
 */
export default class CreateToken {
  async handle(input: CreateTokenInput): Promise<CreatedToken> {
    const token = await User.accessTokens.create(input.owner, undefined, {
      name: input.name ?? 'Secret Token',
    })

    try {
      await input.owner.auditCustom(AUDIT_EVENTS.TOKEN_CREATED, {
        new: { tokenId: String(token.identifier), name: token.name },
      })
    } catch (error) {
      await this.takeBack(input.owner, token.identifier)
      throw error
    }

    return {
      type: token.type,
      token: token.value!.release(),
    }
  }

  /** Never throws: the failure that matters to the caller is the audit's. */
  private async takeBack(owner: User, tokenId: string | number | BigInt) {
    try {
      await User.accessTokens.delete(owner, tokenId)
    } catch (error) {
      logger.error(
        { err: error, userId: owner.id, tokenId: String(tokenId) },
        'an API token was left without its audit row'
      )
    }
  }
}
