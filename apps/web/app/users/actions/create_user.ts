import string from '@adonisjs/core/helpers/string'

import db from '@adonisjs/lucid/services/db'
import RoleAssignments from '#auth/services/role_assignments'
import type User from '#auth/models/user'

export interface CreateUserInput {
  fullName: string
  email: string
  role: string
  password?: string
  executor: User
}

/**
 * Creates a user with a role on behalf of an admin. Without a password the
 * account gets an unguessable one, until a reset sets a real one.
 * @throws ManageRolesUnauthorizedException if granting a role above user without the capability.
 * @throws RoleNotFoundException if the role does not exist.
 */
export default class CreateUser {
  async handle(input: CreateUserInput): Promise<User> {
    const attributes = {
      fullName: input.fullName,
      email: input.email,
      password: input.password ?? string.random(32),
    }
    return db.transaction((trx) =>
      new RoleAssignments(trx).createWithRole(attributes, input.role, input.executor)
    )
  }
}
