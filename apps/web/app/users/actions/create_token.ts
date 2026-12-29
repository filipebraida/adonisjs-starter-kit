import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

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
 * Creates an API token for its owner and audits it, both or neither. The
 * secret is returned here once, after the commit, and never stored in clear.
 */
export default class CreateToken {
  async handle(input: CreateTokenInput): Promise<CreatedToken> {
    const token = await db.transaction(async (trx) => {
      // An instance of its own: the caller's may be in use by another transaction.
      const owner = await User.query({ client: trx }).where('id', input.owner.id).firstOrFail()
      const created = await this.tokensOn(trx).create(owner, undefined, {
        name: input.name ?? 'Secret Token',
      })
      await owner.auditCustom(AUDIT_EVENTS.TOKEN_CREATED, {
        new: { tokenId: String(created.identifier), name: created.name },
      })
      return created
    })

    return {
      type: token.type,
      token: token.value!.release(),
    }
  }

  /** `User.accessTokens`, with its options, on the transaction: the provider has no public way to take one. */
  private tokensOn(trx: TransactionClientContract) {
    class TransactionTokens extends DbAccessTokensProvider<typeof User> {
      protected async getDb() {
        return trx
      }
    }
    return new TransactionTokens(User.accessTokens['options'])
  }
}
