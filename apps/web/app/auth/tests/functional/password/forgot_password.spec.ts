import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { test } from '@japa/runner'
import sinon from 'sinon'

import ResetPasswordToken from '#auth/models/reset_password_token'
import SendPasswordResetWorkflow from '#auth/workflows/send_password_reset_workflow'
import { UserFactory } from '#auth/database/factories/user'
import { marker } from '#tests/helpers/marker'
import PasswordResetService from '#auth/services/password_reset_service'

test.group('Endpoint /forgot-password', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => sinon.restore())

  test('generates a token and schedules the mail for a registered email', async ({
    client,
    assert,
  }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()

    const response = await client
      .post('/forgot-password')
      .redirects(0)
      .withCsrfToken()
      .json({ email: user.email })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/forgot-password')

    sinon.assert.calledOnce(dispatch)

    const token = await ResetPasswordToken.query().where('userId', user.id).firstOrFail()
    assert.isNotNull(new PasswordResetService().secretOf(token))
  })

  test('answers an unknown e-mail exactly as a registered one, and sends nothing', async ({
    client,
    assert,
  }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()

    const known = await client
      .post('/forgot-password')
      .redirects(0)
      .withCsrfToken()
      .json({ email: user.email })
    sinon.assert.calledOnce(dispatch)

    const unknown = await client
      .post('/forgot-password')
      .redirects(0)
      .withCsrfToken()
      .json({ email: 'missing@example.test' })

    sinon.assert.calledOnce(dispatch)
    assert.equal(unknown.status(), known.status())
    assert.equal(unknown.header('location'), known.header('location'))
    assert.isString(unknown.flashMessages().success)
    assert.equal(unknown.flashMessages().success, known.flashMessages().success)
  })

  test('finds the account whatever the e-mail looks like after normalizing', async ({ client }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const local = marker('ada')
    await UserFactory.merge({ email: `${local.toLowerCase()}+work@googlemail.com` }).create()

    await client
      .post('/forgot-password')
      .redirects(0)
      .withCsrfToken()
      .json({ email: `${local}+work@googlemail.com` })

    sinon.assert.calledOnce(dispatch)
  })

  test('rejects a malformed email', async ({ client }) => {
    const response = await client
      .post('/forgot-password')
      .redirects(0)
      .withCsrfToken()
      .accept('json')
      .json({ email: 'not-an-email' })

    response.assertStatus(422)
  })

  test('turns away a burst of requests from one address, and sends nothing more', async ({
    client,
    assert,
  }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.create()
    const ask = () =>
      client.post('/forgot-password').redirects(0).withCsrfToken().json({ email: user.email })

    for (const _attempt of Array.from({ length: 5 })) await ask()
    const sixth = await ask()

    assert.equal(sixth.header('location'), '/forgot-password')
    assert.isString(sixth.flashMessages().error)
    sinon.assert.callCount(dispatch, 5)
  })
})
