import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { DateTime } from 'luxon'
import { test } from '@japa/runner'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import ResetPasswordToken from '#auth/models/reset_password_token'
import { UserFactory } from '#auth/database/factories/user'
import { issueResetToken } from '#tests/helpers/reset_token'

test.group('Endpoint /reset-password/:token', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('valid POST changes the password and redirects to /login', async ({
    client,
    db,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

    const response = await client
      .post(`/reset-password/${token}`)
      .redirects(0)
      .withCsrfToken()
      .json({ password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')

    await user.refresh()
    assert.isTrue(await hash.verify(user.password!, 'senha-nova-456'))

    await db.assertMissing('reset_password_tokens', { user_id: user.id })
  })

  test('POST with invalid token keeps the password and goes back to /forgot-password', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const senhaOriginal = user.password

    const response = await client
      .post('/reset-password/token-que-nao-existe')
      .redirects(0)
      .withCsrfToken()
      .json({ password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/forgot-password')
    response.assertFlashMessage(
      'error',
      'This reset link is invalid or has expired. Request a new one.'
    )

    await user.refresh()
    assert.equal(user.password, senhaOriginal)
  })

  test('POST with expired token neither changes the password nor consumes the token', async ({
    client,
    db,
    assert,
  }) => {
    const user = await UserFactory.create()
    const senhaOriginal = user.password
    const { token } = await issueResetToken(user)

    await ResetPasswordToken.query()
      .where('userId', user.id)
      .update({ expires_at: DateTime.now().minus({ hours: 1 }).toSQL() })

    const response = await client
      .post(`/reset-password/${token}`)
      .redirects(0)
      .withCsrfToken()
      .json({ password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/forgot-password')

    await user.refresh()
    assert.equal(user.password, senhaOriginal)
    await db.assertHas('reset_password_tokens', { user_id: user.id })
  })

  test('rejects a short password, neither changes the password nor consumes the token', async ({
    client,
    db,
    assert,
  }) => {
    const user = await UserFactory.create()
    const senhaOriginal = user.password
    const { token } = await issueResetToken(user)

    const response = await client
      .post(`/reset-password/${token}`)
      .redirects(0)
      .withCsrfToken()
      .accept('json')
      .json({ password: 'curta', passwordConfirmation: 'curta' })

    response.assertStatus(422)

    await user.refresh()
    assert.equal(user.password, senhaOriginal)
    await db.assertHas('reset_password_tokens', { user_id: user.id })
  })

  test('GET with valid token renders the page', async ({ client }) => {
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

    const response = await client.get(`/reset-password/${token}`).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('auth/reset_password')
  })

  test('GET with invalid token redirects to /forgot-password', async ({ client, assert }) => {
    const response = await client.get('/reset-password/token-invalido').redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/forgot-password')
  })

  test('a reset lifts the sign-in lockout of that address and e-mail', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: 'old-password-1' }).create()
    const signIn = (password: string) =>
      client.post('/login').withCsrfToken().redirects(0).json({ email: user.email, password })

    for (const _attempt of Array.from({ length: 5 })) await signIn('wrong-password')
    const locked = await signIn('old-password-1')
    assert.equal(locked.header('location'), '/login')

    const { token } = await issueResetToken(user)
    await client
      .post(`/reset-password/${token}`)
      .redirects(0)
      .withCsrfToken()
      .json({ password: 'new-password-2', passwordConfirmation: 'new-password-2' })

    const afterReset = await signIn('new-password-2')
    assert.notEqual(afterReset.header('location'), '/login')
  })

  test('the audit of a reset names the route, never the token', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)

    await client
      .post(`/reset-password/${token}?from=mail`)
      .redirects(0)
      .withCsrfToken()
      .json({ password: 'new-password-2', passwordConfirmation: 'new-password-2' })

    const audit = await user.audits().where('event', AUDIT_EVENTS.UPDATED).firstOrFail()
    assert.equal(audit.metadata?.url, '/reset-password/[redacted]')
    assert.notInclude(JSON.stringify(audit.serialize()), token)
  })

  test('no answer of the link tells its URL to another request', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)
    const url = `/reset-password/${token}`
    const password = { password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' }

    const answers = {
      form: await client.get(url).withInertia(),
      refused: await client
        .post(url)
        .withCsrfToken()
        .redirects(0)
        .json({ ...password, password: 'x' }),
      done: await client.post(url).withCsrfToken().redirects(0).json(password),
      usedUp: await client.get(url).redirects(0),
      usedUpForm: await client.post(url).withCsrfToken().redirects(0).json(password),
    }

    for (const [name, answer] of Object.entries(answers)) {
      assert.equal(answer.header('referrer-policy'), 'no-referrer', name)
    }
    // Only these pages: the rest of the app relies on the Referer.
    const other = await client.get('/forgot-password').withInertia()
    assert.isUndefined(other.header('referrer-policy'))
  })

  test('without a Referer, a refused form comes back to the link with its errors', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)
    const url = `/reset-password/${token}`
    const password = { password: 'x', passwordConfirmation: 'x' }

    const refused = await client.post(url).withCsrfToken().redirects(0).json(password)

    assert.equal(refused.header('location'), url)
    assert.property(refused.flashMessage('inputErrorsBag'), 'password')
    assert.notInclude(JSON.stringify(refused.flashMessages()), '"x"')
    const json = await client.post(url).accept('json').withCsrfToken().json(password)
    json.assertStatus(422)
  })

  test('the session of the visitor never keeps the link', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    const { token } = await issueResetToken(user)
    const url = `/reset-password/${token}`
    const password = { password: 'senha-nova-456', passwordConfirmation: 'senha-nova-456' }

    const shown = await client.get(url).withInertia()
    const refused = await client
      .post(url)
      .withCsrfToken()
      .redirects(0)
      .json({ ...password, password: 'x' })
    const done = await client.post(url).withCsrfToken().redirects(0).json(password)
    const usedUp = await client.get(url).redirects(0)

    for (const answer of [shown, refused, done, usedUp]) {
      assert.notInclude(JSON.stringify(answer.session()), token)
    }
  })
})
