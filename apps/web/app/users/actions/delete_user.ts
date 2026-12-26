import db from '@adonisjs/lucid/services/db'

import User from '#auth/models/user'
import RoleAssignments from '#auth/services/role_assignments'

export interface DeleteUserInput {
  target: User
}

/**
 * Deletes a user; their role assignments and reset tokens go with them.
 * @throws LastAdminException if nobody else holds the admin role.
 */
export default class DeleteUser {
  async handle(input: DeleteUserInput): Promise<void> {
    await db.transaction(async (trx) => {
      const target = await User.query({ client: trx })
        .where('id', input.target.id)
        .forUpdate()
        .firstOrFail()
      await new RoleAssignments(trx).requireAnotherAdmin(target)
      await target.delete()
    })
  }
}
