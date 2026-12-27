import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import type { SessionData } from '@adonisjs/session/types'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'

import { UserFactory } from '#auth/database/factories/user'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import { withRole } from '#tests/helpers/rbac'
import { issueResetToken } from '#tests/helpers/reset_token'

const OLD = 'old-password-1'
const NEW = { password: 'new-password-2', passwordConfirmation: 'new-password-2' }

/** Signs in through the form, as a browser of its own: what it returns is that browser's session. */
async function signIn(client: ApiClient, user: User, password = OLD): Promise<SessionData> {
  const response = await client
    .post('/login')
    .json({ email: user.email, password })
    .withCsrfToken()
    .redirects(0)
  return response.session()
}

async function isOpen(client: ApiClient, session: SessionData): Promise<boolean> {
  const response = await client.get('/settings').withSession(session).redirects(0)
  return response.status() === 200
}

const account = () => UserFactory.merge({ password: OLD }).create()

test.group('Sessions after a new password', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('one’s own change keeps that browser, closes the others and leaves API tokens', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await account()
    const bystander = await account()
    await User.accessTokens.create(user)
    const here = await signIn(client, user)
    const elsewhere = await signIn(client, user)
    const other = await signIn(client, bystander)

    const response = await client
      .put('/settings/password')
      .json({ currentPassword: OLD, ...NEW })
      .withSession(here)
      .withCsrfToken()
      .redirects(0)

    assert.isTrue(await isOpen(client, response.session()))
    assert.isFalse(await isOpen(client, elsewhere))
    // A copy of the cookie taken before the change is as good as another browser.
    assert.isFalse(await isOpen(client, here))
    assert.isTrue(await isOpen(client, other))
    assert.lengthOf(await User.accessTokens.all(user), 1)
  })

  test('a recovery closes every session and token, and asks to sign in', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await account()
    const bystander = await account()
    await User.accessTokens.create(user, undefined, { name: 'left behind' })
    await User.accessTokens.create(bystander)
    const open = await signIn(client, user)
    const { token } = await issueResetToken(user)

    // From a browser signed in to the same account: the link works there too.
    const response = await client
      .post(`/reset-password/${token}`)
      .json(NEW)
      .withSession(open)
      .withCsrfToken()
      .redirects(0)

    assert.equal(response.header('location'), '/login')
    assert.isFalse(await isOpen(client, response.session()))
    assert.isFalse(await isOpen(client, open))
    assert.isEmpty(await User.accessTokens.all(user))
    assert.lengthOf(await User.accessTokens.all(bystander), 1)
    assert.isNull(await new PasswordResetService().getToken(token))
    assert.isTrue(await isOpen(client, await signIn(client, user, NEW.password)))

    const revoked = await user.audits().where('event', AUDIT_EVENTS.TOKEN_REVOKED)
    assert.deepEqual(
      revoked.map(({ oldValues }) => oldValues?.name),
      ['left behind']
    )
  })

  test('an admin’s reset closes the account, and not the admin', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const user = await account()
    await withRole(user, ROLES.USER)
    await User.accessTokens.create(user)
    await User.accessTokens.create(admin)
    const adminSession = await signIn(client, admin)
    const open = await signIn(client, user)

    await client
      .put(`/users/${user.id}`)
      .json({ fullName: 'Regular', email: user.email, role: ROLES.USER, ...NEW })
      .withSession(adminSession)
      .withCsrfToken()
      .redirects(0)

    assert.isFalse(await isOpen(client, open))
    assert.isEmpty(await User.accessTokens.all(user))
    assert.isTrue(await isOpen(client, adminSession))
    assert.lengthOf(await User.accessTokens.all(admin), 1)
  })

  test('an edit without a password closes nothing', async ({ client, assert }) => {
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const user = await account()
    await withRole(user, ROLES.USER)
    await User.accessTokens.create(user)
    const open = await signIn(client, user)

    await client
      .put(`/users/${user.id}`)
      .json({ fullName: 'Renamed', email: user.email, role: ROLES.USER })
      .withSession(await signIn(client, admin))
      .withCsrfToken()
      .redirects(0)

    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.fullName, 'Renamed')
    assert.isTrue(await isOpen(client, open))
    assert.lengthOf(await User.accessTokens.all(user), 1)
  })

  test('a session from before the identity existed signs in again', async ({ client, assert }) => {
    const user = await account()

    assert.isFalse(await isOpen(client, { auth_web: user.id }))
  })

  test('an account without a password can be signed out everywhere too', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ password: null }).create()
    const bystander = await signIn(client, await account())
    const open = await client.get('/settings').loginAs(user).redirects(0)
    const session = open.session()
    assert.isTrue(await isOpen(client, session))

    const reloaded = await User.findOrFail(user.id)
    await reloaded.endSessions()

    assert.isFalse(await isOpen(client, session))
    assert.isTrue(await isOpen(client, bystander))
  })

  test('the session carries no password hash', async ({ client, assert }) => {
    const user = await account()

    const session = await signIn(client, user)

    assert.isTrue(await hash.verify(user.password!, OLD))
    assert.notInclude(JSON.stringify(session), user.password!)
  })
})

test.group('Impersonation after a new password', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())

  async function acting(client: ApiClient) {
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const target = await account()
    await withRole(target, ROLES.USER)
    const response = await client
      .post(`/users/impersonate/${target.id}`)
      .withSession(await signIn(client, admin))
      .withCsrfToken()
      .redirects(0)
    return { admin, target, session: response.session() }
  }

  const setPassword = async (user: User) => {
    const fresh = await User.findOrFail(user.id)
    await fresh.merge({ password: NEW.password }).save()
  }

  test('the target’s new password gives the admin their session back', async ({
    client,
    assert,
  }) => {
    const { admin, target, session } = await acting(client)
    await setPassword(target)

    const response = await client.get('/settings').withSession(session).redirects(0)

    assert.equal(response.header('location'), '/dashboard')
    assert.isUndefined(response.session().impersonation)
    const page = await client.get('/settings').withSession(response.session()).withInertia()
    assert.equal(page.inertiaProps.profile.id, admin.id)
    const stopped = await target
      .audits()
      .where('event', AUDIT_EVENTS.IMPERSONATION_STOPPED)
      .firstOrFail()
    assert.equal(stopped.userId, String(admin.id))
  })

  test('so does deleting the target, also when the admin asks to stop', async ({
    client,
    assert,
  }) => {
    const { admin, target, session } = await acting(client)
    await target.delete()

    const response = await client
      .delete('/users/impersonate')
      .withSession(session)
      .withCsrfToken()
      .redirects(0)

    const page = await client.get('/settings').withSession(response.session()).withInertia()
    assert.equal(page.inertiaProps.profile.id, admin.id)
  })

  test('the admin’s new password ends the impersonation and gives nothing back', async ({
    client,
    assert,
  }) => {
    const { admin, target, session } = await acting(client)
    await setPassword(admin)

    const response = await client.get('/settings').withSession(session).redirects(0)

    assert.equal(response.header('location'), '/login')
    assert.isUndefined(response.session().auth_web)
    assert.isUndefined(response.session().impersonation)

    // Neither does stopping it, with both passwords changed.
    await setPassword(target)
    const stopped = await client
      .delete('/users/impersonate')
      .withSession(session)
      .withCsrfToken()
      .redirects(0)
    assert.isFalse(await isOpen(client, stopped.session()))
  })

  test('a mark left by someone else’s impersonation hands nobody the admin session', async ({
    client,
    assert,
  }) => {
    const { session } = await acting(client)
    const visitor = await account()
    const theirs = await signIn(client, visitor)
    await setPassword(visitor)

    const response = await client
      .get('/settings')
      .withSession({ ...theirs, impersonation: session.impersonation })
      .redirects(0)

    assert.equal(response.header('location'), '/login')
    assert.isFalse(await isOpen(client, response.session()))
  })

  test('signing in over an impersonation drops its mark', async ({ client, assert }) => {
    const { target, session } = await acting(client)

    const response = await client
      .post('/login')
      .json({ email: target.email, password: OLD })
      .withSession(session)
      .withCsrfToken()
      .redirects(0)

    assert.isUndefined(response.session().impersonation)
  })
})
