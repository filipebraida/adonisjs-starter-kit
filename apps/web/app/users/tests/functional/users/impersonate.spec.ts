import testUtils from '@adonisjs/core/services/test_utils'
import type { SessionData } from '@adonisjs/session/types'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import { test } from '@japa/runner'

import authz from '@adonis-agora/authz/services/main'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { delegate, withRole } from '#tests/helpers/rbac'
import { sessionIdentity } from '#auth/services/session_user_provider'
import { impersonating, impersonationMark } from '#tests/helpers/session'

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
    assert.equal(response.session().auth_web, sessionIdentity(user))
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
    assert.equal(response.session().auth_web, sessionIdentity(admin))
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
    response.assertFlashMessage('success', `You are now signed in as ${alvo.email}`)
    assert.equal(response.header('location'), '/dashboard')
    assert.equal(response.session().auth_web, sessionIdentity(alvo))
    assert.deepEqual(response.session().impersonation, impersonationMark(admin, alvo))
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
    await withRole(admin, ROLES.ADMIN)
    const alvo = await UserFactory.create()

    await client
      .put('/settings/profile')
      .loginAs(alvo)
      .withSession(impersonating(admin, alvo))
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
      .withSession(impersonating(admin, outro))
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
    await withRole(admin, ROLES.ADMIN)
    const mark = impersonationMark(admin, target)

    const response = await client.get('/').loginAs(target).withSession({ impersonation: mark })

    assert.deepEqual(response.session().impersonation, mark)
  })

  test('switching back signs the admin in again and records it', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const target = await UserFactory.create()

    const response = await client
      .delete('/users/impersonate')
      .withSession(impersonating(admin, target))
      .loginAs(target)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/users')
    assert.equal(response.session().auth_web, sessionIdentity(admin))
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
    const mark = impersonationMark(admin, otherAdmin)

    const response = await client
      .post(`/users/impersonate/${third.id}`)
      .withSession({ impersonation: mark })
      .loginAs(otherAdmin)
      .withCsrfToken()
      .redirects(0)

    assertForbiddenRedirect(response)
    assert.equal(response.session().auth_web, sessionIdentity(otherAdmin))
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
    assert.equal(response.session().auth_web, sessionIdentity(user))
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
      .withSession(impersonating(admin, target))
      .redirects(0)

    assertForbiddenRedirect(response)
  })

  test('an impersonated session leaves every credential as it found it', async ({
    client,
    assert,
  }) => {
    const [admin, target, other] = await UserFactory.createMany(3)
    await withRole(admin, ROLES.ADMIN)
    // The target may do all of this in a session of their own.
    await withRole(target, ROLES.ADMIN)
    await withRole(other, ROLES.USER)
    await authz.store.createRole('support_role')
    const newcomer = taggedEmail(marker('newcomer'))
    const send = (request: ApiRequest, body: object) =>
      request
        .loginAs(target)
        .withSession(impersonating(admin, target))
        .withCsrfToken()
        .redirects(0)
        .json(body)
    const password = {
      currentPassword: 'x',
      password: 'left-behind-1',
      passwordConfirmation: 'left-behind-1',
    }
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
    await withRole(admin, ROLES.ADMIN)
    await withRole(target, ROLES.ADMIN)

    const own = await client.get('/settings').loginAs(target).withInertia()
    assert.deepEqual(own.inertiaProps.can, {
      changePassword: true,
      manageIdentities: true,
      createToken: true,
    })

    const impersonated = await client
      .get('/settings')
      .loginAs(target)
      .withSession(impersonating(admin, target))
      .withInertia()
    assert.deepEqual(impersonated.inertiaProps.can, {
      changePassword: false,
      manageIdentities: false,
      createToken: false,
    })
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

test.group('An administrator impersonating another', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  async function acting(client: ApiClient) {
    const [admin, target] = await UserFactory.createMany(2)
    await withRole(admin, ROLES.ADMIN)
    await withRole(target, ROLES.ADMIN)
    const response = await client
      .post(`/users/impersonate/${target.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)
    return { admin, target, session: response.session() }
  }

  const profileOf = async (client: ApiClient, session: SessionData) => {
    const page = await client.get('/settings').withSession(session).withInertia()
    return page.inertiaProps.profile
  }

  test('acts as the other, on the trail as both, and comes back', async ({ client, assert }) => {
    const { admin, target, session } = await acting(client)
    const regular = await UserFactory.create()
    await withRole(regular, ROLES.USER)
    const profile = await profileOf(client, session)
    assert.equal(profile.id, target.id)

    // Not read only: the work the other administrator may do goes on.
    await client.delete(`/users/${regular.id}`).withSession(session).withCsrfToken().redirects(0)
    assert.isNull(await User.find(regular.id))
    const deleted = await regular.audits().where('event', 'deleted').firstOrFail()
    assert.equal(deleted.userId, String(target.id))
    assert.equal(deleted.metadata?.impersonated_by, admin.id)

    const back = await client
      .delete('/users/impersonate')
      .withSession(session)
      .withCsrfToken()
      .redirects(0)
    const own = await profileOf(client, back.session())
    assert.equal(own.id, admin.id)
  })

  test('losing the role sends them back to what their own account allows', async ({
    client,
    assert,
  }) => {
    const { admin, target, session } = await acting(client)
    await admin.removeRole(ROLES.ADMIN)
    // The capability alone does not reach an administrator.
    await delegate(admin, [CAPABILITIES_AUTH.usersImpersonate])

    const response = await client.get('/users').withSession(session).redirects(0)

    assert.equal(response.header('location'), '/dashboard')
    assert.isUndefined(response.session().impersonation)
    const own = await profileOf(client, response.session())
    assert.equal(own.id, admin.id)
    assertForbiddenRedirect(await client.get('/users').withSession(response.session()).redirects(0))
    await target.audits().where('event', AUDIT_EVENTS.IMPERSONATION_STOPPED).firstOrFail()
  })

  test('so does losing the capability, over a regular account', async ({ client, assert }) => {
    const [support, target] = await UserFactory.createMany(2)
    await withRole(target, ROLES.USER)
    await delegate(support, [CAPABILITIES_AUTH.usersImpersonate])
    const started = await client
      .post(`/users/impersonate/${target.id}`)
      .loginAs(support)
      .withCsrfToken()
      .redirects(0)
    const profile = await profileOf(client, started.session())
    assert.equal(profile.id, target.id)

    await support.removeRole(`delegate_${support.id}`)

    const response = await client.get('/settings').withSession(started.session()).redirects(0)
    assert.isUndefined(response.session().impersonation)
    const own = await profileOf(client, response.session())
    assert.equal(own.id, support.id)
  })

  test('ends when the original is signed out everywhere', async ({ client, assert }) => {
    const { admin, session } = await acting(client)

    await admin.endSessions()

    const response = await client.get('/settings').withSession(session).redirects(0)
    assert.equal(response.header('location'), '/login')
    assert.isUndefined(response.session().auth_web)
    assert.isUndefined(response.session().impersonation)
  })

  test('goes back to the original when the target is signed out everywhere', async ({
    client,
    assert,
  }) => {
    const { admin, target, session } = await acting(client)

    await target.endSessions()

    const response = await client.get('/settings').withSession(session).redirects(0)
    const own = await profileOf(client, response.session())
    assert.equal(own.id, admin.id)
  })
})
