import { Exception } from '@adonisjs/core/exceptions'
import testUtils from '@adonisjs/core/services/test_utils'
import { errors as limiterErrors, LimiterResponse } from '@adonisjs/limiter'
import { test } from '@japa/runner'
import { assertToast } from 'adonis-inertia-notifications/testing'

import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { withRole } from '#tests/helpers/rbac'

const SECRET = 'connection to db.internal refused'

/** What the handler answers in production to a request that throws. */
async function answered(error: Error, headers: Record<string, string>, method = 'PUT') {
  const { default: HttpExceptionHandler } = await import('#core/exceptions/handler')
  const handler = Object.assign(new HttpExceptionHandler(), {
    debug: false,
    renderStatusPages: true,
  })
  const ctx = await testUtils.createHttpContext()
  ctx.request.request.method = method
  Object.assign(ctx.request.request.headers, {
    accept: 'text/html, application/xhtml+xml',
    referer: '/users?q=ana',
    ...headers,
  })
  await handler.handle(error, ctx)
  const content = ctx.response.content?.[0]
  return { ctx, body: typeof content === 'string' ? content : JSON.stringify(content ?? '') }
}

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

  test('E_TOO_MANY_REQUESTS in an Inertia form is a 429 without a page, keeping the limit headers', async ({
    assert,
  }) => {
    // What the kit's ready-made `throttle` middleware (start/limiter.ts) throws.
    const { ctx } = await answered(
      new limiterErrors.E_TOO_MANY_REQUESTS(
        new LimiterResponse({ limit: 10, remaining: 0, consumed: 11, availableIn: 600 })
      ),
      { 'x-inertia': 'true' }
    )

    assert.equal(ctx.response.getStatus(), 429)
    assert.equal(ctx.response.getHeader('retry-after'), 600)
    assert.isUndefined(ctx.response.getHeader('location'))
    assert.isUndefined(ctx.response.getHeader('x-inertia'))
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

  // Without a page of Inertia the form stays, with what was typed, and `onSuccess` does not run.
  test('an error in an Inertia form keeps its status, without a page nor its message')
    .with([{ status: 404 }, { status: 500 }, { status: 503 }])
    .run(async ({ assert }, { status }) => {
      const { ctx, body } = await answered(new Exception(SECRET, { status }), {
        'x-inertia': 'true',
      })

      assert.equal(ctx.response.getStatus(), status)
      assert.isUndefined(ctx.response.getHeader('location'))
      assert.isUndefined(ctx.response.getHeader('x-inertia'))
      assert.isNotEmpty(body)
      assert.notInclude(body, SECRET)
    })

  // A page would show nowhere, and the notifications client leaves pages to themselves.
  test('a page-modal that cannot open gets the status, without a page')
    .with([{ status: 404 }, { status: 500 }])
    .run(async ({ assert }, { status }) => {
      const { ctx, body } = await answered(
        new Exception(SECRET, { status }),
        { 'x-inertia': 'true', 'x-inertia-partial-data': 'modal' },
        'GET'
      )

      assert.equal(ctx.response.getStatus(), status)
      assert.isUndefined(ctx.response.getHeader('x-inertia'))
      assert.notInclude(body, SECRET)
    })

  test('an internal error in JSON keeps its shape, without its message')
    .with([{ accept: 'application/json' }, { accept: 'application/vnd.api+json' }])
    .run(async ({ assert }, { accept }) => {
      const { ctx, body } = await answered(new Error(SECRET), { accept })

      assert.equal(ctx.response.getStatus(), 500)
      assert.notInclude(body, SECRET)
      assert.include(body, 'Internal server error')
    })

  test('a refusal in JSON keeps its message', async ({ assert }) => {
    const { ctx, body } = await answered(new Exception('Not yours.', { status: 403 }), {
      accept: 'application/json',
    })

    assert.equal(ctx.response.getStatus(), 403)
    assert.deepEqual(JSON.parse(body), { message: 'Not yours.' })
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
    const ctx = {
      request: { header: () => undefined, method: () => 'GET' },
      inertia: { render: (_: string, props: unknown) => rendered.push(props) },
    }

    await pages['500..599'](new Error('database password: secret'), ctx)
    await pages['404'](new Error('internal route'), ctx)

    assert.deepEqual(rendered, [{}, {}])
  })
})
