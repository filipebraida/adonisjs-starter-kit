import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { InboxMessage } from 'adonis-inertia-notifications'
import inbox from 'adonis-inertia-notifications/services/main'
import {
  assertMuted,
  assertNotMuted,
  assertNotSnoozed,
  assertSnoozed,
} from 'adonis-inertia-notifications/testing'
import { DateTime } from 'luxon'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'
import { marker } from '#tests/helpers/marker'

const targetOf = (user: User) => ({ type: 'users', id: String(user.id), tenantId: null })

/** Stores an item straight through the inbox, as the channel does on a send. */
function store(user: User, message = InboxMessage.make(marker('item')).type('test')) {
  return inbox.store(targetOf(user), message)
}

const tomorrow = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

test.group('Inbox snooze', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('POST /:id/snooze hides the item from the inbox and its counts; unsnooze brings it back', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const kept = (await store(user))!
    const item = (await store(user))!
    const target = targetOf(user)

    const snoozed = await client
      .post(`/_notifications/${item.id}/snooze`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ until: tomorrow() })

    snoozed.assertStatus(200)
    await assertSnoozed(assert, inbox, target, item.id)
    const list = await client.get('/_notifications').loginAs(user).accept('json')
    assert.deepEqual(
      list.body().items.map(({ id }: { id: string }) => id),
      [kept.id]
    )
    assert.containsSubset(list.body().counts, { unread: 1, unseen: 1 })
    const tab = await client.get('/_notifications?filter=snoozed').loginAs(user).accept('json')
    assert.deepEqual(
      tab.body().items.map(({ id }: { id: string }) => id),
      [item.id]
    )

    const unsnoozed = await client
      .post(`/_notifications/${item.id}/unsnooze`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    unsnoozed.assertStatus(200)
    await assertNotSnoozed(assert, inbox, target, item.id)
    const back = await client.get('/_notifications').loginAs(user).accept('json')
    assert.deepEqual(
      back.body().items.map(({ id }: { id: string }) => id),
      [item.id, kept.id]
    )
    assert.containsSubset(back.body().counts, { unread: 2 })
  })

  test('POST /:id/snooze refuses a time in the past', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const item = (await store(user))!

    const response = await client
      .post(`/_notifications/${item.id}/snooze`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ until: new Date(Date.now() - 60 * 60 * 1000).toISOString() })

    response.assertStatus(422)
    await assertNotSnoozed(assert, inbox, targetOf(user), item.id)
  })

  test('an ended snooze comes back on the next read: on top, unread, under a new id', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const item = (await store(user))!
    item.merge({ readAt: DateTime.now(), seenAt: DateTime.now() })
    await item.save()
    const newer = (await store(user))!
    // As if it had been snoozed and its time went by with nobody reading.
    await db
      .from('inbox_notifications')
      .where('id', item.id)
      .update({ snoozed_until: DateTime.now().minus({ minutes: 5 }).toSQL() })

    const response = await client.get('/_notifications').loginAs(user).accept('json')

    const items = response.body().items as { id: string; title: string; readAt: string | null }[]
    assert.lengthOf(items, 2)
    assert.notEqual(items[0].id, item.id)
    assert.equal(items[0].title, item.data.title)
    assert.isNull(items[0].readAt)
    assert.equal(items[1].id, newer.id)
    assert.containsSubset(response.body().counts, { unread: 2 })
    await assertNotSnoozed(assert, inbox, targetOf(user), items[0].id)
  })

  test('the page renders the Snoozed list from ?filter=snoozed', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await store(user)
    const item = (await store(user))!
    await inbox.snooze(targetOf(user), [item.id], new Date(tomorrow()))

    const response = await client.get('/notifications?filter=snoozed').loginAs(user).withInertia()

    response.assertInertiaComponent('notifications/index')
    const props = response.inertiaProps as {
      filter: string
      notifications: { data: { id: string; snoozedUntil: string | null }[] }
    }
    assert.equal(props.filter, 'snoozed')
    assert.deepEqual(
      props.notifications.data.map(({ id }) => id),
      [item.id]
    )
    assert.isNotNull(props.notifications.data[0].snoozedUntil)
  })
})

test.group('Inbox mute', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('POST /:id/mute stops storing the thread, but a mention goes through; unmute resumes it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const target = targetOf(user)
    const thread = marker('thread')
    const inThread = (title = marker('reply')) =>
      InboxMessage.make(title).type('test').group(thread)
    const item = (await store(user, inThread()))!

    const muted = await client
      .post(`/_notifications/${item.id}/mute`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    muted.assertStatus(200)
    assert.containsSubset(muted.body().change, { action: 'mute', group: thread })
    await assertMuted(assert, inbox, target, thread)
    assert.isNull(await store(user, inThread()))
    assert.isNotNull(await store(user, inThread().mention()))
    const list = await client.get('/_notifications').loginAs(user).accept('json')
    assert.isTrue(list.body().items.every((row: { muted: boolean }) => row.muted))

    const unmuted = await client
      .post(`/_notifications/${item.id}/unmute`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    unmuted.assertStatus(200)
    await assertNotMuted(assert, inbox, target, thread)
    assert.isNotNull(await store(user, inThread()))
    assert.lengthOf(await user.inbox().where('group_key', thread), 3)
  })

  test('POST /:id/mute answers 404 for an item without a thread', async ({ client }) => {
    const user = await UserFactory.create()
    const item = (await store(user))!

    const response = await client
      .post(`/_notifications/${item.id}/mute`)
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    response.assertStatus(404)
  })
})
