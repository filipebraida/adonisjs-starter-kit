import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'

import User from '#auth/models/user'
import LoginLimiter from '#auth/services/login_limiter'
import PasswordResetService from '#auth/services/password_reset_service'

export interface ResetPasswordInput {
  token: string
  password: string
  /** Asked by someone who suspects another person got in: a linked account opens this one without the password. */
  unlinkIdentities?: boolean
  ip: string
}

/**
 * Resets a password from a reset token, which the new password revokes in the
 * same transaction: both hold or neither does. It also ends the account's
 * sessions, which the new password closes, its API tokens and, when asked, what
 * providers open. Returns null for an unknown, expired or already used token; a
 * success also clears the sign in rate limit and tells the owner, unless it is
 * the first password of an invitation.
 */
export default class ResetPassword {
  async handle(input: ResetPasswordInput): Promise<User | null> {
    const service = new PasswordResetService()

    const found = await service.getToken(input.token)
    if (!found) return null

    const recovered = await db.transaction(async (trx) => {
      const holder = await User.query({ client: trx }).where('id', found.userId).forUpdate().first()
      // Read again under the lock: another request may have used the token meanwhile.
      const current = holder && (await service.validTokenOf(holder))
      if (!holder || current?.id !== found.id) return null

      const linked = await holder.related('identities').query()
      // An invitation being accepted: nothing opened the account until now.
      const firstAccess = holder.password === null && linked.length === 0

      holder.password = input.password
      await holder.save()
      await holder.revokeAccessTokens(trx)
      // After the password, which is the way in that remains.
      const unlinked = input.unlinkIdentities ? await holder.unlinkIdentities() : []
      return { user: holder, firstAccess, unlinked }
    })
    if (!recovered) return null

    const { user, firstAccess, unlinked } = recovered
    if (!firstAccess) {
      await emitter.emit('user:access_changed', {
        user,
        changes: [
          { kind: 'password_reset' },
          ...unlinked.map((provider) => ({ kind: 'identity_unlinked' as const, provider })),
        ],
      })
    }

    await new LoginLimiter().clear(input.ip, user.email)

    return user
  }
}
