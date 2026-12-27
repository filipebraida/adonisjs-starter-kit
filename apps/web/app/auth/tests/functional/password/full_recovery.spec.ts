import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import type { SessionData } from '@adonisjs/session/types'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import ResetPasswordToken from '#auth/models/reset_password_token'
import User from '#auth/models/user'
import { marker } from '#tests/helpers/marker'
import { issueResetToken } from '#tests/helpers/reset_token'
import { providerAnswers } from '#tests/helpers/social'

const NEW = { password: 'new-password-2', passwordConfirmation: 'new-password-2' }

/** Comes back from the provider in a browser of its own: what it returns is that browser's session. */
async function withGoogle(client: ApiClient, user: User, id: string) {
  providerAnswers({ user: { id, email: user.email } })
  const response = await client.get('/google/callback').redirects(0)
  return { location: response.header('location'), session: response.session() }
}

async function isOpen(client: ApiClient, session: SessionData): Promise<boolean> {
  const response = await client.get('/settings').withSession(session).redirects(0)
  return response.status() === 200
}

const recover = (client: ApiClient, token: string, body: object = {}) =>
  client
    .post(`/reset-password/${token}`)
    .withCsrfToken()
    .redirects(0)
    .json({ ...NEW, ...body })

/** An account only a provider opens, with the identity that opens it. */
async function socialAccount() {
  const user = await UserFactory.merge({ password: null }).create()
  const id = marker('Google')
  await user.related('identities').create({ provider: 'google', providerUserId: id })
  return { user, id }
}

test.group('Recovery of an account with linked identities', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => {
    sinon.restore()
  })

  test('the page offers to disconnect only when there is something to', async ({ client }) => {
    const { user } = await socialAccount()
    const invited = await UserFactory.merge({ password: null }).create()

    for (const [holder, hasLinkedAccounts] of [
      [user, true],
      [invited, false],
    ] as const) {
      const { token } = await issueResetToken(holder)
      const page = await client.get(`/reset-password/${token}`).withInertia()
      page.assertInertiaPropsContains({ token, hasLinkedAccounts })
    }
  })

  test('a plain recovery leaves the provider opening the account', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const { user, id } = await socialAccount()
    const { session: before } = await withGoogle(client, user, id)
    const { token } = await issueResetToken(user)

    await recover(client, token)

    assert.isFalse(await isOpen(client, before))
    const { session } = await withGoogle(client, user, id)
    assert.isTrue(await isOpen(client, session))
  })

  test('a full one closes every other way in, and the new password opens it', async ({
    client,
    assert,
    db,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const { user, id } = await socialAccount()
    await User.accessTokens.create(user)
    const { session: open } = await withGoogle(client, user, id)
    assert.isTrue(await isOpen(client, open))
    // Someone else's Google, halfway through linking when the owner recovers the account.
    const { session: halfway } = await withGoogle(client, user, marker('Other'))
    assert.exists(halfway.identity_link)
    const { token } = await issueResetToken(user)

    // What a ticked checkbox sends.
    const response = await recover(client, token, { unlinkIdentities: 'on' })

    assert.equal(response.header('location'), '/login')
    assert.isFalse(await isOpen(client, response.session()))
    assert.isFalse(await isOpen(client, open))
    assert.isEmpty(await User.accessTokens.all(user))
    await db.assertMissing('user_identities', { user_id: user.id })

    await client
      .post('/link-account')
      .withSession(halfway)
      .withCsrfToken()
      .redirects(0)
      .json({ currentPassword: NEW.password })
    await db.assertMissing('user_identities', { user_id: user.id })

    // The same Google account, with the same e-mail, is a stranger now.
    const back = await withGoogle(client, user, id)
    assert.equal(back.location, '/link-account')
    assert.isFalse(await isOpen(client, back.session))

    const signIn = await client
      .post('/login')
      .json({ email: user.email, password: NEW.password })
      .withCsrfToken()
      .redirects(0)
    assert.isTrue(await isOpen(client, signIn.session()))
  })

  test('an expired link disconnects nothing and closes no session', async ({
    client,
    assert,
    db,
  }) => {
    const { user, id } = await socialAccount()
    const { session } = await withGoogle(client, user, id)
    const { token } = await issueResetToken(user)
    await ResetPasswordToken.query()
      .where('userId', user.id)
      .update({ expires_at: DateTime.now().minus({ hours: 1 }).toSQL() })

    const response = await recover(client, token, { unlinkIdentities: true })

    assert.equal(response.header('location'), '/forgot-password')
    await db.assertHas('user_identities', { user_id: user.id }, 1)
    assert.isTrue(await isOpen(client, session))
  })

  test('a choice that is not one is refused, and nothing changes', async ({ client, db }) => {
    const { user } = await socialAccount()
    const { token } = await issueResetToken(user)

    const response = await recover(client, token, { unlinkIdentities: 'maybe' }).accept('json')

    response.assertStatus(422)
    await db.assertHas('user_identities', { user_id: user.id }, 1)
    await db.assertHas('users', { id: user.id, password: null })
  })
})
