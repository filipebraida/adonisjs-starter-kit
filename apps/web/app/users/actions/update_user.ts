import db from '@adonisjs/lucid/services/db'
import RoleAssignments from '#auth/services/role_assignments'
import User from '#auth/models/user'

export interface UpdateUserInput {
  target: User
  fullName: string
  email: string
  role: string
  password?: string
  executor: User
}

/**
 * Updates profile, role and audit together. A missing password keeps the current one.
 * @throws ManageRolesUnauthorizedException if the executor may not manage roles.
 * @throws AdminLockoutException if the executor would remove their own admin role.
 * @throws LastAdminException if nobody else holds the admin role being removed.
 * @throws RoleNotFoundException if the new role does not exist.
 */
export default class UpdateUser {
  async handle(input: UpdateUserInput): Promise<User> {
    return db.transaction(async (trx) => {
      // Serialize concurrent edits before comparing the current role assignments.
      const target = await User.query({ client: trx })
        .where('id', input.target.id)
        .forUpdate()
        .firstOrFail()
      await new RoleAssignments(trx).replace({
        target,
        desiredRoles: [input.role],
        executor: input.executor,
      })
      target.merge({ fullName: input.fullName, email: input.email })
      if (input.password !== undefined) target.password = input.password
      return target.save()
    })
  }
}
