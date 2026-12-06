import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { errors as limiterErrors, LimiterResponse } from '@adonisjs/limiter'
import { test } from '@japa/runner'
import { assertToast } from 'adonis-inertia-notifications/testing'

import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { withRole } from '#tests/helpers/rbac'

test.group('Exception handler', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('E_AUTHORIZATION_FAILURE in JSON returns 403 with message', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client.get('/users').loginAs(user).accept('json').redirects(0)

    response.assertStatus(403)
    assert.property(response.body(), 'message')
    assert.isString(response.body().message)
  })

  test('E_AUTHORIZATION_FAILURE in HTML redirects (classic flow)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client.get('/users').loginAs(user).redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), '/')
    // The reason goes through the package's toasts, not a bare session flash.
    assertToast(assert, response, {
      type: 'error',
      title: "You don't have permission to perform this action.",
    })
    assert.notProperty(response.flashMessages(), 'error')
  })

  test('E_INVALID_CREDENTIALS in JSON returns 401 with message', async ({ client, assert }) => {
    const user = await UserFactory.merge({ password: 'certa-123' }).create()

    const response = await client
      .post('/login')
      .withCsrfToken()
      .accept('json')
      .redirects(0)
      .json({ email: user.email, password: 'errada' })

    response.assertStatus(401)
    assert.property(response.body(), 'message')
    assert.isString(response.body().message)
  })

  test('E_TOO_MANY_REQUESTS on a page goes back with a toast, keeping the limit headers', async ({
    assert,
  }) => {
    const { default: HttpExceptionHandler } = await import('#core/exceptions/handler')
    const i18n = await app.container.make('i18n')
    // A throttled Inertia form post from a signed-in page (the kit's ready-made
    // `throttle` middleware, start/limiter.ts, throws exactly this).
    const ctx = await testUtils.createHttpContext()
    ctx.request.request.headers['x-inertia'] = 'true'
    ctx.request.request.headers['accept'] = 'text/html, application/xhtml+xml'
    ctx.request.request.headers['referer'] = '/settings'
    Object.defineProperty(ctx, 'i18n', { value: i18n.locale('en'), configurable: true })
    const error = new limiterErrors.E_TOO_MANY_REQUESTS(
      new LimiterResponse({ limit: 10, remaining: 0, consumed: 11, availableIn: 600 })
    )

    await new HttpExceptionHandler().handle(error, ctx)

    assert.equal(ctx.response.getStatus(), 302)
    assert.equal(ctx.response.getHeader('location'), '/settings')
    assert.equal(ctx.response.getHeader('retry-after'), 600)
    const toasts = ctx.toast.drain(ctx.i18n)
    assert.deepEqual(
      toasts.map((t) => [t.type, t.title]),
      [['error', 'Too many attempts, please try again later.']]
    )
  })

  test('E_TOO_MANY_REQUESTS in JSON keeps the limiter answer', async ({ assert }) => {
    const { default: HttpExceptionHandler } = await import('#core/exceptions/handler')
    const ctx = await testUtils.createHttpContext()
    ctx.request.request.headers['accept'] = 'application/json'
    const error = new limiterErrors.E_TOO_MANY_REQUESTS(
      new LimiterResponse({ limit: 10, remaining: 0, consumed: 11, availableIn: 600 })
    )

    await new HttpExceptionHandler().handle(error, ctx)

    assert.equal(ctx.response.getStatus(), 429)
    assert.isTrue(ctx.toast.isEmpty())
  })

  test('status pages send no error to the browser: neither the message nor the stack', async ({
    assert,
  }) => {
    const { default: HttpExceptionHandler } = await import('#core/exceptions/handler')
    const pages = (
      new HttpExceptionHandler() as unknown as {
        statusPages: Record<string, (error: unknown, ctx: unknown) => unknown>
      }
    ).statusPages
    const rendered: unknown[] = []
    const ctx = { inertia: { render: (_: string, props: unknown) => rendered.push(props) } }

    await pages['500..599'](new Error('database password: secret'), ctx)
    await pages['404'](new Error('internal route'), ctx)

    assert.deepEqual(rendered, [{}, {}])
  })
})
