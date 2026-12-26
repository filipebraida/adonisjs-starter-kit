import db from '@adonisjs/lucid/services/db'

import type User from '#auth/models/user'

export interface UpdatePasswordInput {
  target: User
  password: string
}

/**
 * Sets a user's password, with its audit and the end of any reset link still
 * out, in one transaction. The model hashes it and revokes the link on save.
 */
export default class UpdatePassword {
  async handle(input: UpdatePasswordInput): Promise<User> {
    return db.transaction((trx) => {
      input.target.useTransaction(trx)
      input.target.password = input.password
      return input.target.save()
    })
  }
}
