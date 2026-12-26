import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import type Authorizer from '#core/authz/authorizer'
import UserPolicy from '#users/policies/user_policy'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { CAPABILITIES_USERS } from '#users/enums/capability'
import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { capabilitiesOpening, withRole } from '#tests/helpers/rbac'
import { impersonationMark } from '#tests/helpers/session'

async function policy() {
  return app.container.make(UserPolicy)
}

test.group('UserPolicy', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('admin can list, view, create, update, delete and invite', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()
    const p = await policy()

    assert.isTrue(await p.viewList(admin))
    assert.isTrue(await p.view(admin, alvo))
    assert.isTrue(await p.create(admin))
    assert.isTrue(await p.update(admin, alvo, null))
    assert.isTrue(await p.delete(admin, alvo))
    assert.isTrue(await p.invite(admin))
  })

  test('regular user cannot list/create/delete/invite others', async ({ assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const alvo = await UserFactory.create()
    const p = await policy()

    assert.isFalse(await p.viewList(user))
    assert.isFalse(await p.create(user))
    assert.isFalse(await p.update(user, alvo, null))
    assert.isFalse(await p.delete(user, alvo))
    assert.isFalse(await p.invite(user))
  })

  test('any user can view and update themselves', async ({ assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const p = await policy()

    assert.isTrue(await p.view(user, user))
    assert.isTrue(await p.update(user, user, null))
  })

  test('no one can delete themselves — not even admin', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const p = await policy()

    assert.isFalse(await p.delete(admin, admin))
  })

  test('a delegated capability does not reach an administrator, and an administrator still needs it', async ({
    assert,
  }) => {
    const [admin, otherAdmin, delegated] = await UserFactory.createMany(3)
    await withRole(admin, ROLES.ADMIN)
    await withRole(otherAdmin, ROLES.ADMIN)
    const holding = (held: string) =>
      new UserPolicy({ can: async (_, asked) => asked === held } as Authorizer)

    const update = holding(CAPABILITIES_USERS.usersUpdate)
    const remove = holding(CAPABILITIES_USERS.usersDelete)
    assert.isFalse(await update.update(delegated, admin, null))
    assert.isFalse(await remove.delete(delegated, admin))
    assert.isTrue(await update.update(otherAdmin, admin, null))
    assert.isTrue(await remove.delete(otherAdmin, admin))
    // The role alone does not stand in for the capability of each operation.
    assert.isFalse(await remove.update(otherAdmin, admin, null))
    assert.isFalse(await update.delete(otherAdmin, admin))
    // Giving the admin role takes both.
    const roles = holding(CAPABILITIES_AUTH.usersManageRoles)
    assert.isFalse(await roles.grantAdmin(delegated, null))
    assert.isFalse(await update.grantAdmin(admin, null))
    assert.isTrue(await roles.grantAdmin(admin, null))
  })

  test('an impersonated session changes no credential, whatever its user may do', async ({
    assert,
  }) => {
    const [admin, target, behind] = await UserFactory.createMany(3)
    await withRole(admin, ROLES.ADMIN)
    const p = await policy()
    const mark = impersonationMark(behind, admin)

    assert.isFalse(await p.changePassword(admin, mark))
    assert.isFalse(await p.update(admin, admin, mark))
    assert.isFalse(await p.update(admin, target, mark))
    assert.isFalse(await p.manageRoles(admin, mark))
    assert.isFalse(await p.grantAdmin(admin, mark))
    assert.isFalse(await p.startWithRole(admin, ROLES.MANAGER, mark))
    // What support is for goes on.
    assert.isTrue(await p.startWithRole(admin, ROLES.USER, mark))
    assert.isTrue(await p.updateProfile(admin, admin))
    assert.isTrue(await p.viewList(admin))
  })

  test('user without a role has no permission', async ({ assert }) => {
    const semRole = await UserFactory.create()
    const alvo = await UserFactory.create()
    const p = await policy()

    assert.isFalse(await p.viewList(semRole))
    assert.isFalse(await p.create(semRole))
    assert.isFalse(await p.update(semRole, alvo, null))
    assert.isFalse(await p.delete(semRole, alvo))
    assert.isFalse(await p.invite(semRole))
  })

  test('each ability opens to its own capability and to no other', async ({ assert }) => {
    const [actor, target] = await UserFactory.makeStubbedMany(2)

    assert.deepEqual(await capabilitiesOpening((authz) => new UserPolicy(authz).viewList(actor)), [
      CAPABILITIES_USERS.usersViewList,
    ])
    assert.deepEqual(
      await capabilitiesOpening((authz) => new UserPolicy(authz).view(actor, target)),
      [CAPABILITIES_USERS.usersViewList]
    )
    assert.deepEqual(await capabilitiesOpening((authz) => new UserPolicy(authz).create(actor)), [
      CAPABILITIES_USERS.usersCreate,
    ])
    assert.deepEqual(
      await capabilitiesOpening((authz) => new UserPolicy(authz).update(actor, target, null)),
      [CAPABILITIES_USERS.usersUpdate]
    )
    assert.deepEqual(
      await capabilitiesOpening((authz) => new UserPolicy(authz).delete(actor, target)),
      [CAPABILITIES_USERS.usersDelete]
    )
    assert.deepEqual(await capabilitiesOpening((authz) => new UserPolicy(authz).invite(actor)), [
      CAPABILITIES_USERS.usersInvite,
    ])
    assert.deepEqual(
      await capabilitiesOpening((authz) => new UserPolicy(authz).viewActivity(actor)),
      [CAPABILITIES_USERS.usersAudit]
    )
    assert.deepEqual(
      await capabilitiesOpening((authz) => new UserPolicy(authz).manageRoles(actor, null)),
      [CAPABILITIES_AUTH.usersManageRoles]
    )
  })
})
