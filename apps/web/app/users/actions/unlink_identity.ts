import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'

import type { SocialProvider } from '#auth/enums/social_provider'
import User from '#auth/models/user'
import PasswordConfirmation from '#auth/services/password_confirmation'

export interface UnlinkIdentityInput {
  target: User
  provider: SocialProvider
  currentPassword: string | undefined
}

/**
 * Takes a provider's identity off the account and closes the sessions, some of
 * which it may have opened. Confirming the password is also what keeps the last
 * way in: an account without one is refused, whatever else it has linked.
 * @throws CurrentPasswordException if the password is not confirmed, or there is none.
 */
export default class UnlinkIdentity {
  async handle({ target, provider, currentPassword }: UnlinkIdentityInput): Promise<User> {
    const { user, unlinked } = await db.transaction(async (trx) => {
      const holder = await User.query({ client: trx })
        .where('id', target.id)
        .forUpdate()
        .firstOrFail()
      await new PasswordConfirmation().confirm(holder, currentPassword)

      const removed = await holder.unlinkIdentities(provider)
      if (removed.length > 0) await holder.endSessions()
      return { user: holder, unlinked: removed.length > 0 }
    })

    if (unlinked) {
      await emitter.emit('user:access_changed', {
        user,
        changes: [{ kind: 'identity_unlinked', provider }],
      })
    }
    return user
  }
}
