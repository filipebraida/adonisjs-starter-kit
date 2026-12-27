import encryption from '@adonisjs/core/services/encryption'
import { setWorkflowEngineResolver } from '@adonis-agora/durable'
import { createTestEngine } from '@adonis-agora/durable/testing'
import mail from '@adonisjs/mail/services/main'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import i18nManager from '@adonisjs/i18n/services/main'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import sinon from 'sinon'

import RequestPasswordReset from '#auth/actions/request_password_reset'
import ResetPasswordNotification from '#auth/mails/reset_password_notification'
import ResetPasswordToken from '#auth/models/reset_password_token'
import PasswordResetService from '#auth/services/password_reset_service'
import SendPasswordResetWorkflow, {
  type SendPasswordResetInput,
} from '#auth/workflows/send_password_reset_workflow'
import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { marker } from '#tests/helpers/marker'

test.group('RequestPasswordReset', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.teardown(() => sinon.restore())

  const i18n = () => i18nManager.locale(i18nManager.defaultLocale)

  test('schedules the mail that reaches the user', async ({ assert, cleanup }) => {
    using mails = mail.fake()
    // The reset mail signs a named route; only the functional suite's HTTP server commits them.
    router.commit()
    const user = await UserFactory.create()
    const t = createTestEngine()
    const { name, version } = SendPasswordResetWorkflow.workflow
    t.engine.register(name, version, (ctx, input) =>
      new SendPasswordResetWorkflow().run(ctx, input as SendPasswordResetInput)
    )
    setWorkflowEngineResolver(() => t.engine)
    cleanup(() => setWorkflowEngineResolver(undefined))

    await new RequestPasswordReset().handle({ email: user.email, i18n: i18n() })

    const [run] = await t.store.listRuns({})
    assert.exists(run)
    await t.engine.waitForRun(run.id)
    mails.mails.assertSent(ResetPasswordNotification, (sent) => sent.message.hasTo(user.email))
  })

  test('schedules the mail with a new token for a known email', async ({ assert }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()

    await new RequestPasswordReset().handle({ email: user.email, i18n: i18n() })

    const token = await ResetPasswordToken.query().where('userId', user.id).firstOrFail()
    assert.isTrue(token.expiresAt.diffNow('minutes').minutes > 30)
    sinon.assert.calledOnceWithMatch(dispatch, { userId: user.id, resetTokenId: token.id })
    const secret = new PasswordResetService().secretOf(token)
    assert.lengthOf(secret!, 40)
    assert.notInclude(JSON.stringify(dispatch.firstCall.args), secret!)
  })

  test('silent no-op when the email does not exist (does not leak the user)', async () => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')

    await new RequestPasswordReset().handle({
      email: 'nao-existe@example.test',
      i18n: i18n(),
    })

    sinon.assert.notCalled(dispatch)
  })

  test('a second request while the link is valid sends the same link, so it cancels none', async ({
    db,
    assert,
  }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()

    await new RequestPasswordReset().handle({ email: user.email, i18n: i18n() })
    const first = await ResetPasswordToken.query().where('userId', user.id).firstOrFail()

    await new RequestPasswordReset().handle({ email: user.email, i18n: i18n() })

    await db.assertHas('reset_password_tokens', { user_id: user.id }, 1)
    const current = await ResetPasswordToken.query().where('userId', user.id).firstOrFail()
    const service = new PasswordResetService()
    assert.equal(current.id, first.id)
    assert.equal(service.secretOf(current), service.secretOf(first))
    sinon.assert.calledTwice(dispatch)
  })

  test('a link whose key is gone cannot be sent again, so a new one is issued', async ({
    assert,
  }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()
    const service = new PasswordResetService()
    const lost = await service.generateToken(user)
    await lost
      .merge({ tokenEncrypted: encryption.encrypt('x', { purpose: 'not-this-one' }) })
      .save()

    await new RequestPasswordReset().handle({ email: user.email, i18n: i18n() })

    const [current, ...others] = await ResetPasswordToken.query().where('userId', user.id)
    assert.isEmpty(others)
    assert.notEqual(current.id, lost.id)
    assert.isNotNull(service.secretOf(current))
    sinon.assert.calledOnceWithMatch(dispatch, { resetTokenId: current.id })
  })
})

test.group('RequestPasswordReset, two at once', (group) => {
  group.each.teardown(() => sinon.restore())

  test('both requests mail the one link the user holds', async ({ assert, cleanup }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const i18n = i18nManager.locale(i18nManager.defaultLocale)
    const request = () => new RequestPasswordReset().handle({ email: user.email, i18n })

    const results = await contend(
      (trx) => User.query({ client: trx }).where('id', user.id).forUpdate(),
      [request, request]
    )

    assert.deepEqual(
      results.map(({ status }) => status),
      ['fulfilled', 'fulfilled']
    )
    const tokens = await ResetPasswordToken.query().where('userId', user.id)
    assert.lengthOf(tokens, 1)
    sinon.assert.calledTwice(dispatch)
    sinon.assert.alwaysCalledWithMatch(dispatch, { resetTokenId: tokens[0].id })
  })

  test('the database refuses a second token of the same user', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const tokens = user.related('resetPasswordTokens')
    const expiresAt = DateTime.now().plus({ hours: 1 })
    await tokens.create({ tokenHash: marker('one'), tokenEncrypted: 'x', expiresAt })

    await assert.rejects(
      () => tokens.create({ tokenHash: marker('two'), tokenEncrypted: 'x', expiresAt }),
      /reset_password_tokens_user_id_unique/
    )
  })
})
