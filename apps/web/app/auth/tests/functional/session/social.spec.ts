import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { providerAnswers } from '#tests/helpers/social'
import { sessionIdentity } from '#auth/services/session_user_provider'

test.group('Endpoint /:provider (social)', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.teardown(() => sinon.restore())

  test('GET /google/redirect delegates to ally.use(google).redirect()', async ({ client }) => {
    const redirect = sinon.spy()
    providerAnswers({ redirect })

    await client.get('/google/redirect').redirects(0)

    sinon.assert.calledOnce(redirect)
  })

  test('callback with accessDenied redirects to /sign-up with flash', async ({
    client,
    assert,
  }) => {
    providerAnswers({ accessDenied: true })

    const response = await client.get('/google/callback').redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/sign-up')
    response.assertFlashMessage('error', 'Sign-in with the provider was cancelled.')
  })

  test('callback with stateMisMatch redirects to /sign-up with flash', async ({
    client,
    assert,
  }) => {
    providerAnswers({ stateMisMatch: true })

    const response = await client.get('/google/callback').redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/sign-up')
    response.assertFlashMessage('error', 'The sign-in request expired. Try again.')
  })

  test('callback with hasError redirects to /sign-up with flash', async ({ client, assert }) => {
    providerAnswers({ hasError: true })

    const response = await client.get('/google/callback').redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/sign-up')
    response.assertFlashMessage('error', 'The provider could not sign you in. Try again.')
  })

  test('successful callback creates a new user, authenticates and goes to /dashboard', async ({
    client,
    db,
    assert,
  }) => {
    const email = taggedEmail(marker('social-novo'))
    providerAnswers({
      user: {
        email,
        name: 'Social Novo',
        avatarUrl: 'https://cdn/x.png',
      },
    })

    const response = await client.get('/google/callback').redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/dashboard')

    await db.assertHas('users', {
      email,
      full_name: 'Social Novo',
      avatar_url: 'https://cdn/x.png',
    })
    const user = await User.findByOrFail('email', email)
    assert.isNull(user.password)
    await db.assertHas('user_identities', { user_id: user.id, provider: 'google' }, 1)
    assert.equal(response.session().auth_web, sessionIdentity(user))
  })

  test('a linked identity opens its account, whatever the provider says of its e-mail', async ({
    db,
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const namesake = await UserFactory.create()
    await user.related('identities').create({ provider: 'google', providerUserId: '0042' })

    for (const said of [
      { email: user.email },
      { email: 'moved@example.test' },
      { email: 'moved@example.test', emailVerificationState: 'unverified' as const },
      { email: null },
      // Now the address of someone else's account here.
      { email: namesake.email },
    ]) {
      providerAnswers({ user: { id: '0042', ...said } })
      const response = await client.get('/google/callback').redirects(0)

      assert.equal(response.header('location'), '/dashboard')
      assert.equal(response.session().auth_web, sessionIdentity(user))
    }
    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.email, user.email)
    await db.assertHas('user_identities', { user_id: user.id }, 1)
  })

  test('the id is kept as the provider wrote it', async ({ client, db }) => {
    const email = taggedEmail(marker('leading-zero'))
    providerAnswers({ user: { id: '00118218391837482910934', email } })

    await client.get('/google/callback').redirects(0)

    await db.assertHas('user_identities', { provider_user_id: '00118218391837482910934' }, 1)
  })

  test('an e-mail the provider did not verify opens and creates no account', async ({
    client,
    assert,
  }) => {
    const existing = await UserFactory.create()
    const unknown = taggedEmail(marker('social-unverified'))

    for (const user of [
      { email: existing.email, emailVerificationState: 'unverified' as const },
      { email: unknown, emailVerificationState: 'unverified' as const },
      { email: unknown, emailVerificationState: 'unsupported' as const },
      { email: null, emailVerificationState: 'verified' as const },
    ]) {
      providerAnswers({ user })
      const response = await client.get('/google/callback').redirects(0)

      assert.equal(response.header('location'), '/sign-up')
      assert.isUndefined(response.session().auth_web)
      response.assertFlashMessage(
        'error',
        'The provider has not verified your e-mail. Verify it there, or sign up with a password.'
      )
    }
    assert.isNull(await User.findBy('email', unknown))
  })
})
