import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'
import RoleAssignments from '#auth/services/role_assignments'
import User from '#auth/models/user'
import type { AccessChange } from '#auth/types/access_change'
import PasswordConfirmation from '#auth/services/password_confirmation'

export interface UpdateUserInput {
  target: User
  fullName: string
  email: string
  role: string
  password?: string
  /** Asked when someone edits their own e-mail or password here. */
  currentPassword?: string
  executor: User
}

/**
 * Updates profile, role and audit together. A missing password keeps the current
 * one; a new one ends the account's sessions and, set by someone else, its API tokens.
 * The owner is told of a new e-mail or password, at the previous address too.
 * @throws CurrentPasswordException if one's own e-mail or password changes unconfirmed.
 * @throws ManageRolesUnauthorizedException if the executor may not manage roles.
 * @throws AdminLockoutException if the executor would remove their own admin role.
 * @throws LastAdminException if nobody else holds the admin role being removed.
 * @throws RoleNotFoundException if the new role does not exist.
 */
export default class UpdateUser {
  async handle(input: UpdateUserInput): Promise<User> {
    const { user, previousEmail } = await db.transaction(async (trx) => {
      // Serialize concurrent edits before comparing the current role assignments.
      const target = await User.query({ client: trx })
        .where('id', input.target.id)
        .forUpdate()
        .firstOrFail()
      // The e-mail counts as the password does: whoever holds it can recover the account.
      const changesAccess = input.password !== undefined || input.email !== target.email
      if (target.id === input.executor.id && changesAccess) {
        await new PasswordConfirmation().confirm(target, input.currentPassword)
      }
      await new RoleAssignments(trx).replace({
        target,
        desiredRoles: [input.role],
        executor: input.executor,
      })
      const emailBefore = target.email
      target.merge({ fullName: input.fullName, email: input.email })
      if (input.password !== undefined) target.password = input.password
      await target.save()
      // Someone else set the password, so what the account had open ends with the old one.
      if (input.password !== undefined && target.id !== input.executor.id) {
        await target.revokeAccessTokens(trx)
      }
      return {
        user: target,
        previousEmail: target.email === emailBefore ? undefined : emailBefore,
      }
    })

    const changes: AccessChange[] = []
    if (previousEmail) changes.push({ kind: 'email_changed' })
    if (input.password !== undefined) changes.push({ kind: 'password_changed' })
    if (changes.length > 0) {
      await emitter.emit('user:access_changed', { user, changes, previousEmail })
    }
    return user
  }
}
