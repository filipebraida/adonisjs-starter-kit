import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import mail from '@adonisjs/mail/services/main'
import { test } from '@japa/runner'

import { UserFactory } from '#auth/database/factories/user'
import LinkIdentityNotification from '#auth/mails/link_identity_notification'
import SendIdentityLinkWorkflow, {
  type SendIdentityLinkInput,
} from '#auth/workflows/send_identity_link_workflow'

const translations = {
  subject: 'Confirm',
  title: 'Is this you?',
  subtitle: 'Someone signed in with Google.',
  actionBtn: 'Confirm',
  defaultMessage: 'Ignore it if it was not you.',
}

test.group('SendIdentityLinkWorkflow', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('mails a signed link, and keeps its signature out of the run', async ({ assert }) => {
    using mails = mail.fake()
    router.commit()
    const user = await UserFactory.create()

    const t = createTestEngine()
    const { name, version } = SendIdentityLinkWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendIdentityLinkWorkflow().run(ctx, input as SendIdentityLinkInput)
    )
    await t.run(name, { userId: user.id, nonce: 'a-nonce', translations }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSent(LinkIdentityNotification, (sent) => {
      sent.message.assertHtmlIncludes('/link-account/mail/a-nonce?signature=')
      return sent.message.hasTo(user.email)
    })
    const stored = [await t.store.getRun('run-1'), await t.store.listCheckpoints('run-1')]
    assert.notInclude(JSON.stringify(stored), 'signature')
  })
})
