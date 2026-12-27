import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import type { SessionData } from '@adonisjs/session/types'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import { sessionIdentity } from '#auth/services/session_user_provider'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'
import { impersonating } from '#tests/helpers/session'
import { providerAnswers } from '#tests/helpers/social'

const currentPassword = 'their-password-1'

const ask = (client: ApiClient, user: User, body: object = { currentPassword }) =>
  client.post('/settings/identities/google').loginAs(user).withCsrfToken().redirects(0).json(body)

const removeGoogle = (client: ApiClient, user: User, body: object = { currentPassword }) =>
  client.delete('/settings/identities/google').loginAs(user).withCsrfToken().redirects(0).json(body)

const comeBack = (client: ApiClient, session: SessionData) =>
  client.get('/google/callback').withSession(session).redirects(0)

test.group('Linked accounts in the settings', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => {
    sinon.restore()
  })

  const account = () => UserFactory.merge({ password: currentPassword }).create()

  test('links the account chosen at the provider, whatever its e-mail', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const email = taggedEmail(marker('work'))
    const user = await account()
    const before = await client.get('/settings').loginAs(user).withInertia()
    assert.deepEqual(before.inertiaProps.identities, [{ provider: 'google', linkedAt: null }])

    const asked = await ask(client, user)
    assert.equal(asked.header('location'), '/google/redirect')
    providerAnswers({ user: { id: 'work', email } })
    const back = await comeBack(client, asked.session())

    assert.equal(back.header('location'), '/settings')
    assert.equal(back.session().auth_web, sessionIdentity(user))
    const [linked] = await user.related('identities').query()
    assert.equal(linked.providerUserId, 'work')
    assert.isNull(await User.findBy('email', email))
    const after = await client.get('/settings').loginAs(user).withInertia()
    assert.isNotNull(after.inertiaProps.identities[0].linkedAt)
    assert.notInclude(JSON.stringify(after.inertiaProps), '"work"')
  })

  test('without the current password nothing starts', async ({ client, assert }) => {
    const user = await account()

    for (const body of [{}, { currentPassword: 'a-guess' }]) {
      const response = await ask(client, user, body)
      assert.property(response.flashMessage('inputErrorsBag'), 'currentPassword')
      assert.isUndefined(response.session().identity_link)
    }
  })

  test('a cancelled consent links nothing and comes back to the settings', async ({
    client,
    assert,
  }) => {
    const user = await account()
    const asked = await ask(client, user)
    providerAnswers({ accessDenied: true })

    const back = await comeBack(client, asked.session())

    assert.equal(back.header('location'), '/settings')
    assert.isUndefined(back.session().identity_link)
    assert.isEmpty(await user.related('identities').query())
  })

  test('the answer links only the account that asked, still signed in as itself', async ({
    client,
    assert,
  }) => {
    const user = await account()
    const other = await account()
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const asked = await ask(client, user)
    const intent = asked.session()
    const email = taggedEmail(marker('late'))
    providerAnswers({ user: { id: 'late', email } })

    for (const session of [
      { identity_link: intent.identity_link },
      { ...intent, auth_web: sessionIdentity(other) },
      { ...intent, ...impersonating(admin, user) },
      { ...intent, identity_link: { ...intent.identity_link, expiresAt: Date.now() - 1 } },
    ]) {
      await comeBack(client, session)
      for (const nobody of [user, other, admin]) {
        assert.isEmpty(await nobody.related('identities').query())
      }
    }
    assert.isNull(await User.findBy('email', email))
  })

  test('refuses an identity that opens another account, and a second one of the provider', async ({
    client,
    assert,
  }) => {
    const owner = await account()
    await owner.related('identities').create({ provider: 'google', providerUserId: 'theirs' })
    const user = await account()

    const asked = await ask(client, user)
    providerAnswers({ user: { id: 'theirs' } })
    await comeBack(client, asked.session())
    assert.isEmpty(await user.related('identities').query())

    const again = await ask(client, owner)
    providerAnswers({ user: { id: 'a-second-one' } })
    await comeBack(client, again.session())
    const kept = await owner.related('identities').query()
    assert.deepEqual(
      kept.map(({ providerUserId }) => providerUserId),
      ['theirs']
    )
  })

  test('unlinking closes the other sessions, keeps this one, the password and the API tokens', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await account()
    await user.related('identities').create({ provider: 'google', providerUserId: 'mine' })
    await User.accessTokens.create(user)
    providerAnswers({ user: { id: 'mine' } })
    const elsewhere = await client.get('/google/callback').redirects(0)

    const response = await removeGoogle(client, user)

    assert.isEmpty(await user.related('identities').query())
    const here = await client.get('/settings').withSession(response.session()).redirects(0)
    here.assertStatus(200)
    const closed = await client.get('/settings').withSession(elsewhere.session()).redirects(0)
    assert.equal(closed.header('location'), '/login')
    assert.lengthOf(await User.accessTokens.all(user), 1)
    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.password, user.password)
    const audit = await user.audits().where('event', AUDIT_EVENTS.IDENTITY_UNLINKED).firstOrFail()
    assert.deepEqual(audit.oldValues, { provider: 'google' })
  })

  test('the only way in is never unlinked, nor any without the password', async ({
    db,
    client,
    assert,
  }) => {
    const social = await UserFactory.merge({ password: null }).create()
    const user = await account()
    for (const one of [social, user]) {
      await one.related('identities').create({ provider: 'google', providerUserId: `g-${one.id}` })
    }

    const lastOne = await removeGoogle(client, social)
    assert.deepEqual(lastOne.flashMessage('inputErrorsBag').currentPassword, [
      'This account has no password yet. Ask for a link in the settings to set one.',
    ])
    const guess = await removeGoogle(client, user, { currentPassword: 'a-guess' })
    assert.property(guess.flashMessage('inputErrorsBag'), 'currentPassword')

    for (const one of [social, user]) {
      await db.assertHas('user_identities', { user_id: one.id }, 1)
      const persisted = await User.findOrFail(one.id)
      assert.equal(persisted.authVersion, 1)
    }
  })

  test('an impersonated session neither links nor unlinks, even with the password', async ({
    db,
    client,
    assert,
  }) => {
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const target = await account()
    await target.related('identities').create({ provider: 'google', providerUserId: 'target' })
    const session = impersonating(admin, target)

    const linking = await ask(client, target).withSession(session)
    assertForbiddenRedirect(linking)
    assert.isUndefined(linking.session().identity_link)
    assertForbiddenRedirect(await removeGoogle(client, target).withSession(session))

    await db.assertHas('user_identities', { user_id: target.id }, 1)
    const page = await client.get('/settings').loginAs(target).withSession(session).withInertia()
    assert.isFalse(page.inertiaProps.can.manageIdentities)
  })
})
