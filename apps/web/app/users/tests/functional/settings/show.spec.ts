import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import inbox from 'adonis-inertia-notifications/services/main'

import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { withRole } from '#tests/helpers/rbac'

test.group('Endpoint /settings', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('without auth redirects to login', async ({ client, assert }) => {
    const response = await client.get('/settings').redirects(0)
    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')
  })

  test('regular user gets in and does not see tokens (no permission)', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client.get('/settings').loginAs(user).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('users/settings')
    assert.deepEqual(response.inertiaProps.tokens, [])
  })

  test('admin gets in and sees their own profile', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const response = await client.get('/settings').loginAs(admin).withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.profile.id, admin.id)
  })

  test('the page carries the notification preferences, in the reader language', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client
      .get('/settings')
      .loginAs(user)
      .header('X-User-Language', 'pt')
      .withInertia()

    response.assertStatus(200)
    const preferences = response.inertiaProps.notificationPreferences
    assert.deepEqual(
      preferences.categories.map(({ key, locked }: { key: string; locked: boolean }) => [
        key,
        locked,
      ]),
      [
        ['account', true],
        ['team', false],
      ]
    )
    assert.equal(preferences.channels[0].label, 'No app')
  })

  test('a failed preferences read leaves the rest of the page, the table loads in the browser', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)
    // A database without the preferences table, say.
    const preferencesFor = inbox.preferencesFor
    inbox.preferencesFor = async () => {
      throw new Error('relation "inbox_preferences" does not exist')
    }
    cleanup(() => {
      inbox.preferencesFor = preferencesFor
    })

    const response = await client.get('/settings').loginAs(user).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('users/settings')
    assert.equal(response.inertiaProps.profile.id, user.id)
    assert.isNull(response.inertiaProps.notificationPreferences)
  })
})
