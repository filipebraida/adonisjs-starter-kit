import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import limiter from '@adonisjs/limiter/services/main'

import { UserFactory } from '#auth/database/factories/user'
import { ROLES } from '#auth/enums/role'
import User from '#auth/models/user'
import PasswordResetService from '#auth/services/password_reset_service'
import SendPasswordResetWorkflow from '#auth/workflows/send_password_reset_workflow'
import { withRole } from '#tests/helpers/rbac'

test.group('Endpoint PUT /settings/password', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => sinon.restore())

  test('without auth redirects to login and changes no password', async ({ client, assert }) => {
    const alvo = await UserFactory.merge({ password: 'antiga-1234' }).create()
    const hashOriginal = alvo.password

    const response = await client.put('/settings/password').withCsrfToken().redirects(0).json({
      currentPassword: 'antiga-1234',
      password: 'nova-1234',
      passwordConfirmation: 'nova-1234',
    })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')

    await alvo.refresh()
    assert.equal(alvo.password, hashOriginal)
  })

  test('authenticated user changes their own password', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: 'antiga-1234' }).create()

    const response = await client
      .put('/settings/password')
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({
        currentPassword: 'antiga-1234',
        password: 'nova-1234',
        passwordConfirmation: 'nova-1234',
      })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/settings')

    await user.refresh()
    assert.isTrue(await hash.verify(user.password!, 'nova-1234'))
  })

  test('rejects a short password with 422 and keeps the hash', async ({ client, assert }) => {
    const user = await UserFactory.merge({ password: 'antiga-1234' }).create()
    const hashOriginal = user.password

    const response = await client
      .put('/settings/password')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .redirects(0)
      .json({ currentPassword: 'antiga-1234', password: 'curta', passwordConfirmation: 'curta' })

    response.assertStatus(422)
    await user.refresh()
    assert.equal(user.password, hashOriginal)
  })

  test('rejects when the confirmation does not match and keeps the hash', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ password: 'antiga-1234' }).create()
    const hashOriginal = user.password

    const response = await client
      .put('/settings/password')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .redirects(0)
      .json({
        currentPassword: 'antiga-1234',
        password: 'nova-1234',
        passwordConfirmation: 'outra-1234',
      })

    response.assertStatus(422)
    await user.refresh()
    assert.equal(user.password, hashOriginal)
  })

  test('without the current password nothing changes and the field says why', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ password: 'antiga-1234' }).create()
    const change = (currentPassword?: string) =>
      client
        .put('/settings/password')
        .loginAs(user)
        .withCsrfToken()
        .accept('json')
        .json({ currentPassword, password: 'nova-1234', passwordConfirmation: 'nova-1234' })

    for (const attempt of [undefined, 'not-the-password']) {
      const response = await change(attempt)
      response.assertStatus(422)
      const fields = response.body().errors.map(({ field }: { field: string }) => field)
      assert.deepEqual(fields, ['currentPassword'])
    }

    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.password, user.password)
  })

  test('the page gets a field error, never what was typed', async ({ client, assert }) => {
    const user = await UserFactory.merge({ password: 'antiga-1234' }).create()

    const response = await client
      .put('/settings/password')
      .loginAs(user)
      .withCsrfToken()
      .header('X-Inertia', 'true')
      .header('referer', '/settings')
      .redirects(0)
      .json({
        currentPassword: 'typed-by-mistake',
        password: 'nova-1234',
        passwordConfirmation: 'nova-1234',
      })

    assert.equal(response.header('location'), '/settings')
    assert.deepEqual(response.flashMessage('inputErrorsBag'), {
      currentPassword: ['This is not your current password.'],
    })
    const kept = JSON.stringify([response.session(), response.flashMessages()])
    assert.notInclude(kept, 'typed-by-mistake')
    assert.notInclude(kept, 'nova-1234')
  })

  test('five wrong answers refuse the right one too, for that account only', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const [user, other] = await UserFactory.merge({ password: 'antiga-1234' }).createMany(2)
    const change = (who: User, currentPassword: string) =>
      client
        .put('/settings/password')
        .loginAs(who)
        .withCsrfToken()
        .accept('json')
        .redirects(0)
        .json({ currentPassword, password: 'nova-1234', passwordConfirmation: 'nova-1234' })

    for (let attempt = 0; attempt < 5; attempt++) await change(user, 'guess')
    const locked = await change(user, 'antiga-1234')

    locked.assertStatus(429)
    const persisted = await User.findOrFail(user.id)
    assert.equal(persisted.password, user.password)

    await change(other, 'antiga-1234')
    await other.refresh()
    assert.isTrue(await hash.verify(other.password!, 'nova-1234'))
  })

  test('the account form asks the same of one’s own e-mail and password', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const admin = await UserFactory.merge({ password: 'antiga-1234' }).create()
    await withRole(admin, ROLES.ADMIN)
    const regular = await UserFactory.merge({ password: 'antiga-1234' }).create()
    await withRole(regular, ROLES.USER)

    for (const [user, role] of [
      [admin, ROLES.ADMIN],
      [regular, ROLES.USER],
    ] as const) {
      const email = `moved-${user.id}@example.test`
      const edit = (body: object) =>
        client
          .put(`/users/${user.id}`)
          .loginAs(user)
          .withCsrfToken()
          .accept('json')
          .redirects(0)
          .json({ fullName: 'Same Person', email: user.email, role, ...body })
      const password = { password: 'nova-1234', passwordConfirmation: 'nova-1234' }

      const refused = [
        await edit({ email }),
        await edit(password),
        await edit({ email, currentPassword: 'wrong' }),
      ]
      for (const response of refused) response.assertStatus(422)
      const untouched = await User.findOrFail(user.id)
      assert.equal(untouched.email, user.email)
      assert.equal(untouched.fullName, user.fullName)
      assert.equal(untouched.password, user.password)

      // The name alone gives access to nothing.
      await edit({})
      const renamed = await User.findOrFail(user.id)
      assert.equal(renamed.fullName, 'Same Person')

      const changed = await edit({ email, ...password, currentPassword: 'antiga-1234' })
      const persisted = await User.findOrFail(user.id)
      assert.equal(persisted.email, email)
      assert.isTrue(await hash.verify(persisted.password!, 'nova-1234'))
      const next = await client.get('/settings').withSession(changed.session()).redirects(0)
      next.assertStatus(200)
    }
  })

  test('an account without a password sets one by the mailed link', async ({ client, assert }) => {
    const dispatch = sinon.stub(SendPasswordResetWorkflow, 'dispatch')
    const user = await UserFactory.merge({ password: null }).create()

    const refused = await client
      .put('/settings/password')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({
        currentPassword: 'anything',
        password: 'nova-1234',
        passwordConfirmation: 'nova-1234',
      })
    refused.assertStatus(422)

    const asked = await client
      .post('/forgot-password')
      .loginAs(user)
      .withCsrfToken()
      .header('referer', '/settings')
      .redirects(0)
      .json({ email: user.email })
    assert.equal(asked.header('location'), '/settings')
    sinon.assert.calledOnce(dispatch)

    // Opened in the browser already signed in with the provider.
    const mailed = await user.related('resetPasswordTokens').query().firstOrFail()
    const token = new PasswordResetService().secretOf(mailed)
    const form = await client.get(`/reset-password/${token}`).loginAs(user).withInertia()
    form.assertInertiaComponent('auth/reset_password')
    await client
      .post(`/reset-password/${token}`)
      .loginAs(user)
      .withCsrfToken()
      .redirects(0)
      .json({ password: 'nova-1234', passwordConfirmation: 'nova-1234' })

    await user.refresh()
    assert.isTrue(await hash.verify(user.password!, 'nova-1234'))
  })
})
