import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { AUTHZ_TABLES } from '@adonis-agora/authz'
import authz from '@adonis-agora/authz/services/main'

import AdminLockoutException from '#auth/exceptions/admin_lockout_exception'
import LastAdminException from '#auth/exceptions/last_admin_exception'
import ManageRolesUnauthorizedException from '#auth/exceptions/manage_roles_unauthorized_exception'
import db from '@adonisjs/lucid/services/db'
import RoleAssignments from '#auth/services/role_assignments'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'

function replace(input: Parameters<RoleAssignments['replace']>[0]) {
  return db.transaction((trx) => new RoleAssignments(trx).replace(input))
}

test.group('RoleAssignments', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('admin promotes a regular user to admin', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()
    await withRole(alvo, ROLES.USER)

    await replace({
      target: alvo,
      desiredRoles: [ROLES.ADMIN],
      executor: admin,
    })

    const roles = await alvo.getRoles()
    assert.deepEqual(roles, [ROLES.ADMIN])
  })

  test('admin demotes another admin to user', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const outroAdmin = await UserFactory.create()
    await withRole(outroAdmin, ROLES.ADMIN)

    await replace({
      target: outroAdmin,
      desiredRoles: [ROLES.USER],
      executor: admin,
    })

    const roles = await outroAdmin.getRoles()
    assert.deepEqual(roles, [ROLES.USER])
  })

  test('regular user cannot change roles (missing manage_roles)', async ({ assert }) => {
    const executor = await UserFactory.create()
    await withRole(executor, ROLES.USER)
    const alvo = await UserFactory.create()
    await withRole(alvo, ROLES.USER)

    await assert.rejects(
      () =>
        replace({
          target: alvo,
          desiredRoles: [ROLES.ADMIN],
          executor,
        }),
      ManageRolesUnauthorizedException
    )

    const roles = await alvo.getRoles()
    assert.deepEqual(roles, [ROLES.USER])
  })

  test('admin CANNOT remove their own admin role (lockout guard)', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    await assert.rejects(
      () =>
        replace({
          target: admin,
          desiredRoles: [ROLES.USER],
          executor: admin,
        }),
      AdminLockoutException
    )

    const roles = await admin.getRoles()
    assert.deepEqual(roles, [ROLES.ADMIN])
  })

  test('admin can keep their own admin role (idempotent sync)', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    await replace({
      target: admin,
      desiredRoles: [ROLES.ADMIN],
      executor: admin,
    })

    const roles = await admin.getRoles()
    assert.deepEqual(roles, [ROLES.ADMIN])
  })

  test('records the role change with before and after', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()
    await withRole(alvo, ROLES.USER)

    await replace({ target: alvo, desiredRoles: [ROLES.ADMIN], executor: admin })

    const audit = await alvo.audits().where('event', AUDIT_EVENTS.ROLES_SYNCED).firstOrFail()
    assert.deepEqual(audit.oldValues, { roles: [ROLES.USER] })
    assert.deepEqual(audit.newValues, { roles: [ROLES.ADMIN] })
    assert.equal(audit.metadata?.executorId, admin.id)
  })

  test('records the role a new account starts with', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const created = await db.transaction((trx) =>
      new RoleAssignments(trx).createWithRole(
        { email: taggedEmail(marker('granted')) },
        ROLES.ADMIN,
        admin
      )
    )

    const audit = await created.audits().where('event', AUDIT_EVENTS.ROLES_SYNCED).firstOrFail()
    assert.deepEqual(audit.oldValues, { roles: [] })
    assert.deepEqual(audit.newValues, { roles: [ROLES.ADMIN] })
    assert.equal(audit.metadata?.executorId, admin.id)
  })

  test('records nothing when the roles do not change', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()
    await withRole(alvo, ROLES.USER)

    await replace({ target: alvo, desiredRoles: [ROLES.USER], executor: admin })

    const audits = await alvo.audits().where('event', AUDIT_EVENTS.ROLES_SYNCED)
    assert.lengthOf(audits, 0)
  })

  test('the last administrator keeps the role, whoever asks', async ({ assert }) => {
    // Rolled back with the test: only the admin created here holds the role.
    await db.from(AUTHZ_TABLES.subjectRole).delete()
    const lastAdmin = await UserFactory.create()
    await withRole(lastAdmin, ROLES.ADMIN)
    // Manages roles without being an administrator.
    const executor = await UserFactory.create()
    await authz.store.givePermissionToRole('role_keeper', CAPABILITIES_AUTH.usersManageRoles)
    await withRole(executor, 'role_keeper')

    // An institutional role with the same reach does not stand in for the admin role.
    for (const capability of ['users.*', 'tokens.*', 'workflows.*']) {
      await authz.store.givePermissionToRole('role_keeper', capability)
    }

    await assert.rejects(
      () => replace({ target: lastAdmin, desiredRoles: [ROLES.USER], executor }),
      LastAdminException
    )

    assert.deepEqual(await lastAdmin.getRoles(), [ROLES.ADMIN])
    assert.isEmpty(await lastAdmin.audits().where('event', AUDIT_EVENTS.ROLES_SYNCED))
  })
})
