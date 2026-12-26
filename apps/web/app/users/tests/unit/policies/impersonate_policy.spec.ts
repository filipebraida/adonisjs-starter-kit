import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import ImpersonatePolicy from '#users/policies/impersonate_policy'
import { CAPABILITIES_USERS } from '#users/enums/capability'
import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { capabilitiesOpening, delegate, withRole } from '#tests/helpers/rbac'
import { impersonationMark } from '#tests/helpers/session'

async function policy() {
  return app.container.make(ImpersonatePolicy)
}

test.group('ImpersonatePolicy', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('admin can impersonate another user', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const target = await UserFactory.create()
    const p = await policy()

    assert.isTrue(await p.create(admin, target, null))
  })

  test('admin CANNOT impersonate themselves', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const p = await policy()

    assert.isFalse(await p.create(admin, admin, null))
  })

  test('regular user cannot impersonate', async ({ assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const target = await UserFactory.create()
    const p = await policy()

    assert.isFalse(await p.create(user, target, null))
  })

  test('only an administrator impersonates another', async ({ assert }) => {
    const [admin, otherAdmin, delegated, regular] = await UserFactory.createMany(4)
    await withRole(admin, ROLES.ADMIN)
    await withRole(otherAdmin, ROLES.ADMIN)
    await delegate(delegated, [CAPABILITIES_USERS.usersImpersonate])
    const p = await policy()

    assert.isTrue(await p.create(delegated, regular, null))
    assert.isFalse(await p.create(delegated, admin, null))
    assert.isTrue(await p.create(otherAdmin, admin, null))
  })

  test('admin cannot start an impersonation inside another', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const target = await UserFactory.create()
    const p = await policy()

    assert.isFalse(await p.create(admin, target, impersonationMark(target, admin)))
  })

  test('impersonating opens to its own capability and to no other', async ({ assert }) => {
    const [actor, target] = await UserFactory.makeStubbedMany(2)

    assert.deepEqual(
      await capabilitiesOpening((authz) =>
        new ImpersonatePolicy(authz).create(actor, target, null)
      ),
      [CAPABILITIES_USERS.usersImpersonate]
    )
  })
})
