import { FatalError } from '@adonis-agora/durable'
import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import mail from '@adonisjs/mail/services/main'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'
import { DateTime } from 'luxon'

import { UserFactory } from '#auth/database/factories/user'
import ResetPasswordNotification from '#auth/mails/reset_password_notification'
import PasswordResetService from '#auth/services/password_reset_service'
import SendPasswordResetWorkflow, {
  type SendPasswordResetInput,
} from '#auth/workflows/send_password_reset_workflow'

const translations = {
  subject: 'Reset your password',
  title: 'Reset',
  subtitle: 'Use the link below.',
  actionBtn: 'Reset password',
  defaultMessage: 'Ignore it if you did not ask.',
}

test.group('SendPasswordResetWorkflow', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('mails the reset link to the user and records the in-app notice', async ({ assert }) => {
    using mails = mail.fake()
    // The reset mail signs a named route; only the functional suite's HTTP server commits them.
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSent(ResetPasswordNotification, (sent) => sent.message.hasTo(user.email))
    // The notice of the account category: whoever is signed in sees that a reset was asked for.
    const item = await user
      .inbox()
      .where('type', 'PasswordResetRequestedNotification')
      .firstOrFail()
    assert.equal(item.category, 'account')
    assert.equal(item.data.title, 'auth.notifications.password_reset_requested.title')
    assert.equal(item.data.body, 'auth.notifications.password_reset_requested.body')
    assert.equal(item.data.url, '/settings')
    // The notice says a reset was asked for; the link that performs it only goes by mail.
    assert.notInclude(JSON.stringify(item.data), issued.token)
  })

  test('a repeated request replaces the one notice instead of stacking another', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')
    const first = await user.inbox().firstOrFail()
    await first.merge({ readAt: DateTime.now() }).save()
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-2')

    await assertRunStatus(t.store, 'run-2', 'completed')
    mails.mails.assertSentCount(ResetPasswordNotification, 2)
    const items = await user.inbox().where('type', 'PasswordResetRequestedNotification')
    assert.lengthOf(items, 1)
    // One notice, unread again and back on top: the new request is news. A keyed
    // re-send is a new notification, under a new (newer) id.
    assert.notEqual(items[0].id, first.id)
    assert.isTrue(items[0].id > first.id)
    assert.isNull(items[0].readAt)
  })

  test('mails the link of its own token, and keeps the secret out of the run', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSent(ResetPasswordNotification, (sent) => {
      sent.message.assertHtmlIncludes(`/reset-password/${issued.token}`)
      return true
    })
    const run = await t.store.getRun('run-1')
    assert.deepEqual(run?.input, { userId: user.id, resetTokenId: issued.id, translations })
    const stored = [run, await t.store.listCheckpoints('run-1')]
    assert.notInclude(JSON.stringify(stored), issued.token)
  })

  test('a failed mail leaves no secret in the run', async ({ assert, cleanup }) => {
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)
    // Fatal, so the step fails without waiting on its retries.
    sinon.stub(mail, 'send').rejects(new FatalError('mail provider down'))
    cleanup(() => sinon.restore())

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    const stored = [await t.store.getRun('run-1'), await t.store.listCheckpoints('run-1')]
    assert.include(JSON.stringify(stored), 'mail provider down')
    assert.notInclude(JSON.stringify(stored), issued.token)
  })

  test('sends nothing once its token was replaced, even with a newer one valid', async () => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const old = await new PasswordResetService().generateToken(user)
    await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: old.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertNoneSent()
  })

  test('mails nothing for an expired token, but the notice that a reset was asked for still goes', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user, { hours: -1 })

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertNoneSent()
    const item = await user
      .inbox()
      .where('type', 'PasswordResetRequestedNotification')
      .firstOrFail()
    assert.notMatch(`${item.data.title} ${item.data.body}`, /mail/i)
  })

  test('ends quietly when the account was deleted', async () => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)
    await user.delete()

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertNoneSent()
  })

  test('a run stored before tokens went by id still mails its own link', async () => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, token: issued.token, translations }, 'run-1')
    await t.run(name, { userId: user.id, token: 'replaced-since', translations }, 'run-2')

    await assertRunStatus(t.store, 'run-2', 'completed')
    mails.mails.assertSentCount(ResetPasswordNotification, 1)
  })
})
