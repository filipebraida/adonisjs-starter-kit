import type { DurationLike } from 'luxon'

import type User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'

/** Issues a reset token and reads the secret its mail carries, which the table keeps only encrypted. */
export async function issueResetToken(user: User, validFor?: DurationLike) {
  const service = new PasswordResetService()
  const resetToken = await service.generateToken(user, validFor)
  const token = service.secretOf(resetToken)
  if (!token) throw new Error('The secret of a new reset token cannot be read')
  return { id: resetToken.id, token }
}
