import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import TokenPolicy from '#users/policies/token_policy'
import { CAPABILITIES_USERS } from '#users/enums/capability'
import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { capabilitiesOpening, withRole } from '#tests/helpers/rbac'

async function policy() {
  return app.container.make(TokenPolicy)
}

test.group('TokenPolicy', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('admin can create/list/delete', async ({ assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const p = await policy()

    assert.isTrue(await p.create(admin, null))
    assert.isTrue(await p.viewList(admin))
    assert.isTrue(await p.delete(admin))
  })

  test('regular user cannot create/list/delete', async ({ assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const p = await policy()

    assert.isFalse(await p.create(user, null))
    assert.isFalse(await p.viewList(user))
    assert.isFalse(await p.delete(user))
  })

  test('each ability opens to its own capability and to no other', async ({ assert }) => {
    const actor = await UserFactory.makeStubbed()

    assert.deepEqual(
      await capabilitiesOpening((authz) => new TokenPolicy(authz).create(actor, null)),
      [CAPABILITIES_USERS.tokensCreate]
    )
    assert.deepEqual(await capabilitiesOpening((authz) => new TokenPolicy(authz).viewList(actor)), [
      CAPABILITIES_USERS.tokensViewList,
    ])
    assert.deepEqual(await capabilitiesOpening((authz) => new TokenPolicy(authz).delete(actor)), [
      CAPABILITIES_USERS.tokensDelete,
    ])
  })
})
