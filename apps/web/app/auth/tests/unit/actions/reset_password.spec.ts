import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import hash from '@adonisjs/core/services/hash'
import { DateTime } from 'luxon'
import { test } from '@japa/runner'

import ResetPassword from '#auth/actions/reset_password'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import type { SocialProvider } from '#auth/enums/social_provider'
import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import ResetPasswordToken from '#auth/models/reset_password_token'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { marker } from '#tests/helpers/marker'
import { issueResetToken } from '#tests/helpers/reset_token'

test.group('ResetPassword', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('changes the password and invalidates the token', async ({ db, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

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
    const { token } = await issueResetToken(user)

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
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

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
    const { token } = await issueResetToken(user)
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

  test('a plain recovery keeps what a provider opens', async ({ assert, db }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    await user.related('identities').create({ provider: 'google', providerUserId: marker('Id') })
    const { token } = await issueResetToken(user)

    await new ResetPassword().handle({ token, password: 'new-password-2', ip: '127.0.0.1' })

    await db.assertHas('user_identities', { user_id: user.id }, 1)
    assert.isEmpty(await user.audits().where('event', AUDIT_EVENTS.IDENTITY_UNLINKED))
  })

  test('a full recovery leaves the new password as the only way in', async ({ assert, db }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: null }).create()
    const bystander = await UserFactory.create()
    await user.related('identities').create({ provider: 'google', providerUserId: marker('Id') })
    // Only one provider is configured; the table takes as many as there are.
    await user
      .related('identities')
      .create({ provider: 'another' as SocialProvider, providerUserId: marker('Id') })
    await bystander
      .related('identities')
      .create({ provider: 'google', providerUserId: marker('Id') })
    const { token } = await issueResetToken(user)

    await new ResetPassword().handle({
      token,
      password: 'new-password-2',
      unlinkIdentities: true,
      ip: '127.0.0.1',
    })

    await db.assertMissing('user_identities', { user_id: user.id })
    await db.assertHas('user_identities', { user_id: bystander.id }, 1)
    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'new-password-2'))
    assert.equal(persisted.authVersion, user.authVersion + 1)
    const unlinked = await user.audits().where('event', AUDIT_EVENTS.IDENTITY_UNLINKED)
    assert.sameDeepMembers(
      unlinked.map(({ oldValues }) => oldValues),
      [{ provider: 'google' }, { provider: 'another' }]
    )
  })

  test('with nothing linked, asking for it records nothing', async ({ assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

    const result = await new ResetPassword().handle({
      token,
      password: 'new-password-2',
      unlinkIdentities: true,
      ip: '127.0.0.1',
    })

    assert.equal(result?.id, user.id)
    assert.isEmpty(await user.audits().where('event', AUDIT_EVENTS.IDENTITY_UNLINKED))
  })

  test('a failure while unlinking keeps the password, the link and the identity', async ({
    assert,
    cleanup,
    db,
  }) => {
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    await user.related('identities').create({ provider: 'google', providerUserId: marker('Id') })
    const { token } = await issueResetToken(user)
    // Raised by the last write of all, after the password and the row are gone.
    cleanup(
      emitter.on('audit:created', ({ audit }) => {
        if (audit.event === AUDIT_EVENTS.IDENTITY_UNLINKED) throw new Error('fails while unlinking')
      })
    )

    await assert.rejects(
      () =>
        new ResetPassword().handle({
          token,
          password: 'new-password-2',
          unlinkIdentities: true,
          ip: '127.0.0.1',
        }),
      'fails while unlinking'
    )

    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, 'old-password-1'))
    assert.equal(persisted.authVersion, user.authVersion)
    assert.exists(await new PasswordResetService().getToken(token))
    await db.assertHas('user_identities', { user_id: user.id }, 1)
  })

  test('a link already used disconnects nothing', async ({ assert, db }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    await user.related('identities').create({ provider: 'google', providerUserId: marker('Id') })
    const { token } = await issueResetToken(user)
    await new ResetPassword().handle({ token, password: 'first-password-1', ip: '127.0.0.1' })

    const again = await new ResetPassword().handle({
      token,
      password: 'second-password-2',
      unlinkIdentities: true,
      ip: '127.0.0.1',
    })

    assert.isNull(again)
    await db.assertHas('user_identities', { user_id: user.id }, 1)
  })
})

test.group('ResetPassword, two at once', () => {
  test('one link changes the password once', async ({ assert, cleanup }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const { token } = await issueResetToken(user)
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
