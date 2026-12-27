import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { issueResetToken } from '#tests/helpers/reset_token'

test.group('User model — email normalization', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('User.create normalizes email to lowercase and trims it', async ({ db }) => {
    const mark = marker('Fulano')
    const rawEmail = `  ${mark}@Example.TEST  `
    const user = await UserFactory.merge({ email: rawEmail }).create()

    await db.assertHas('users', { id: user.id, email: taggedEmail(mark) })
    await db.assertMissing('users', { id: user.id, email: rawEmail })
  })

  test('UserFactory produces a lowercase email even without an explicit override', async ({
    assert,
  }) => {
    const user = await UserFactory.create()

    assert.equal(user.email, user.email.toLowerCase())
  })

  test('email update normalizes too', async ({ db }) => {
    const user = await UserFactory.create()

    user.email = 'NOVO@EXAMPLE.TEST'
    await user.save()

    await db.assertHas('users', { id: user.id, email: 'novo@example.test' })
  })
})

test.group('User model — reset links', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('a new password or address revokes the reset link; other edits keep it', async ({
    assert,
  }) => {
    const service = new PasswordResetService()
    const renamed = await UserFactory.create()
    const kept = await issueResetToken(renamed)
    await renamed.merge({ fullName: 'Renamed' }).save()
    assert.exists(await service.getToken(kept.token))

    for (const change of [
      { password: 'new-password-2' },
      { email: taggedEmail(marker('moved')) },
    ]) {
      const user = await UserFactory.create()
      const { token } = await issueResetToken(user)
      await user.merge(change).save()
      assert.isNull(await service.getToken(token))
    }
  })
})

test.group('User model — session version', () => {
  const versionOf = async (user: User) => {
    const stored = await User.findOrFail(user.id)
    return stored.authVersion
  }

  test('a new password moves it by one; other edits leave it alone', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    assert.equal(await versionOf(user), 1)

    await user.merge({ fullName: 'Renamed', email: taggedEmail(marker('moved')) }).save()
    assert.equal(await versionOf(user), 1)

    await user.merge({ password: 'new-password-2' }).save()
    assert.equal(user.authVersion, 2)
    await user.merge({ fullName: 'Again' }).save()
    assert.equal(await versionOf(user), 2)
  })

  test('changes at the same time are all counted, also from stale copies', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const copies = await Promise.all([1, 2, 3].map(() => User.findOrFail(user.id)))

    const settled = await contend(
      (trx) => User.query({ client: trx }).where('id', user.id).forUpdate().firstOrFail(),
      copies.map((copy) => () => copy.endSessions())
    )

    assert.deepEqual(
      settled.map(({ status }) => status),
      ['fulfilled', 'fulfilled', 'fulfilled']
    )
    assert.equal(await versionOf(user), 4)
  })

  test('a password that is rolled back closes no session', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    cleanup(() => user.delete())

    await assert.rejects(
      () =>
        User.transaction(async (trx) => {
          const locked = await User.findOrFail(user.id, { client: trx })
          await locked.merge({ password: 'new-password-2' }).save()
          throw new Error('later step failed')
        }),
      'later step failed'
    )

    assert.equal(await versionOf(user), 1)
  })
})
