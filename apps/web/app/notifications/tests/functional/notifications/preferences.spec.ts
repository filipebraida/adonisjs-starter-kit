import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import inbox from 'adonis-inertia-notifications/services/main'
import {
  assertChannelPreferenceSet,
  assertPreferenceSet,
} from 'adonis-inertia-notifications/testing'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'

const targetOf = (user: User) => ({ type: 'users', id: String(user.id), tenantId: null })

test.group('Notification preferences', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('GET /preferences answers the kit table in the reader language: account locked, team by app and e-mail', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const en = await client
      .get('/_notifications/preferences')
      .loginAs(user)
      .header('X-User-Language', 'en')
      .accept('json')

    en.assertStatus(200)
    assert.deepEqual(
      en.body().channels.map(({ key, label }: { key: string; label: string }) => [key, label]),
      [
        ['inbox', 'In the app'],
        ['mail', 'Email'],
      ]
    )
    assert.containsSubset(en.body().categories, [
      { key: 'account', label: 'Account', locked: true, channels: { inbox: true, mail: true } },
      { key: 'team', label: 'Team', locked: false, channels: { inbox: true, mail: true } },
    ])

    const pt = await client
      .get('/_notifications/preferences')
      .loginAs(user)
      .header('X-User-Language', 'pt')
      .accept('json')
    assert.deepEqual(
      pt.body().channels.map(({ label }: { label: string }) => label),
      ['No app', 'E-mail']
    )
    assert.equal(pt.body().categories[1].description, 'Convites e novidades da sua equipe.')
  })

  test('turning team off by e-mail holds; the channel switched off and on keeps it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const target = targetOf(user)

    const saved = await client
      .post('/_notifications/preferences')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ preferences: { team: { mail: false } } })

    saved.assertStatus(200)
    await assertPreferenceSet(assert, inbox, target, 'team', 'mail', false)
    await assertPreferenceSet(assert, inbox, target, 'team', 'inbox', true)

    for (const on of [false, true]) {
      const response = await client
        .post('/_notifications/preferences')
        .loginAs(user)
        .withCsrfToken()
        .accept('json')
        .json({ channels: { mail: on } })
      response.assertStatus(200)
      await assertChannelPreferenceSet(assert, inbox, target, 'mail', on)
    }
    await assertPreferenceSet(assert, inbox, target, 'team', 'mail', false)
  })

  test('the account notices stay on: a save of them is ignored', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/_notifications/preferences')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ preferences: { account: { inbox: false, mail: false } } })

    response.assertStatus(200)
    await assertPreferenceSet(assert, inbox, targetOf(user), 'account', 'inbox', true)
    await assertPreferenceSet(assert, inbox, targetOf(user), 'account', 'mail', true)
  })

  test('the shared prop says preferences and the pause are on', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.get('/notifications').loginAs(user).withInertia()

    response.assertStatus(200)
    assert.isTrue(response.inertiaProps.inbox.preferences)
    assert.deepEqual(response.inertiaProps.inbox.pause, { presets: [30, 60, 120, 'tomorrow'] })
  })
})
