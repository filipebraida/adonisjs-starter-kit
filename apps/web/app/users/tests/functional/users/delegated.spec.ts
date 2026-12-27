import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { UserFactory } from '#auth/database/factories/user'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { delegate, withRole } from '#tests/helpers/rbac'
import { CAPABILITIES_USERS } from '#users/enums/capability'

/** Someone given capabilities by an institutional role, an administrator and a regular user. */
async function people(capabilities: string[]) {
  const [delegated, admin, regular] = await UserFactory.createMany(3)
  await delegate(delegated, capabilities)
  await withRole(admin, ROLES.ADMIN)
  await withRole(regular, ROLES.USER)
  return { delegated, admin, regular }
}

test.group('Delegated user management', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('editing users reaches a regular account and never an administrator', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const { delegated, admin, regular } = await people([CAPABILITIES_USERS.usersUpdate])
    const edit = (target: User, role: string) =>
      client
        .put(`/users/${target.id}`)
        .json({
          fullName: 'Edited',
          email: `edited-${target.id}@example.test`,
          role,
          password: 'chosen-by-another-1',
          passwordConfirmation: 'chosen-by-another-1',
        })
        .loginAs(delegated)
        .withCsrfToken()
        .redirects(0)

    assertForbiddenRedirect(await edit(admin, ROLES.ADMIN))
    const untouched = await User.findOrFail(admin.id)
    assert.equal(untouched.email, admin.email)
    assert.equal(untouched.password, admin.password)

    await edit(regular, ROLES.USER)
    const edited = await User.findOrFail(regular.id)
    assert.equal(edited.email, `edited-${regular.id}@example.test`)
    assert.isTrue(await hash.verify(edited.password!, 'chosen-by-another-1'))
  })

  test('deleting users reaches a regular account and never an administrator', async ({
    client,
    db,
  }) => {
    const { delegated, admin, regular } = await people([CAPABILITIES_USERS.usersDelete])
    const remove = (target: User) =>
      client.delete(`/users/${target.id}`).loginAs(delegated).withCsrfToken().redirects(0)

    assertForbiddenRedirect(await remove(admin))
    await db.assertModelExists(admin)

    await remove(regular)
    await db.assertModelMissing(regular)
  })

  test('impersonating reaches a regular account and never an administrator', async ({
    client,
    assert,
  }) => {
    const { delegated, admin, regular } = await people([CAPABILITIES_AUTH.usersImpersonate])
    const impersonate = (target: User) =>
      client.post(`/users/impersonate/${target.id}`).loginAs(delegated).withCsrfToken().redirects(0)

    const refused = await impersonate(admin)
    assertForbiddenRedirect(refused)
    assert.isUndefined(refused.session().impersonation)

    const started = await impersonate(regular)
    assert.equal(started.session().impersonation.targetUserId, regular.id)
  })

  test('managing roles promotes nobody to administrator, not even oneself', async ({
    client,
    assert,
  }) => {
    const { delegated, regular } = await people([
      CAPABILITIES_USERS.usersUpdate,
      CAPABILITIES_AUTH.usersManageRoles,
    ])
    const promote = (target: User, role: string) =>
      client
        .put(`/users/${target.id}`)
        .json({ fullName: 'Promoted', email: target.email, role })
        .loginAs(delegated)
        .withCsrfToken()
        .redirects(0)

    for (const target of [regular, delegated]) {
      const response = await promote(target, ROLES.ADMIN)
      response.assertStatus(403)
      assert.notInclude(await target.getRoles(), ROLES.ADMIN)
      const unchanged = await User.findOrFail(target.id)
      assert.equal(unchanged.fullName, target.fullName)
    }

    await promote(regular, ROLES.MANAGER)
    assert.deepEqual(await regular.getRoles(), [ROLES.MANAGER])
  })

  test('the list offers no action over an administrator', async ({ client, assert }) => {
    const { delegated, admin, regular } = await people(['users.*'])

    const rowOf = async (target: User) => {
      const response = await client
        .get('/users')
        .qs({ q: target.email })
        .loginAs(delegated)
        .withInertia()
      return response.inertiaProps.rowCan[target.id]
    }

    assert.deepEqual(await rowOf(admin), { update: false, delete: false, impersonate: false })
    assert.deepEqual(await rowOf(regular), { update: true, delete: true, impersonate: true })
  })
})
