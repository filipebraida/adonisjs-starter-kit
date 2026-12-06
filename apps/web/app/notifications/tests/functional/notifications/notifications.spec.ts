import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { InboxMessage, stubsRoot } from 'adonis-inertia-notifications'
import inbox from 'adonis-inertia-notifications/services/main'
import { DateTime } from 'luxon'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'
import { marker } from '#tests/helpers/marker'

/** Stores an item straight through the inbox, as the channel does on a send. */
function store(user: User, message = InboxMessage.make(marker('item')).type('test')) {
  return inbox.store({ type: 'users', id: String(user.id), tenantId: null }, message)
}

test.group('Inbox routes /_notifications', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('answer 401 without a signed-in user', async ({ client }) => {
    const response = await client.get('/_notifications').accept('json')
    response.assertStatus(401)
  })

  // Fails if an alter migration is layered on the create one (the kit's rule:
  // edit `create_*`, run `migration:fresh`), or if the create migration lost
  // the `throttled` column the package's `configure` reads to decide that no
  // `inbox_lifecycle` alter is needed.
  test('the inbox schema is one create migration, with no alter on top', async ({ assert }) => {
    const folder = new URL('../../../database/migrations/', import.meta.url)
    const files = await readdir(folder)
    assert.deepEqual(
      files.filter((file) => file.includes('inbox')),
      ['1796144913058_create_inbox_notifications_table.ts']
    )
    const create = await readFile(
      new URL('1796144913058_create_inbox_notifications_table.ts', folder),
      'utf8'
    )
    assert.match(create, /(['"`])throttled\1/)
    assert.include(create, 'createTable(this.mutesTableName')
  })

  // Fails if the package's create migration gained a table or a column (the
  // held items of digests, say) that the kit's copy lacks.
  test("the create migration is the package's current stub", async ({ assert }) => {
    const stub = await readFile(join(stubsRoot, 'make/migration/inbox_notifications.stub'), 'utf8')
    const create = await readFile(
      new URL(
        '../../../database/migrations/1796144913058_create_inbox_notifications_table.ts',
        import.meta.url
      ),
      'utf8'
    )
    assert.equal(create, stub.replace(/^\{\{\{[\s\S]*?\}\}\}\n/, ''))
  })
})

test.group('Page /notifications', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('redirects to login without a signed-in user', async ({ client, assert }) => {
    const response = await client.get('/notifications').redirects(0)
    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')
  })

  test('renders with the inbox shared prop', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await store(user)

    const response = await client.get('/notifications').loginAs(user).withInertia()

    response.assertInertiaComponent('notifications/index')
    const props = response.inertiaProps as {
      inbox: { url: string; counts: { unread: number; unseen: number; at: number } }
    }
    assert.equal(props.inbox.url, '/_notifications')
    assert.containsSubset(props.inbox.counts, { unread: 1, unseen: 1 })
    assert.isNumber(props.inbox.counts.at)
  })

  test('renders the first page of the scope in the url', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const read = (await store(user))!
    const unread = (await store(user))!
    read.merge({ readAt: DateTime.now(), seenAt: DateTime.now() })
    await read.save()

    const response = await client.get('/notifications?filter=unread').loginAs(user).withInertia()

    response.assertInertiaComponent('notifications/index')
    const props = response.inertiaProps as {
      filter: string
      tab: string | null
      notifications: { data: { id: string }[] }
    }
    assert.equal(props.filter, 'unread')
    assert.isNull(props.tab)
    assert.deepEqual(
      props.notifications.data.map(({ id }) => id),
      [unread.id]
    )
  })

  test('shares the time zone of the tz cookie the browser wrote, and drops one that is not a zone', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    // As the browser writes it: `withPlainCookie` would encode the value the way the server's own cookies are.
    const visit = (zone: string) => {
      const request = client.get('/notifications').loginAs(user).withInertia()
      request.cookiesJar.tz = { name: 'tz', value: zone }
      return request
    }
    const zoned = await visit('America/Sao_Paulo')
    const bogus = await visit('Mars/Olympus')

    assert.equal((zoned.inertiaProps as { tz: string | null }).tz, 'America/Sao_Paulo')
    assert.isNull((bogus.inertiaProps as { tz: string | null }).tz)
  })
})
