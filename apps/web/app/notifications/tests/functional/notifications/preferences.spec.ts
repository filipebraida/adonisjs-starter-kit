import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { UserFactory } from '#auth/database/factories/user'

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

  test('the shared prop says preferences and the pause are on', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.get('/notifications').loginAs(user).withInertia()

    response.assertStatus(200)
    assert.isTrue(response.inertiaProps.inbox.preferences)
    assert.deepEqual(response.inertiaProps.inbox.pause, { presets: [30, 60, 120, 'tomorrow'] })
  })
})
