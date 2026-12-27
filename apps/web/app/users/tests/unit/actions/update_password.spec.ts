import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { test } from '@japa/runner'

import CurrentPasswordException from '#auth/exceptions/current_password_exception'
import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import UpdatePassword from '#users/actions/update_password'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { issueResetToken } from '#tests/helpers/reset_token'

test.group('UpdatePassword', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('changes the password and revokes the reset link still out', async ({ assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    const { token } = await issueResetToken(user)

    await new UpdatePassword().handle({
      target: user,
      currentPassword: 'old-password-1',
      password: 'new-password-2',
    })

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'new-password-2'))
    assert.isNull(await new PasswordResetService().getToken(token))
  })

  test('a failure after the write keeps the old password and the link', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    const { token } = await issueResetToken(user)
    // Raised once the update and its audit row are written: only a rollback undoes them.
    cleanup(
      emitter.on('audit:created', () => {
        throw new Error('fails after the write')
      })
    )

    await assert.rejects(
      () =>
        new UpdatePassword().handle({
          target: user,
          currentPassword: 'old-password-1',
          password: 'new-password-2',
        }),
      'fails after the write'
    )

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'old-password-1'))
    assert.exists(await new PasswordResetService().getToken(token))
  })
})

test.group('UpdatePassword, two at once', (group) => {
  group.each.setup(() => limiter.clear())

  test('the second change no longer knows the password', async ({ assert, cleanup }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    cleanup(() => user.delete())
    const change = (password: string) => () =>
      new UpdatePassword().handle({ target: user, currentPassword: 'old-password-1', password })

    const results = await contend(
      (trx) => User.query({ client: trx }).where('id', user.id).forUpdate(),
      [change('first-password-1'), change('second-password-2')]
    )

    const refused = results.filter((result) => result.status === 'rejected')
    assert.lengthOf(refused, 1)
    assert.instanceOf(refused[0].reason, CurrentPasswordException)
    const winner = results[0].status === 'fulfilled' ? 'first-password-1' : 'second-password-2'
    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, winner))
  })
})
