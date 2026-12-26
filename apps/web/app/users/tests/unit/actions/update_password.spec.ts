import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import UpdatePassword from '#users/actions/update_password'
import { UserFactory } from '#auth/database/factories/user'

test.group('UpdatePassword', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('changes the password and revokes the reset link still out', async ({ assert }) => {
    const user = await UserFactory.create()
    const { token } = await new PasswordResetService().generateToken(user)

    await new UpdatePassword().handle({ target: user, password: 'new-password-2' })

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'new-password-2'))
    assert.isNull(await new PasswordResetService().getToken(token))
  })

  test('a failure after the write keeps the old password and the link', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    const { token } = await new PasswordResetService().generateToken(user)
    // Raised once the update and its audit row are written: only a rollback undoes them.
    cleanup(
      emitter.on('audit:created', () => {
        throw new Error('fails after the write')
      })
    )

    await assert.rejects(
      () => new UpdatePassword().handle({ target: user, password: 'new-password-2' }),
      'fails after the write'
    )

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'old-password-1'))
    assert.exists(await new PasswordResetService().getToken(token))
  })
})
