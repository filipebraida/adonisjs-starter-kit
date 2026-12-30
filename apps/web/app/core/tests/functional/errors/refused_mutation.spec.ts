import { Audit } from '@filipebraida/adonis-auditing'
import testUtils from '@adonisjs/core/services/test_utils'
import i18nManager from '@adonisjs/i18n/services/main'
import limiter from '@adonisjs/limiter/services/main'
import router from '@adonisjs/core/services/router'
import type { ApiClient, ApiRequest, ApiResponse } from '@japa/api-client'
import { assertToast } from 'adonis-inertia-notifications/testing'
import { SessionMiddlewareFactory } from '@adonisjs/session/factories'
import { test } from '@japa/runner'
import type { Assert } from '@japa/assert'

import { UserFactory } from '#auth/database/factories/user'
import { IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'
import { ROLES } from '#auth/enums/role'
import LastAdminException from '#auth/exceptions/last_admin_exception'
import RoleHasMembersException from '#auth/exceptions/role_has_members_exception'
import RoleNotFoundException from '#auth/exceptions/role_not_found_exception'
import StructuralRoleException from '#auth/exceptions/structural_role_exception'
import UnknownCapabilityException from '#auth/exceptions/unknown_capability_exception'
import User from '#auth/models/user'
import { sessionIdentity } from '#auth/services/session_user_provider'
import { refusedPageRedirectRoute } from '#config/app'
import { afterAuthRedirectRoute } from '#config/auth'
import UpdateUser from '#users/actions/update_user'
import { delegate, withRole } from '#tests/helpers/rbac'

/** What the page the browser lands on tells: an error by its field, or a flash when there is none. */
async function toldAfter(client: ApiClient, refusal: ApiResponse, user?: User) {
  const page = client
    .get(refusal.header('location')!)
    .withFlashMessages(refusal.flashMessages())
    .withInertia()
  const response = await (user ? page.loginAs(user) : page)
  response.assertStatus(200)
  const { error, success } = response.body().flash as { error?: string; success?: string }
  return { errors: response.inertiaProps.errors as Record<string, string>, error, success }
}

const send = (request: ApiRequest) =>
  request.withInertia().header('referer', '/settings').redirects(0)

/** A status and no page: Inertia leaves the form as it is and does not call it accepted. */
function assertNoPage(assert: Assert, response: ApiResponse, status: number) {
  response.assertStatus(status)
  assert.notProperty(response.headers(), 'x-inertia')
  assert.notProperty(response.headers(), 'location')
}

async function member() {
  const user = await UserFactory.merge({ password: 'secret-123' }).create()
  await withRole(user, ROLES.USER)
  return user
}

async function admin() {
  const user = await UserFactory.create()
  await withRole(user, ROLES.ADMIN)
  return user
}

// Inertia calls a form accepted when a page answers it without `errors`, whatever
// its status and its flash say. So a refusal answers no page, or names the field that
// shows it; one with no field says it in a flash, and nothing infers a success from it.
test.group('Refused mutation', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('no permission', async ({ client, assert }) => {
    const user = await member()
    const target = await member()

    const response = await send(client.delete(`/users/${target.id}`).loginAs(user).withCsrfToken())

    assertNoPage(assert, response, 403)
    assert.isNotNull(await User.find(target.id))
    assert.isEmpty(await Audit.query().where({ auditableId: target.id, event: 'deleted' }))
  })

  test('an expired CSRF token', async ({ client, assert }) => {
    const user = await member()

    const response = await send(client.put('/settings/profile').loginAs(user)).json({
      fullName: 'Changed',
      avatar: null,
    })

    assertNoPage(assert, response, 419)
    await user.refresh()
    assert.notEqual(user.fullName, 'Changed')
  })

  test('a record that is gone', async ({ client, assert }) => {
    const target = await member()
    await target.delete()

    const response = await send(
      client
        .put(`/users/${target.id}`)
        .loginAs(await admin())
        .withCsrfToken()
    ).json({ fullName: 'Changed' })

    assertNoPage(assert, response, 404)
  })

  test('a wrong password', async ({ client, assert }) => {
    const user = await member()

    const response = await send(client.post('/login').withCsrfToken()).json({
      email: user.email,
      password: 'wrong',
    })

    assert.deepEqual(await toldAfter(client, response), {
      errors: {},
      error: 'Invalid email or password',
      success: undefined,
    })
  })

  test('a session that ended', async ({ client, assert }) => {
    const response = await send(client.put('/settings/profile').withCsrfToken()).json({
      fullName: 'Changed',
      avatar: null,
    })

    assert.equal(new URL(response.header('location')!, 'http://app').pathname, '/login')
    assert.deepEqual(await toldAfter(client, response), {
      errors: {},
      error: 'Sign in to continue.',
      success: undefined,
    })
  })

  test('an impersonation that ended', async ({ client, assert }) => {
    const impersonator = await UserFactory.create()
    await delegate(impersonator, [])
    const target = await member()

    const response = await send(
      client
        .put('/settings/profile')
        .loginAs(target)
        .withSession({
          [IMPERSONATION_SESSION_KEY]: {
            originalUserId: impersonator.id,
            targetUserId: target.id,
            originalSession: sessionIdentity(impersonator),
          },
        })
        .withCsrfToken()
    ).json({ fullName: 'Changed', avatar: null })

    await target.refresh()
    assert.notEqual(target.fullName, 'Changed')
    assert.equal(response.header('location'), router.urlBuilder.urlFor(afterAuthRedirectRoute))
    assertToast(assert, response, {
      type: 'warning',
      title: 'That account was closed or changed its password, so you are back in yours.',
    })
    assert.deepEqual(await toldAfter(client, response, target), {
      errors: {},
      error: undefined,
      success: undefined,
    })
  })

  test('a rule of the business with no field to name', async ({ client, assert }) => {
    const user = await admin()

    const response = await send(client.delete(`/roles/${ROLES.USER}`).loginAs(user).withCsrfToken())

    assert.deepEqual(await toldAfter(client, response, user), {
      errors: {},
      error: 'Built-in roles cannot be created, edited or deleted here.',
      success: undefined,
    })
  })

  test('an identity whose link expired', async ({ client, assert }) => {
    const response = await send(client.post('/link-account').withCsrfToken()).json({})

    const { errors, error } = await toldAfter(client, response)
    assert.isEmpty(errors)
    assert.isString(error)
  })

  // By the field when the form that was sent has it: what was typed stays, and the modal too.
  test('a rule names the field that was sent, or none')
    .with([
      { refusal: new LastAdminException(), sent: { role: 'user' }, field: 'role' },
      { refusal: new LastAdminException(), sent: {}, field: null },
      { refusal: new RoleNotFoundException('gone'), sent: { role: 'gone' }, field: 'role' },
      { refusal: new RoleNotFoundException('gone'), sent: { capabilities: [] }, field: null },
      { refusal: new StructuralRoleException(), sent: { name: 'admin' }, field: 'name' },
      { refusal: new StructuralRoleException(), sent: { capabilities: [] }, field: 'capabilities' },
      { refusal: new StructuralRoleException(), sent: {}, field: null },
      {
        refusal: new UnknownCapabilityException('gone'),
        sent: { capabilities: ['gone'] },
        field: 'capabilities',
      },
      { refusal: new RoleHasMembersException(1), sent: {}, field: null },
    ])
    .run(async ({ assert }, { refusal, sent, field }) => {
      const ctx = await testUtils.createHttpContext()
      ctx.i18n = i18nManager.locale('en')
      ctx.request.request.headers['accept'] = 'text/html, application/xhtml+xml'
      ctx.request.request.headers['referer'] = '/users?q=ana'
      ctx.request.setInitialBody(sent)
      const session = await new SessionMiddlewareFactory().create()
      await session.handle(ctx, () => {})

      await refusal.handle(refusal as never, ctx)

      assert.equal(ctx.response.getHeader('location'), '/users?q=ana')
      const { inputErrorsBag = {}, error } = ctx.session.responseFlashMessages.all()
      assert.deepEqual(Object.keys(inputErrorsBag), field ? [field] : [])
      const told = field ? inputErrorsBag[field][0] : error
      assert.isString(told)
      assert.notInclude(told, 'errors.E_')
      assert.equal(error === undefined, field !== null)
    })

  // The browser gets the same answer for both, so it can say neither "saved" nor "not saved".
  test('an internal error, whether the change was saved or not')
    .with([{ saved: false }, { saved: true }])
    .run(async ({ client, assert, cleanup }, { saved }) => {
      const { handle } = UpdateUser.prototype
      cleanup(() => {
        UpdateUser.prototype.handle = handle
      })
      UpdateUser.prototype.handle = async function (input) {
        if (saved) await handle.call(this, input)
        throw new Error('synthetic failure')
      }
      const target = await member()

      const response = await send(
        client
          .put(`/users/${target.id}`)
          .loginAs(await admin())
          .withCsrfToken()
      ).json({ fullName: 'Changed', email: target.email, role: ROLES.USER })

      assertNoPage(assert, response, 500)
      await target.refresh()
      assert.equal(target.fullName === 'Changed', saved)
    })

  // At any other address the page-modal closes, with what was typed.
  test('a rule of the business goes back to the page with its search', async ({
    client,
    assert,
  }) => {
    const response = await client
      .delete(`/roles/${ROLES.USER}`)
      .loginAs(await admin())
      .withInertia()
      .withCsrfToken()
      .header('referer', '/roles?q=ana&tags[]=user')
      .redirects(0)

    assert.equal(response.header('location'), '/roles?q=ana&tags[]=user')
  })

  test('a page refused to a visit leaves the browser where it is', async ({ client, assert }) => {
    const response = await client
      .get('/users')
      .loginAs(await member())
      .withInertia()
      .redirects(0)

    assertNoPage(assert, response, 403)
  })

  test('a page opened by its address, refused, never goes back to itself')
    .with(['/users', '/users?q=ana', '/users?q=ana%40example.com&roles[]=user'])
    .run(async ({ client, assert }, address) => {
      const response = await client
        .get(address)
        .loginAs(await member())
        // Whole, as a browser sends it.
        .header('referer', `http://${process.env.HOST}:${process.env.PORT}${address}`)
        .redirects(0)

      assert.equal(response.header('location'), router.urlBuilder.urlFor(refusedPageRedirectRoute))
    })

  test('the page they lead to refuses nobody')
    .with([{ signedIn: false }, { signedIn: true }])
    .run(async ({ client }, { signedIn }) => {
      const page = client.get(router.urlBuilder.urlFor(refusedPageRedirectRoute))

      const response = await (signedIn ? page.loginAs(await UserFactory.create()) : page)

      response.assertStatus(200)
    })

  test('a page refused for its search goes back to the search before it', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/users?sort=unknown')
      .loginAs(await admin())
      .withInertia()
      .header('referer', '/users?q=ana')
      .redirects(0)

    assert.equal(response.header('location'), '/users?q=ana')
  })

  test('too many tries, told by a controller', async ({ client, assert }) => {
    let response: ApiResponse
    for (let index = 0; index < 6; index++) {
      response = await send(client.post('/forgot-password').withCsrfToken()).json({
        email: 'nobody@example.com',
      })
    }

    assert.deepEqual(await toldAfter(client, response!), {
      errors: {},
      error: 'Too many attempts, please try again later.',
      success: undefined,
    })
  })

  test('an accepted one has no errors, and says what was saved', async ({ client, assert }) => {
    const user = await member()

    const response = await send(client.put('/settings/profile').loginAs(user).withCsrfToken()).json(
      {
        fullName: 'Changed',
        avatar: null,
      }
    )

    assert.deepEqual(await toldAfter(client, response, user), {
      errors: {},
      error: undefined,
      success: 'Profile updated successfully',
    })
    await user.refresh()
    assert.equal(user.fullName, 'Changed')
  })
})
