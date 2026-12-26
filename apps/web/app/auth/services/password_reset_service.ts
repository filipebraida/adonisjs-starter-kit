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
 */
export default class PasswordResetService {
  /** Replaces the user's token. The caller locks the user's row, or two requests at once collide. */
  async generateToken(user: User, validFor: DurationLike = { hours: 1 }) {
    await user.related('resetPasswordTokens').query().delete()

    return user.related('resetPasswordTokens').create({
      token: TokenUtils.generateToken(),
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
      .where('token', token)
      .andWhere('expires_at', '>', DateTime.now().toSQL())
      .first()
    return resetToken
  }

  /**
   * The very token a mail was scheduled for, with its user, or null once it
   * was used, replaced, revoked or expired, or the account is gone. A newer
   * token of the same user is never handed out in its place.
   */
  async issuedToken(userId: number, issued: IssuedToken) {
    const query = ResetPasswordToken.query()
      .where('user_id', userId)
      .where('expires_at', '>', DateTime.now().toSQL())
      .preload('user')
    if ('resetTokenId' in issued) query.where('id', issued.resetTokenId)
    else query.where('token', issued.token)
    return query.first()
  }
}
