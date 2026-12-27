import { createHash } from 'node:crypto'
import encryption from '@adonisjs/core/services/encryption'
import { TokenUtils } from '#core/utils/token_utils'
import { DateTime, type DurationLike } from 'luxon'

import type User from '#auth/models/user'
import ResetPasswordToken from '#auth/models/reset_password_token'

/**
 * What a mail run keeps of the token it was scheduled for: its id, never the
 * secret. The second shape is of runs stored before the id was used; drop it
 * once none is left (`config/durable.ts` keeps them for seven days at most).
 */
export type IssuedToken = { resetTokenId: number } | { token: string }

/**
 * Issues and looks up password reset tokens. A user holds at most one, valid
 * for an hour, or a week for an invitation. A new password or address revokes
 * it (see the `User` model).
 *
 * The table never holds the secret in the clear. Its hash finds the row of an
 * opened link: a plain digest is enough for 160 random bits. The encrypted copy
 * exists because a valid link is mailed again rather than replaced.
 */
export default class PasswordResetService {
  /** Replaces the user's token. The caller locks the user's row, or two requests at once collide. */
  async generateToken(user: User, validFor: DurationLike = { hours: 1 }) {
    await user.related('resetPasswordTokens').query().delete()

    const token = TokenUtils.generateToken()
    return user.related('resetPasswordTokens').create({
      tokenHash: this.hashOf(token),
      tokenEncrypted: encryption.encrypt(token, { purpose: this.purposeOf(user.id) }),
      expiresAt: DateTime.now().plus(validFor),
    })
  }

  /** The user's token while it is still valid, or null. */
  async validTokenOf(user: User) {
    return user
      .related('resetPasswordTokens')
      .query()
      .where('expires_at', '>', DateTime.now().toSQL())
      .first()
  }

  async getToken(token: string) {
    const resetToken = await ResetPasswordToken.query()
      .where('token_hash', this.hashOf(token))
      .andWhere('expires_at', '>', DateTime.now().toSQL())
      .first()
    return resetToken
  }

  /**
   * The secret of a token, to mail its link. Null when the key it was encrypted
   * with is no longer in `config/encryption.ts`: the link already mailed still
   * works, but it cannot be sent again.
   */
  secretOf(resetToken: ResetPasswordToken): string | null {
    return encryption.decrypt<string>(resetToken.tokenEncrypted, this.purposeOf(resetToken.userId))
  }

  /**
   * The secret a mail was scheduled for, with its user, or null once it was
   * used, replaced, revoked or expired, or the account is gone. A newer token
   * of the same user is never handed out in its place.
   */
  async issuedToken(userId: number, issued: IssuedToken) {
    const query = ResetPasswordToken.query()
      .where('user_id', userId)
      .where('expires_at', '>', DateTime.now().toSQL())
      .preload('user')
    if ('resetTokenId' in issued) query.where('id', issued.resetTokenId)
    else query.where('token_hash', this.hashOf(issued.token))

    const resetToken = await query.first()
    const token = resetToken && this.secretOf(resetToken)
    return token ? { user: resetToken.user, token } : null
  }

  private hashOf(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }

  /** Bound to the owner, so a value moved to another row does not open. */
  private purposeOf(userId: number): string {
    return `reset_password.${userId}`
  }
}
