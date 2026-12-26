import { FatalError } from '@adonis-agora/durable'
import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import mail from '@adonisjs/mail/services/main'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import PasswordResetService from '#auth/services/password_reset_service'
import WelcomeNotification from '#users/mails/welcome_notification'
import SendWelcomeWorkflow, { type SendWelcomeInput } from '#users/workflows/send_welcome_workflow'

const translations = {
  subject: 'Welcome!',
  title: 'Welcome, Alice',
  subtitle: 'Set your password to sign in.',
  actionBtn: 'Set password',
  defaultMessage: 'Enjoy!',
}

test.group('SendWelcomeWorkflow', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('mails the invite and records the in-app notification', async ({ assert }) => {
    using mails = mail.fake()
    // The welcome mail signs a named route; only the functional suite's HTTP server commits them.
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user, { days: 7 })

    const t = createTestEngine()
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSent(WelcomeNotification, (sent) => sent.message.hasTo(user.email))
    const item = await user.inbox().where('type', 'UserWelcomeNotification').firstOrFail()
    assert.equal(item.notifiableId, String(user.id))
    assert.equal(item.data.title, translations.title)
    assert.equal(item.data.url, '/settings')
  })

  test('mails the link of its own token, and keeps the secret out of the run', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)

    const t = createTestEngine()
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSent(WelcomeNotification, (sent) => {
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
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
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
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: old.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertNoneSent()
  })

  test('mails nothing for an expired token, but the welcome in the inbox still goes', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user, { hours: -1 })

    const t = createTestEngine()
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
    )
    await t.run(name, { userId: user.id, resetTokenId: issued.id, translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertNoneSent()
    const item = await user.inbox().where('type', 'UserWelcomeNotification').firstOrFail()
    assert.notMatch(`${item.data.title} ${item.data.body}`, /mail/i)
  })

  test('ends quietly when the account was deleted', async () => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()
    const issued = await new PasswordResetService().generateToken(user)
    await user.delete()

    const t = createTestEngine()
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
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
    const { name, version } = SendWelcomeWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendWelcomeWorkflow().run(ctx, input as SendWelcomeInput)
    )
    await t.run(name, { userId: user.id, token: issued.token, translations }, 'run-1')
    await t.run(name, { userId: user.id, token: 'replaced-since', translations }, 'run-2')

    await assertRunStatus(t.store, 'run-2', 'completed')
    mails.mails.assertSentCount(WelcomeNotification, 1)
  })
})
