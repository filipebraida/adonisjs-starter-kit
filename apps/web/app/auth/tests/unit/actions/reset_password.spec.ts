import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import hash from '@adonisjs/core/services/hash'
import { DateTime } from 'luxon'
import { test } from '@japa/runner'

import ResetPassword from '#auth/actions/reset_password'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import ResetPasswordToken from '#auth/models/reset_password_token'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'

test.group('ResetPassword', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('changes the password and invalidates the token', async ({ db, assert }) => {
    const user = await UserFactory.create()
    const { token } = await new PasswordResetService().generateToken(user)

    const result = await new ResetPassword().handle({
      token,
      password: 'nova-senha-123',
      ip: '127.0.0.1',
    })

    assert.isNotNull(result)
    assert.equal(result!.id, user.id)

    await user.refresh()
    assert.isNotNull(user.password)
    assert.isTrue(await hash.verify(user.password!, 'nova-senha-123'))

    await db.assertMissing('reset_password_tokens', { user_id: user.id })
  })

  test('returns null when the token does not exist', async ({ assert }) => {
    const result = await new ResetPassword().handle({
      token: 'token-inexistente',
      password: 'irrelevante',
      ip: '127.0.0.1',
    })

    assert.isNull(result)
  })

  test('returns null when the token is expired', async ({ assert }) => {
    const user = await UserFactory.create()
    const { token } = await new PasswordResetService().generateToken(user)

    await ResetPasswordToken.query()
      .where('userId', user.id)
      .update({ expires_at: DateTime.now().minus({ hours: 1 }).toSQL() })

    const senhaOriginal = user.password

    const result = await new ResetPassword().handle({
      token,
      password: 'nova-senha-123',
      ip: '127.0.0.1',
    })

    assert.isNull(result)

    await user.refresh()
    assert.equal(user.password, senhaOriginal)
  })

  test('token can only be used once', async ({ assert }) => {
    const user = await UserFactory.create()
    const { token } = await new PasswordResetService().generateToken(user)

    const primeiro = await new ResetPassword().handle({
      token,
      password: 'senha-numero-1',
      ip: '127.0.0.1',
    })
    assert.isNotNull(primeiro)

    const segundo = await new ResetPassword().handle({
      token,
      password: 'senha-numero-2',
      ip: '127.0.0.1',
    })
    assert.isNull(segundo)

    await user.refresh()
    assert.isTrue(await hash.verify(user.password!, 'senha-numero-1'))
  })

  test('a failure after the password is written keeps the old one and the token', async ({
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
      () => new ResetPassword().handle({ token, password: 'new-password-2', ip: '127.0.0.1' }),
      'fails after the write'
    )

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'old-password-1'))
    assert.exists(await new PasswordResetService().getToken(token))
    assert.isEmpty(await persisted.audits().where('event', AUDIT_EVENTS.UPDATED))
  })
})

test.group('ResetPassword, two at once', () => {
  test('one link changes the password once', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const { token } = await new PasswordResetService().generateToken(user)
    const reset = (password: string) => () =>
      new ResetPassword().handle({ token, password, ip: '127.0.0.1' })

    const results = await contend(
      (trx) => User.query({ client: trx }).where('id', user.id).forUpdate(),
      [reset('first-password-1'), reset('second-password-2')]
    )

    const values = results.map((r) => (r.status === 'fulfilled' ? r.value : r.reason))
    const winner = values.findIndex((value) => value instanceof User)
    assert.isNull(values[1 - winner])
    const persisted = await User.findOrFail(user.id)
    const password = ['first-password-1', 'second-password-2'][winner]
    assert.isTrue(await hash.verify(persisted.password!, password))
    assert.isNull(await new PasswordResetService().getToken(token))
  })
})
