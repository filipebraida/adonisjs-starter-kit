import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import mail from '@adonisjs/mail/services/main'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'

import { UserFactory } from '#auth/database/factories/user'
import ResetPasswordNotification from '#auth/mails/reset_password_notification'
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

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, token: 'reset-token', translations }, 'run-1')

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
    assert.notInclude(JSON.stringify(item.data), 'reset-token')
  })

  test('a repeated request replaces the one notice instead of stacking another', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()

    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    await t.run(name, { userId: user.id, token: 'first-token', translations }, 'run-1')
    const first = await user.inbox().firstOrFail()
    await first.merge({ readAt: DateTime.now() }).save()
    await t.run(name, { userId: user.id, token: 'second-token', translations }, 'run-2')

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
})
