import db from '@adonisjs/lucid/services/db'

import { AUTHZ_TABLES } from '@adonis-agora/authz'
import authz from '@adonis-agora/authz/services/main'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { isStructuralRole, ROLES } from '#auth/enums/role'
import StructuralRoleException from '#auth/exceptions/structural_role_exception'
import type User from '#auth/models/user'
import { roleExists } from '#auth/queries/roles_query'

export interface CreateRoleInput {
  name: string
  executor: User
}

/**
 * Creates an institutional role with no capability, and its audit row, in one
 * transaction: capabilities are ticked on the roles page. Creating one that
 * exists is not an error, and records nothing. A role has no auditable model, so the trail sits on
 * the executor with the role in metadata.
 * @throws StructuralRoleException if the name is a role defined in code.
 */
export default class CreateRole {
  async handle({ name, executor }: CreateRoleInput): Promise<void> {
    // A stored row named like a code role would add its grants to the code ones.
    if (isStructuralRole(name)) throw new StructuralRoleException()

    await db.transaction(async (trx) => {
      // The store does not say whether it created the role, and the new one has no
      // row to lock yet: creations queue on the admin role, which always exists
      // because the last administrator is never removed.
      await trx.from(AUTHZ_TABLES.roles).where('name', ROLES.ADMIN).forUpdate().first()
      if (await roleExists(name, trx)) return

      await authz.store.withClient(trx).createRole(name)
      await executor
        .useTransaction(trx)
        .auditCustom(AUDIT_EVENTS.ROLE_CREATED, { metadata: { role: name } })
    })
  }
}
