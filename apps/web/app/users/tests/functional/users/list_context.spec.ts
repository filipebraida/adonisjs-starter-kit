import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import { UserFactory } from '#auth/database/factories/user'
import { ROLES } from '#auth/enums/role'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'

const LIST = '/users?q=ana&roles[]=user&perPage=5&page=2&sort=fullName&order=desc'

async function actors() {
  const admin = await UserFactory.create()
  await withRole(admin, ROLES.ADMIN)
  const target = await UserFactory.create()
  await withRole(target, ROLES.USER)
  return { admin, target }
}

test.group('Users list, back from a change', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('saving an edit returns to the list as it was left', async ({ client, assert }) => {
    const { admin, target } = await actors()

    const response = await client
      .put(`/users/${target.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .header('referer', LIST)
      .redirects(0)
      .json({ fullName: 'Nome Alterado', email: target.email, role: ROLES.USER })

    response.assertStatus(302)
    assert.equal(response.header('location'), LIST)
  })

  test('deleting returns to the list as it was left', async ({ client, assert, db }) => {
    const { admin, target } = await actors()

    const response = await client
      .delete(`/users/${target.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .header('referer', LIST)
      .redirects(0)

    response.assertStatus(302)
    assert.equal(response.header('location'), LIST)
    await db.assertModelMissing(target)
  })

  test('from any other address the way back is the plain list')
    .with([
      { from: 'the form opened by its own link', referer: '/users/1/edit?q=ana' },
      { from: 'another screen', referer: '/dashboard?q=ana' },
      { from: 'a path that only starts like the list', referer: '/users/activity?q=ana' },
      { from: 'another site', referer: 'https://evil.example/users?q=ana' },
      { from: 'a host relative address', referer: '//evil.example/users?q=ana' },
      { from: 'something that is not an address', referer: 'javascript:alert(1)' },
    ])
    .run(async ({ client, assert }, { referer }) => {
      const { admin, target } = await actors()

      const response = await client
        .delete(`/users/${target.id}`)
        .loginAs(admin)
        .withCsrfToken()
        .header('referer', referer)
        .redirects(0)

      response.assertStatus(302)
      assert.equal(response.header('location'), '/users')
    })

  test('without a Referer the way back is the plain list', async ({ client, assert }) => {
    const { admin, target } = await actors()

    const response = await client
      .delete(`/users/${target.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    assert.equal(response.header('location'), '/users')
  })

  // An open page-modal takes any other spelling of the address for a
  // navigation: it closes, and what was typed is lost.
  test('a refused form comes back to the same address, spelled the same', async ({
    client,
    assert,
  }) => {
    const { admin, target } = await actors()

    const response = await client
      .put(`/users/${target.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .withInertia()
      .header('referer', LIST)
      .redirects(0)
      .json({ fullName: 'x', email: 'invalid', role: ROLES.USER })

    assert.equal(response.header('location'), LIST)
  })

  test('a refused current password comes back to the same address', async ({ client, assert }) => {
    const { admin } = await actors()

    const response = await client
      .put(`/users/${admin.id}`)
      .loginAs(admin)
      .withCsrfToken()
      .withInertia()
      .header('referer', LIST)
      .redirects(0)
      .json({
        fullName: admin.fullName,
        email: taggedEmail(marker('unconfirmed')),
        role: ROLES.ADMIN,
      })

    assert.equal(response.header('location'), LIST)
  })
})
