import { setWorkflowEngineResolver } from '@adonis-agora/durable'
import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import emitter from '@adonisjs/core/services/emitter'
import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import type { BaseMail } from '@adonisjs/mail'
import mail from '@adonisjs/mail/services/main'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import { ROLES } from '#auth/enums/role'
import SecurityNoticeNotification from '#auth/mails/security_notice_notification'
import User from '#auth/models/user'
import SendSecurityNoticeWorkflow, {
  type SendSecurityNoticeInput,
} from '#auth/workflows/send_security_notice_workflow'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'
import { issueResetToken } from '#tests/helpers/reset_token'
import { providerAnswers } from '#tests/helpers/social'

const OLD = 'old-password-1'
const NEW = { password: 'new-password-2', passwordConfirmation: 'new-password-2' }

/** The test engine in place of the app's: the event, its listener and the workflow are the real ones. */
function engine() {
  const t = createTestEngine()
  const { name, version } = SendSecurityNoticeWorkflow.workflow
  t.engine.register(name, version, (ctx, input) =>
    new SendSecurityNoticeWorkflow().run(ctx, input as SendSecurityNoticeInput)
  )
  setWorkflowEngineResolver(() => t.engine)
  /** Every run there is, finished. */
  const runs = async () => {
    const listed = await t.store.listRuns({})
    await Promise.all(listed.map((run) => t.engine.waitForRun(run.id)))
    return t.store.listRuns({})
  }
  return { t, runs }
}

/** What was mailed: to whom, and which lines the body has. */
const mailed = (sentMails: BaseMail[]) =>
  sentMails.map((sent) => {
    const { to, html, subject } = sent.message.toJSON().message
    return { to, subject, html: String(html) }
  })

const account = (attributes: Partial<User> = {}) =>
  UserFactory.merge({ password: OLD, ...attributes }).create()

test.group('Security notices', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => {
    setWorkflowEngineResolver(undefined)
    sinon.restore()
  })

  test('a provider linked to an account is told once; using it is not', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const user = await account()
    providerAnswers({ user: { id: marker('Google'), email: user.email } })

    const asked = await client.get('/google/callback').redirects(0)
    const confirm = (currentPassword: string) =>
      client
        .post('/link-account')
        .withSession(asked.session())
        .withCsrfToken()
        .redirects(0)
        .json({ currentPassword })
    await confirm('a-guess')
    assert.isEmpty(await runs())

    await confirm(OLD)
    await runs()
    await client.get('/google/callback').redirects(0)

    assert.lengthOf(await runs(), 1)
    const [notice, ...others] = mailed(mails.mails.sent())
    assert.isEmpty(others)
    assert.deepEqual(notice.to, [user.email])
    assert.include(notice.html, 'Google was linked')
  })

  test('an account created with a provider is told nothing of the link', async ({
    client,
    assert,
    db,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const email = taggedEmail(marker('New'))
    providerAnswers({ user: { email } })

    await client.get('/google/callback').redirects(0)

    await db.assertHas('users', { email }, 1)
    assert.isEmpty(await runs())
    mails.mails.assertNoneSent()
  })

  test('a provider unlinked is told; a refused or repeated request is not', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const user = await account()
    await user.related('identities').create({ provider: 'google', providerUserId: marker('Id') })
    const disconnect = async (currentPassword: string) =>
      client
        .delete('/settings/identities/google')
        .json({ currentPassword })
        .loginAs(await User.findOrFail(user.id))
        .withCsrfToken()
        .redirects(0)

    await disconnect('a-guess')
    assert.isEmpty(await runs())
    await disconnect(OLD)
    await disconnect(OLD)

    assert.lengthOf(await runs(), 1)
    const [notice] = mailed(mails.mails.sent())
    assert.deepEqual(notice.to, [user.email])
    assert.include(notice.html, 'Google was unlinked')
  })

  test('one’s own new password is told, even with the notification mails off', async ({
    client,
    assert,
    db,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const user = await account()
    await client
      .post('/_notifications/preferences')
      .json({ preferences: { team: { mail: false } } })
      .loginAs(user)
      .withCsrfToken()
    await db.assertHas('inbox_preferences', {
      notifiable_id: String(user.id),
      channel: 'mail',
      enabled: false,
    })

    await client
      .put('/settings/password')
      .json({ currentPassword: OLD, ...NEW })
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)

    await runs()
    const [notice, ...others] = mailed(mails.mails.sent())
    assert.isEmpty(others)
    assert.deepEqual(notice.to, [user.email])
    assert.include(notice.html, 'The password was changed.')
    assert.include(notice.html, `${DateTime.utc().year}`)
    assert.include(notice.html, '/forgot-password')
  })

  test('a full recovery is one message, with no secret in it nor in its run', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const user = await account({ locale: 'pt' })
    const providerUserId = marker('Id')
    await user.related('identities').create({ provider: 'google', providerUserId })
    const { token } = await issueResetToken(user)

    await client
      .post(`/reset-password/${token}`)
      .json({ ...NEW, unlinkIdentities: true })
      .withCsrfToken()
      .redirects(0)

    const [run, ...otherRuns] = await runs()
    assert.isEmpty(otherRuns)
    const [notice, ...others] = mailed(mails.mails.sent())
    assert.isEmpty(others)
    assert.equal(notice.subject, 'O acesso à sua conta mudou')
    assert.include(notice.html, 'Uma senha nova foi criada')
    assert.include(notice.html, 'Google foi desvinculado')

    const persisted = await User.findOrFail(user.id)
    const secrets = [token, NEW.password, persisted.password!, providerUserId]
    const written = [JSON.stringify(run), notice.html]
    for (const text of written) {
      for (const secret of secrets) assert.notInclude(text, secret)
    }
    assert.notInclude(JSON.stringify(run), user.email)
  })

  test('the first password of an invitation is not a change to tell', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const invited = await UserFactory.merge({ password: null }).create()
    const { token } = await issueResetToken(invited)

    await client.post(`/reset-password/${token}`).json(NEW).withCsrfToken().redirects(0)

    await invited.refresh()
    assert.isNotNull(invited.password)
    assert.isEmpty(await runs())
    mails.mails.assertNoneSent()
  })

  test('an e-mail changed by an admin is told at both addresses, neither naming the other', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const admin = await account()
    await withRole(admin, ROLES.ADMIN)
    const user = await account()
    await withRole(user, ROLES.USER)
    const before = user.email
    const after = taggedEmail(marker('After'))
    const edit = (body: object) =>
      client
        .put(`/users/${user.id}`)
        .json({ fullName: 'Renamed', email: before, role: ROLES.USER, ...body })
        .loginAs(admin)
        .withCsrfToken()
        .redirects(0)

    await edit({})
    assert.isEmpty(await runs())
    await edit({ email: after, ...NEW })

    const [run, ...otherRuns] = await runs()
    assert.isEmpty(otherRuns)
    const sent = mailed(mails.mails.sent())
    assert.deepEqual(
      sent.map(({ to }) => to),
      [[before], [after]]
    )
    for (const { html } of sent) {
      assert.include(html, 'The e-mail that signs in was changed.')
      assert.include(html, 'The password was changed.')
      assert.notInclude(html, before)
      assert.notInclude(html, after)
      assert.notInclude(html, admin.email)
    }
    const [toPrevious, toCurrent] = sent
    assert.include(toPrevious.html, 'This address no longer signs in')
    assert.notInclude(toPrevious.html, '/forgot-password')
    assert.include(toCurrent.html, '/forgot-password')
    assert.notInclude(JSON.stringify(run), before)
    assert.notInclude(JSON.stringify(run), after)
  })

  test('a change rolled back is told to nobody', async ({ client, assert, cleanup }) => {
    using mails = mail.fake()
    const { runs } = engine()
    const user = await account()
    // Raised once the update and its audit row are written: only a rollback undoes them.
    cleanup(
      emitter.on('audit:created', () => {
        throw new Error('fails after the write')
      })
    )

    await client
      .put('/settings/password')
      .json({ currentPassword: OLD, ...NEW })
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)

    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.password, user.password)
    assert.isEmpty(await runs())
    mails.mails.assertNoneSent()
  })

  test('a notice that cannot be scheduled leaves the change done, and is logged', async ({
    client,
    assert,
  }) => {
    const failure = new Error('engine down')
    sinon.stub(SendSecurityNoticeWorkflow, 'dispatch').rejects(failure)
    const error = sinon.stub(logger, 'error')
    const user = await account()

    const response = await client
      .put('/settings/password')
      .json({ currentPassword: OLD, ...NEW })
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assert.isUndefined(response.flashMessage('inputErrorsBag'))
    const persisted = await User.findOrFail(user.id)
    assert.notEqual(persisted.password, user.password)
    assert.isTrue(error.calledOnce)
    assert.deepEqual(error.firstCall.args[0] as unknown as object, {
      err: failure,
      userId: user.id,
    })
  })

  test('one address refusing the mail does not keep the other from it, and fails the run', async ({
    assert,
  }) => {
    using mails = mail.fake()
    sinon.stub(SendSecurityNoticeWorkflow, 'mailRetries').value({ retries: 1 })
    const error = sinon.stub(logger, 'error')
    const user = await account()
    const before = taggedEmail(marker('Before'))
    const send = mails.send.bind(mails)
    mails.send = (async (sent: SecurityNoticeNotification) => {
      await sent.buildWithContents()
      const { to } = sent.message.toJSON().message
      if (JSON.stringify(to).includes(before)) {
        throw Object.assign(new Error(`550 <${before}>`), { responseCode: 550, rejected: [before] })
      }
      return send(sent)
    }) as typeof mails.send
    const { t, runs } = engine()

    await emitter.emit('user:access_changed', {
      user,
      changes: [{ kind: 'email_changed' }],
      previousEmail: before,
    })

    const [run] = await runs()
    await assertRunStatus(t.store, run.id, 'failed')
    mails.mails.assertSent(SecurityNoticeNotification, (sent) => sent.message.hasTo(user.email))
    assert.deepEqual(error.firstCall.args[0] as unknown as object, {
      userId: user.id,
      recipient: 'previous',
      reason: { name: 'Error', responseCode: 550 },
    })
    const kept = [run, await t.store.listCheckpoints(run.id), error.args]
    assert.notInclude(JSON.stringify(kept), before)
  })
})
