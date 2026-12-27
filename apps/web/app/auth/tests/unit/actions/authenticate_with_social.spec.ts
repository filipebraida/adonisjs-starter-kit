import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import AuthenticateWithSocial from '#auth/actions/authenticate_with_social'
import { UserFactory } from '#auth/database/factories/user'
import User from '#auth/models/user'
import UserIdentity from '#auth/models/user_identity'
import { marker, taggedEmail } from '#tests/helpers/marker'

const socialUser = (id: string, verifiedEmail: string | null) => ({
  id,
  verifiedEmail,
  name: 'Google User',
  avatarUrl: 'https://cdn.google/x.png',
})

test.group('AuthenticateWithSocial', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('an account with the same e-mail is neither opened nor linked', async ({ assert }) => {
    const existing = await UserFactory.create()

    const result = await new AuthenticateWithSocial().handle({
      provider: 'google',
      socialUser: socialUser('new-identity', `  ${existing.email.toUpperCase()} `),
      locale: 'en',
    })

    assert.equal(result.outcome, 'confirm')
    assert.isEmpty(await existing.related('identities').query())
    assert.lengthOf(await User.query().where('email', existing.email), 1)
  })

  test('creates the account with its identity, and without a password', async ({ db, assert }) => {
    const email = taggedEmail(marker('novo-social'))

    const result = await new AuthenticateWithSocial().handle({
      provider: 'google',
      socialUser: socialUser('first-time', email),
      locale: 'pt',
    })

    assert.equal(result.outcome, 'signed_in')
    const user = await User.findByOrFail('email', email)
    await db.assertHas('users', {
      id: user.id,
      full_name: 'Google User',
      avatar_url: 'https://cdn.google/x.png',
      locale: 'pt',
    })
    assert.isNull(user.password)
    await db.assertHas('user_identities', { user_id: user.id, provider_user_id: 'first-time' }, 1)
  })
})

test.group('AuthenticateWithSocial, two at once', () => {
  test('the first sign in, twice at the same time, creates one account', async ({
    assert,
    cleanup,
  }) => {
    const email = taggedEmail(marker('twice'))
    cleanup(async () => {
      const created = await User.findBy('email', email)
      await created?.delete()
    })
    const id = marker('same')
    const signIn = () =>
      new AuthenticateWithSocial().handle({
        provider: 'google',
        socialUser: socialUser(id, email),
        locale: 'en',
      })

    const results = await Promise.all([signIn(), signIn(), signIn()])

    const user = await User.findByOrFail('email', email)
    assert.deepEqual(
      results.map((result) => result.outcome === 'signed_in' && result.user.id),
      [user.id, user.id, user.id]
    )
    assert.lengthOf(await UserIdentity.query().where('userId', user.id), 1)
  })
})
