import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import PasswordResetService from '#auth/services/password_reset_service'
import { UserFactory } from '#auth/database/factories/user'
import { marker, taggedEmail } from '#tests/helpers/marker'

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
    const kept = await service.generateToken(renamed)
    await renamed.merge({ fullName: 'Renamed' }).save()
    assert.exists(await service.getToken(kept.token))

    for (const change of [
      { password: 'new-password-2' },
      { email: taggedEmail(marker('moved')) },
    ]) {
      const user = await UserFactory.create()
      const { token } = await service.generateToken(user)
      await user.merge(change).save()
      assert.isNull(await service.getToken(token))
    }
  })
})
