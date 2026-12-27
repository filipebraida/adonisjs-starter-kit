import { Audit } from '@filipebraida/adonis-auditing'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import router from '@adonisjs/core/services/router'
import type { ApiClient, ApiRequest, ApiResponse } from '@japa/api-client'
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
import { returnToKey } from '#auth/middleware/auth_middleware'
import User from '#auth/models/user'
import { sessionIdentity } from '#auth/services/session_user_provider'
import { refusedPageRedirectRoute } from '#config/app'
import UpdateUser from '#users/actions/update_user'
import { delegate, withRole } from '#tests/helpers/rbac'

/** What the page the browser lands on tells Inertia: without any key, the form was accepted. */
async function errorsAfter(client: ApiClient, refusal: ApiResponse, user?: User) {
  const page = client
    .get(refusal.header('location')!)
    .withFlashMessages(refusal.flashMessages())
    .withInertia()
  const response = await (user ? page.loginAs(user) : page)
  response.assertStatus(200)
  return response.inertiaProps.errors as Record<string, string>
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
// its status and its toasts say. So a refusal answers no page, or leaves an error.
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

    assert.isNotEmpty(await errorsAfter(client, response))
  })

  test('a session that ended', async ({ client, assert }) => {
    const response = await send(client.put('/settings/profile').withCsrfToken()).json({
      fullName: 'Changed',
      avatar: null,
    })

    assert.equal(new URL(response.header('location')!, 'http://app').pathname, '/login')
    assert.isNotEmpty(await errorsAfter(client, response))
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
    assert.isNotEmpty(await errorsAfter(client, response, target))
  })

  test('a rule of the business, told by a toast', async ({ client, assert }) => {
    const user = await admin()

    const response = await send(client.delete(`/roles/${ROLES.USER}`).loginAs(user).withCsrfToken())

    assert.isNotEmpty(await errorsAfter(client, response, user))
  })

  test('an identity whose link expired', async ({ client, assert }) => {
    const response = await send(client.post('/link-account').withCsrfToken()).json({})

    assert.isNotEmpty(await errorsAfter(client, response))
  })

  // Forgetting the error in one of them brings the false success back, for that rule alone.
  test('every rule that goes back leaves an error')
    .with([
      new LastAdminException(),
      new RoleHasMembersException(1),
      new RoleNotFoundException('gone'),
      new StructuralRoleException(),
      new UnknownCapabilityException('gone'),
    ])
    .run(async ({ assert }, refusal) => {
      const ctx = await testUtils.createHttpContext()
      ctx.request.request.headers['accept'] = 'text/html, application/xhtml+xml'
      ctx.request.request.headers['referer'] = '/users?q=ana'
      const session = await new SessionMiddlewareFactory().create()
      await session.handle(ctx, () => {})

      await refusal.handle(refusal as never, ctx)

      assert.equal(ctx.response.getHeader('location'), '/users?q=ana')
      assert.property(ctx.session.responseFlashMessages.get('inputErrorsBag'), refusal.code!)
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

  test('signing in again goes to a page, never to the address of a form', async ({
    client,
    assert,
  }) => {
    const page = await client.get('/settings').redirects(0)
    const form = await send(client.put('/settings/profile').withCsrfToken())

    assert.equal(page.session()[returnToKey], '/settings')
    assert.notProperty(form.session(), returnToKey)
  })

  test('too many tries, told by a controller', async ({ client, assert }) => {
    let response: ApiResponse
    for (let index = 0; index < 6; index++) {
      response = await send(client.post('/forgot-password').withCsrfToken()).json({
        email: 'nobody@example.com',
      })
    }

    assert.isNotEmpty(await errorsAfter(client, response!))
  })

  test('an accepted one has no errors', async ({ client, assert }) => {
    const user = await member()

    const response = await send(client.put('/settings/profile').loginAs(user).withCsrfToken()).json(
      {
        fullName: 'Changed',
        avatar: null,
      }
    )

    assert.isEmpty(await errorsAfter(client, response, user))
    await user.refresh()
    assert.equal(user.fullName, 'Changed')
  })
})
