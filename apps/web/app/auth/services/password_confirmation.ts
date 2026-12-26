import limiter from '@adonisjs/limiter/services/main'

import CurrentPasswordException from '#auth/exceptions/current_password_exception'
import type User from '#auth/models/user'

/**
 * Asks for the current password before a signed-in user changes what gives
 * access to their own account: an open session is not proof of who is at the
 * keyboard. Five wrong answers lock the account's confirmation for a minute,
 * so the session is no way to guess the password either.
 */
export default class PasswordConfirmation {
  private readonly limiter = limiter.use({
    requests: 5,
    duration: '1 min',
    blockDuration: '1 min',
  })

  /** @throws CurrentPasswordException unless `password` is the user's. */
  async confirm(user: User, password: string | undefined): Promise<void> {
    if (user.password === null) throw new CurrentPasswordException('not_set')
    if (!password) throw new CurrentPasswordException('required')

    const [throttled] = await this.limiter.penalize(`current_password_${user.id}`, async () => {
      if (!(await user.verifyPassword(password))) throw new CurrentPasswordException('incorrect')
    })
    if (throttled) throw new CurrentPasswordException('throttled')
  }
}
