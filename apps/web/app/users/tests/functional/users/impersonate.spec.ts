import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiRequest } from '@japa/api-client'
import { test } from '@japa/runner'

import authz from '@adonis-agora/authz/services/main'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'

test.group('Endpoint /users/impersonate/:id', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('without auth redirects to login', async ({ client, assert }) => {
    const alvo = await UserFactory.create()

    const response = await client.post(`/users/impersonate/${alvo.id}`).withCsrfToken().redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')
  })

  test('regular user is blocked (session unchanged)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    const alvo = await UserFactory.create()

    const response = await client
      .post(`/users/impersonate/${alvo.id}`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.equal(response.session().auth_web, user.id)
    assert.isUndefined(response.session().impersonation)
  })

  test('admin cannot impersonate themselves (session unchanged)', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const response = await client
      .post(`/users/impersonate/${admin.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.equal(response.session().auth_web, admin.id)
    assert.isUndefined(response.session().impersonation)
  })

  test('admin impersonates another user: swaps auth_web and stores the impersonation mark', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()
    await withRole(alvo, ROLES.USER)

    const response = await client
      .post(`/users/impersonate/${alvo.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/dashboard')
    assert.equal(response.session().auth_web, alvo.id)
    assert.deepEqual(response.session().impersonation, {
      originalUserId: admin.id,
      targetUserId: alvo.id,
    })
  })

  test('records who started the impersonation, as the admin', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()

    await client.post(`/users/impersonate/${alvo.id}`).loginAs(admin).withCsrfToken().redirects(0)

    const audit = await alvo
      .audits()
      .where('event', AUDIT_EVENTS.IMPERSONATION_STARTED)
      .firstOrFail()
    assert.equal(audit.userId, String(admin.id))
  })

  test('under impersonation, audits name the target and the admin behind it', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    const alvo = await UserFactory.create()

    await client
      .put('/settings/profile')
      .loginAs(alvo)
      .withSession({ impersonation: { originalUserId: admin.id, targetUserId: alvo.id } })
      .withCsrfToken()
      .redirects(0)
      .json({ fullName: 'Changed in support', avatar: null })

    const refreshed = await User.findOrFail(alvo.id)
    const audit = await refreshed.audits().where('event', AUDIT_EVENTS.UPDATED).firstOrFail()
    assert.equal(audit.userId, String(alvo.id))
    assert.equal(audit.metadata?.impersonated_by, String(admin.id))
  })

  test('a stale impersonation mark is not attributed to the old admin', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    const outro = await UserFactory.create()
    const alvo = await UserFactory.create()

    await client
      .put('/settings/profile')
      .loginAs(alvo)
      .withSession({ impersonation: { originalUserId: admin.id, targetUserId: outro.id } })
      .withCsrfToken()
      .redirects(0)
      .json({ fullName: 'Changed in support', avatar: null })

    const audit = await alvo.audits().where('event', AUDIT_EVENTS.UPDATED).firstOrFail()
    assert.notProperty(audit.metadata ?? {}, 'impersonated_by')
  })

  test('a public page keeps the impersonation, so it can still be stopped', async ({
    client,
    assert,
  }) => {
    const [admin, target] = await UserFactory.createMany(2)
    const mark = { originalUserId: admin.id, targetUserId: target.id }

    const response = await client.get('/').loginAs(target).withSession({ impersonation: mark })

    assert.deepEqual(response.session().impersonation, mark)
  })

  test('switching back signs the admin in again and records it', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const target = await UserFactory.create()

    const response = await client
      .delete('/users/impersonate')
      .withSession({ impersonation: { originalUserId: admin.id, targetUserId: target.id } })
      .loginAs(target)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/users')
    assert.equal(response.session().auth_web, admin.id)
    assert.isUndefined(response.session().impersonation)
    const audit = await target
      .audits()
      .where('event', AUDIT_EVENTS.IMPERSONATION_STOPPED)
      .firstOrFail()
    assert.equal(audit.metadata?.originalUserId, admin.id)
  })

  test('under an impersonation nobody else is impersonated: the mark of who started it stays', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const otherAdmin = await UserFactory.create()
    await withRole(otherAdmin, ROLES.ADMIN)
    const third = await UserFactory.create()
    const mark = { originalUserId: admin.id, targetUserId: otherAdmin.id }

    const response = await client
      .post(`/users/impersonate/${third.id}`)
      .withSession({ impersonation: mark })
      .loginAs(otherAdmin)
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.equal(response.session().auth_web, otherAdmin.id)
    assert.deepEqual(response.session().impersonation, mark)
  })

  test('switching back without an impersonation is refused', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .delete('/users/impersonate')
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.equal(response.session().auth_web, user.id)
  })

  test('under impersonation the policies weigh the target, not the admin behind it', async ({
    client,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const target = await UserFactory.create()
    await withRole(target, ROLES.USER)

    const response = await client
      .get('/users')
      .loginAs(target)
      .withSession({ impersonation: { originalUserId: admin.id, targetUserId: target.id } })
      .redirects(0)

    assertForbiddenRedirect(response)
  })

  test('an impersonated session leaves every credential as it found it', async ({
    client,
    assert,
  }) => {
    const [admin, target, other] = await UserFactory.createMany(3)
    // The target may do all of this in a session of their own.
    await withRole(target, ROLES.ADMIN)
    await withRole(other, ROLES.USER)
    await authz.store.createRole('support_role')
    const newcomer = taggedEmail(marker('newcomer'))
    const send = (request: ApiRequest, body: object) =>
      request
        .loginAs(target)
        .withSession({ impersonation: { originalUserId: admin.id, targetUserId: target.id } })
        .withCsrfToken()
        .redirects(0)
        .json(body)
    const password = { password: 'left-behind-1', passwordConfirmation: 'left-behind-1' }
    const account = { fullName: 'Taken', email: 'taken@example.test', role: ROLES.ADMIN }

    for (const refused of [
      await send(client.put('/settings/password'), password),
      await send(client.post('/settings/tokens'), { name: 'left-behind' }),
      await send(client.put(`/users/${target.id}`), { ...account, ...password }),
      await send(client.put(`/users/${other.id}`), account),
      await send(client.post('/roles'), { name: 'left_behind' }),
      await send(client.put('/roles/support_role'), { capabilities: ['users.update'] }),
      await send(client.delete('/roles/support_role'), {}),
      await send(client.post('/users'), { ...account, email: newcomer }),
      await send(client.post('/users/invite'), { email: newcomer, role: ROLES.MANAGER }),
    ]) {
      assertForbiddenRedirect(refused)
    }

    for (const user of [target, other]) {
      const persisted = await User.findOrFail(user.id)
      assert.equal(persisted.password, user.password)
      assert.equal(persisted.email, user.email)
    }
    assert.deepEqual(await other.getRoles(), [ROLES.USER])
    assert.isEmpty(await User.accessTokens.all(target))
    assert.isNull(await User.findBy('email', newcomer))
    const roles = await authz.store.listRoles()
    assert.include(roles, 'support_role')
    assert.notInclude(roles, 'left_behind')
    const granted = await authz.store.getPermissionsForRoles(['support_role'])
    assert.deepEqual(granted, { support_role: [] })
  })

  test('the settings page says what an impersonated session may change', async ({
    client,
    assert,
  }) => {
    const [admin, target] = await UserFactory.createMany(2)
    await withRole(target, ROLES.ADMIN)

    const own = await client.get('/settings').loginAs(target).withInertia()
    assert.deepEqual(own.inertiaProps.can, { changePassword: true, createToken: true })

    const impersonated = await client
      .get('/settings')
      .loginAs(target)
      .withSession({ impersonation: { originalUserId: admin.id, targetUserId: target.id } })
      .withInertia()
    assert.deepEqual(impersonated.inertiaProps.can, { changePassword: false, createToken: false })
  })

  test('a role taken away stops the next request of an open session', async ({ client }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const before = await client.get('/users').loginAs(admin).withInertia()
    before.assertStatus(200)

    await admin.removeRole(ROLES.ADMIN)

    assertForbiddenRedirect(await client.get('/users').loginAs(admin).redirects(0))
  })
})
