import app from '@adonisjs/core/services/app'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { AuthzService } from '@adonis-agora/authz'

import Authorizer from '#core/authz/authorizer'
import AdminLockoutException from '#auth/exceptions/admin_lockout_exception'
import ManageRolesUnauthorizedException from '#auth/exceptions/manage_roles_unauthorized_exception'
import RoleNotFoundException from '#auth/exceptions/role_not_found_exception'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import { roleExists } from '#auth/queries/roles_query'

/** Role grants span the user, the Authz store and the audit trail in the caller's transaction. */
export default class RoleAssignments {
  constructor(private trx: TransactionClientContract) {}

  private async requireManager(executor: User) {
    const authorizer = await app.container.make(Authorizer)
    if (!(await authorizer.can(executor, CAPABILITIES_AUTH.usersManageRoles))) {
      throw new ManageRolesUnauthorizedException()
    }
  }

  private async requireExisting(role: string) {
    // Authz would otherwise create a role nobody configured.
    if (!(await roleExists(role, this.trx))) throw new RoleNotFoundException(role)
  }

  /** Only a new account may receive the default role without role management rights. */
  async createWithRole(
    attributes: { email: string; fullName?: string; password?: string },
    role: string,
    executor: User
  ) {
    if (role !== ROLES.USER) await this.requireManager(executor)
    await this.requireExisting(role)
    const user = await User.create(attributes, { client: this.trx })
    const authz = await app.container.make(AuthzService)
    await authz.store.withClient(this.trx).assignRole(authz.refOf(user)!, role)
    await this.record(user, [], [role], executor)
    return user
  }

  /** The caller locks the target's row, or a concurrent change is compared with stale roles. */
  async replace({
    target,
    desiredRoles,
    executor,
  }: {
    target: User
    desiredRoles: string[]
    executor: User
  }) {
    const authz = await app.container.make(AuthzService)
    const store = authz.store.withClient(this.trx)
    const ref = authz.refOf(target)!
    const current = await store.getRolesForSubject(ref)
    const desired = new Set(desiredRoles)
    if (current.length === desired.size && current.every((role) => desired.has(role))) return

    await this.requireManager(executor)
    if (target.id === executor.id && current.includes(ROLES.ADMIN) && !desired.has(ROLES.ADMIN)) {
      throw new AdminLockoutException()
    }
    for (const role of desired) await this.requireExisting(role)
    for (const role of current) {
      if (!desired.has(role)) await store.removeRole(ref, role)
    }
    for (const role of desired) {
      if (!current.includes(role)) await store.assignRole(ref, role)
    }
    await this.record(target, current, [...desired], executor)
  }

  /** The assignments live in authz tables, outside any auditable model. */
  private async record(target: User, before: string[], after: string[], executor: User) {
    await target.useTransaction(this.trx).auditCustom(AUDIT_EVENTS.ROLES_SYNCED, {
      old: { roles: [...before].sort() },
      new: { roles: [...after].sort() },
      metadata: { executorId: executor.id },
    })
  }
}
