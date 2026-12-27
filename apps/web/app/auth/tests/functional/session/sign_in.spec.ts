import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'

import { UserFactory } from '#auth/database/factories/user'
import { sessionIdentity } from '#auth/services/session_user_provider'

const email = 'alice@example.test'
const password = 'senha-secreta-123'

/** What a guest's request leaves in the session. */
async function visit(client: ApiClient, asked: string | ReturnType<ApiClient['get']>) {
  const response = await (typeof asked === 'string' ? client.get(asked) : asked).redirects(0)
  return { session: response.session() }
}

test.group('Endpoint /login', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('establishes an authenticated session with valid credentials', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ email, password }).create()

    const response = await client
      .post('/login')
      .redirects(0)
      .withCsrfToken()
      .json({ email, password })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/dashboard')

    // Session key `auth_web` holds the user's session identity: that's what the guard reads on subsequent requests.
    assert.equal(response.session().auth_web, sessionIdentity(user))
  })

  test('refused as often as it takes, a sign in still ends on the page that asked for it', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email, password }).create()
    let { session } = await visit(client, '/users/activity?actorId=1')
    const send = (body: object) => client.post('/login').redirects(0).withCsrfToken().json(body)

    for (const refused of [
      { email, password: 'wrong' },
      { email: 'not an e-mail', password },
      { email, password: 'wrong again' },
    ]) {
      const response = await send(refused).header('accept', 'text/html').withSession(session)
      response.assertStatus(302)
      assert.isUndefined(response.session().auth_web)
      session = response.session()
    }

    const response = await send({ email, password }).withSession(session)
    assert.equal(response.header('location'), '/users/activity?actorId=1')

    // Used up: the next sign in goes to the start.
    const next = await send({ email, password }).withSession(response.session())
    assert.equal(next.header('location'), '/dashboard')
  })

  test('the form opens the page again by its address, for it to answer as any page does', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email, password }).create()
    const { session } = await visit(client, '/roles')

    const response = await client
      .post('/login')
      .redirects(0)
      .withCsrfToken()
      .withInertia()
      .withSession(session)
      .json({ email, password })

    response.assertStatus(409)
    assert.equal(response.header('x-inertia-location'), '/roles')
    assert.isDefined(response.session().auth_web)
  })

  test('only a page is gone back to: a visit is, data and a mutation are not', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email, password }).create()
    const from = async (request: ReturnType<ApiClient['get']>) => {
      const { session } = await visit(client, request)
      const response = await client
        .post('/login')
        .redirects(0)
        .withCsrfToken()
        .withSession(session)
        .json({ email, password })
      return response.header('location')
    }

    assert.equal(await from(client.get('/settings').withInertia()), '/settings')
    assert.equal(await from(client.get('/settings').accept('json')), '/dashboard')
    assert.equal(await from(client.put('/settings/profile').withCsrfToken()), '/dashboard')
    assert.equal(await from(client.delete('/users/1').withCsrfToken().withInertia()), '/dashboard')
  })

  test('invalid credentials: does not establish a session', async ({ client, assert }) => {
    await UserFactory.merge({ email, password }).create()

    const response = await client
      .post('/login')
      .redirects(0)
      .withCsrfToken()
      .json({ email, password: 'senha-errada' })

    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')
    assert.isUndefined(response.session().auth_web)
  })

  test('syncs the user-locale cookie from user.locale on login', async ({ client }) => {
    await UserFactory.merge({ email, password, locale: 'pt' }).create()

    const response = await client
      .post('/login')
      .redirects(0)
      .withCsrfToken()
      .json({ email, password })

    response.assertStatus(302)
    response.assertCookie('user-locale', 'pt')
  })
})
