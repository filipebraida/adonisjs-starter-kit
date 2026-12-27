import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'

import User from '#auth/models/user'
import PasswordConfirmation from '#auth/services/password_confirmation'

export interface UpdatePasswordInput {
  target: User
  currentPassword: string
  password: string
}

/**
 * Changes a user's own password once they confirm the current one, with its
 * audit and the end of any reset link still out, in one transaction. The model
 * hashes it and revokes the link on save. The owner is told once it holds.
 * @throws CurrentPasswordException if the current password is not confirmed.
 */
export default class UpdatePassword {
  async handle(input: UpdatePasswordInput): Promise<User> {
    const user = await db.transaction(async (trx) => {
      // Confirmed under the lock: of two changes at once, the second no longer knows the password.
      const target = await User.query({ client: trx })
        .where('id', input.target.id)
        .forUpdate()
        .firstOrFail()
      await new PasswordConfirmation().confirm(target, input.currentPassword)
      target.password = input.password
      return target.save()
    })

    await emitter.emit('user:access_changed', { user, changes: [{ kind: 'password_changed' }] })
    return user
  }
}
