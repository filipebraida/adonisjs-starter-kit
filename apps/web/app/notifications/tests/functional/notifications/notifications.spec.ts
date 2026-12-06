import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import facteur from '@facteurjs/adonisjs/services/main'
import { test } from '@japa/runner'
import { InboxMessage, stubsRoot, ToastAction } from 'adonis-inertia-notifications'
import inbox from 'adonis-inertia-notifications/services/main'
import { DateTime } from 'luxon'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'
import ReportReadyNotification from '#notifications/tests/helpers/report_ready_notification'
import { marker } from '#tests/helpers/marker'

/** An item with two actions: only the first declares what the item shows once it ran. */
const withActions = () =>
  InboxMessage.make(marker('item'))
    .type('test')
    .actions([
      ToastAction.make('Approve').post('/reports/1/approve').result('Approved'),
      ToastAction.make('Open').url('/reports/1'),
    ])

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

  test('list only the items of the signed-in user', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const title = marker('report')
    await facteur.notification(ReportReadyNotification).params({ title }).to([user]).send()
    await store(other)

    const response = await client.get('/_notifications').loginAs(user).accept('json')

    response.assertStatus(200)
    const items = response.body().items as { title: string; url: string }[]
    assert.deepEqual(
      items.map((item) => ({ title: item.title, url: item.url })),
      [{ title, url: '/reports' }]
    )
    assert.containsSubset(response.body().counts, { unread: 1, unseen: 1 })
    assert.isNumber(response.body().counts.at)
  })

  test('POST /:id/read marks the item read and seen', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const item = (await store(user))!

    const response = await client
      .post(`/_notifications/${item.id}/read`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    response.assertStatus(200)
    await item.refresh()
    assert.isNotNull(item.readAt)
    assert.isNotNull(item.seenAt)
  })

  test('POST /:id/read with an item of another user answers 404', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const item = (await store(other))!

    const response = await client
      .post(`/_notifications/${item.id}/read`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    response.assertStatus(404)
    await item.refresh()
    assert.isNull(item.readAt)
  })

  test('POST /seen marks every item seen but not read', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await store(user)
    await store(user)

    const response = await client
      .post('/_notifications/seen')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    response.assertStatus(200)
    const rows = await user.inbox()
    assert.lengthOf(rows, 2)
    assert.isTrue(rows.every((row) => row.seenAt !== null && row.readAt === null))
  })

  test('POST /read with before leaves the newer items unread', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const older = (await store(user))!
    const newer = (await store(user))!

    const response = await client
      .post('/_notifications/read')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ before: older.id })

    response.assertStatus(200)
    await older.refresh()
    await newer.refresh()
    assert.isNotNull(older.readAt)
    assert.isNull(newer.readAt)
  })

  // A keyed re-send is a new notification: one row, back on top as unread, under a new id.
  test('a second send with the same key replaces the one row and comes back on top', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const key = marker('export')
    const first = (await store(user, InboxMessage.make('Export running').type('test').key(key)))!
    first.merge({ readAt: DateTime.now(), seenAt: DateTime.now() })
    await first.save()
    const other = (await store(user))!

    const second = (await store(user, InboxMessage.make('Export ready').type('test').key(key)))!

    const rows = await user.inbox().where('unique_key', key)
    assert.lengthOf(rows, 1)
    assert.notEqual(second.id, first.id)
    assert.equal(rows[0].id, second.id)
    assert.equal(rows[0].data.title, 'Export ready')
    assert.isNull(rows[0].readAt)
    assert.isNull(rows[0].seenAt)
    // On top: newer than the item sent in between.
    assert.isTrue(second.id > other.id)
  })

  // key + once: each status is applied once, so a repeated send never brings an older one back.
  test('key with once replaces the keyed row once per once key', async ({ assert }) => {
    const user = await UserFactory.create()
    const key = marker('export')
    const started = () =>
      InboxMessage.make('Exporting').type('test').key(key).once(`${key}:started`)
    const ready = () => InboxMessage.make('Ready').type('test').key(key).once(`${key}:ready`)

    assert.isNotNull(await store(user, started()))
    assert.isNotNull(await store(user, ready()))
    assert.isNull(await store(user, started()))
    assert.isNull(await store(user, ready()))

    const rows = await user.inbox().where('unique_key', key)
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].data.title, 'Ready')
  })

  test('a second send with the same once key stores nothing', async ({ assert }) => {
    const user = await UserFactory.create()
    const key = marker('reminder')

    const first = await store(user, InboxMessage.make('First').type('test').once(key))
    const second = await store(user, InboxMessage.make('Second').type('test').once(key))

    assert.isNotNull(first)
    assert.isNull(second)
    // Still usable: a failed insert would have aborted the Postgres transaction.
    const rows = await user.inbox().where('unique_key', key)
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].data.title, 'First')
  })

  test('the owner columns are 100 characters wide, as the package checks', async ({ assert }) => {
    const { rows } = await db.rawQuery(
      `SELECT column_name, character_maximum_length FROM information_schema.columns
       WHERE table_name = 'inbox_notifications'
       AND column_name IN ('notifiable_type', 'notifiable_id', 'tenant_id')`
    )
    const widths = Object.fromEntries(
      rows.map((row: { column_name: string; character_maximum_length: number }) => [
        row.column_name,
        row.character_maximum_length,
      ])
    )
    assert.deepEqual(widths, { notifiable_type: 100, notifiable_id: 100, tenant_id: 100 })
  })

  // Fails without the lifecycle schema in the create migration: every send
  // writes `throttled` and every grouped send reads `inbox_mutes`.
  test('the create migration has throttled, its indexes and inbox_mutes', async ({ assert }) => {
    const { rows: columns } = await db.rawQuery(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
       WHERE table_name = 'inbox_notifications' AND column_name = 'throttled'`
    )
    assert.deepEqual(columns, [
      {
        column_name: 'throttled',
        data_type: 'boolean',
        is_nullable: 'NO',
        column_default: 'false',
      },
    ])

    const { rows: indexes } = await db.rawQuery(
      `SELECT indexname, indexdef FROM pg_indexes
       WHERE tablename IN ('inbox_notifications', 'inbox_mutes') ORDER BY indexname`
    )
    const columnsOf = Object.fromEntries(
      indexes.map((row: { indexname: string; indexdef: string }) => [
        row.indexname,
        row.indexdef.slice(row.indexdef.lastIndexOf('(') + 1, -1),
      ])
    )
    assert.containsSubset(columnsOf, {
      inbox_notifications_snoozed: 'notifiable_type, notifiable_id, tenant_id, snoozed_until',
      inbox_notifications_snoozed_until: 'snoozed_until',
      inbox_notifications_collapse:
        'notifiable_type, notifiable_id, tenant_id, group_key, collapses_until',
      inbox_notifications_key: 'unique_key, id',
      inbox_mutes_unique: 'notifiable_type, notifiable_id, tenant_id, group_key',
    })

    const { rows: mutes } = await db.rawQuery(
      `SELECT column_name, character_maximum_length FROM information_schema.columns
       WHERE table_name = 'inbox_mutes' ORDER BY ordinal_position`
    )
    assert.deepEqual(
      mutes.map(
        (row: { column_name: string; character_maximum_length: number | null }) =>
          `${row.column_name}:${row.character_maximum_length ?? ''}`
      ),
      [
        'id:',
        'notifiable_type:100',
        'notifiable_id:100',
        'tenant_id:100',
        'group_key:255',
        'created_at:',
      ]
    )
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

  test('POST /:id/complete records the result and marks the item read', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const item = (await store(user, withActions()))!

    const response = await client
      .post(`/_notifications/${item.id}/complete`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ action: 0 })

    response.assertStatus(200)
    await item.refresh()
    assert.isNotNull(item.readAt)
    assert.isNotNull(item.seenAt)
    assert.containsSubset(item.result, { action: 0 })

    // The text is the action's `result`, resolved when the item is read.
    const shown = await client.get(`/_notifications/${item.id}`).loginAs(user).accept('json')
    assert.containsSubset(shown.body().item.result, { action: 0, message: 'Approved' })
  })

  test('POST /:id/complete answers 422 for an action without a result', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const item = (await store(user, withActions()))!

    const response = await client
      .post(`/_notifications/${item.id}/complete`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ action: 1 })

    response.assertStatus(422)
    await item.refresh()
    assert.isNull(item.result)
  })

  test('POST /:id/complete keeps the read date of an item already read', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const item = (await store(user, withActions()))!
    const readAt = DateTime.now().minus({ days: 1 }).startOf('second')
    item.merge({ readAt, seenAt: readAt })
    await item.save()

    const response = await client
      .post(`/_notifications/${item.id}/complete`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ action: 0 })

    response.assertStatus(200)
    await item.refresh()
    assert.equal(item.readAt?.toMillis(), readAt.toMillis())
    assert.containsSubset(item.result, { action: 0 })
  })

  test('inbox:prune deletes the items read long ago and keeps the rest', async ({ assert }) => {
    const user = await UserFactory.create()
    const old = (await store(user))!
    const recent = (await store(user))!
    const unread = (await store(user))!
    old.merge({ readAt: DateTime.now().minus({ days: 120 }) })
    await old.save()
    recent.merge({ readAt: DateTime.now() })
    await recent.save()

    await ace.boot()
    const command = await ace.exec('inbox:prune', ['--days=90'])

    assert.equal(command.exitCode, 0)
    const rows = await user.inbox()
    assert.sameMembers(
      rows.map(({ id }) => id),
      [recent.id, unread.id]
    )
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
