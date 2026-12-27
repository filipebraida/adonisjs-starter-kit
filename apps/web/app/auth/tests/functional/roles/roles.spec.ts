import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { assertToast } from 'adonis-inertia-notifications/testing'

import authz from '@adonis-agora/authz/services/main'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { ROLES } from '#auth/enums/role'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { UserFactory } from '#auth/database/factories/user'
import { assertForbiddenRedirect } from '#tests/helpers/http'
import { withRole } from '#tests/helpers/rbac'

test.group('Endpoint /roles', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('a regular user is turned away', async ({ client }) => {
    const user = await UserFactory.create()
    await withRole(user, ROLES.USER)

    const response = await client.get('/roles').loginAs(user).redirects(0)

    assertForbiddenRedirect(response)
  })

  test('an admin sees the roles page', async ({ client }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const response = await client.get('/roles').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('auth/roles/index')
  })

  test('an admin creates a role and ticks its capabilities', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    await client
      .post('/roles')
      .form({ name: 'Auditor' })
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)
    await client
      .put('/roles/auditor')
      .json({ capabilities: [CAPABILITIES_AUTH.usersManageRoles] })
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    assert.deepEqual(await authz.store.getRolePermissions('auditor'), [
      CAPABILITIES_AUTH.usersManageRoles,
    ])
  })

  test('an empty list revokes every capability; no list at all is refused', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    await authz.store.createRole('reviewer')
    await authz.store.givePermissionToRole('reviewer', CAPABILITIES_AUTH.usersManageRoles)
    const send = (body: object) =>
      client.put('/roles/reviewer').json(body).loginAs(admin).withCsrfToken().redirects(0)

    const refused = await send({})
    assert.property(refused.flashMessage('inputErrorsBag'), 'capabilities')
    assert.deepEqual(await authz.store.getRolePermissions('reviewer'), [
      CAPABILITIES_AUTH.usersManageRoles,
    ])

    await send({ capabilities: [] })
    assert.deepEqual(await authz.store.getRolePermissions('reviewer'), [])
  })

  test('capabilities the app does not know go away only together, by not being listed', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    await authz.store.createRole('reviewer')
    const known = CAPABILITIES_AUTH.usersManageRoles
    const stored = ['reports.export', 'reports.read', known]
    for (const capability of stored) {
      await authz.store.givePermissionToRole('reviewer', capability)
    }
    const save = async (capabilities: string[]) => {
      const response = await client
        .put('/roles/reviewer')
        .json({ capabilities })
        .loginAs(admin)
        .withCsrfToken()
        .redirects(0)
      const now = await authz.store.getRolePermissions('reviewer')
      return { response, now: now.sort() }
    }

    const partly = await save(['reports.read', known])
    assertToast(assert, partly.response, {
      type: 'error',
      title: 'Unknown capability: reports.read.',
    })
    assert.deepEqual(partly.now, stored)

    const removed = await save([known])
    assert.deepEqual(removed.now, [known])
    const [audit, ...others] = await admin
      .audits()
      .where('event', AUDIT_EVENTS.ROLE_CAPABILITIES_CHANGED)
    assert.isEmpty(others)
    assert.deepEqual(audit.oldValues, { capabilities: stored })
    assert.deepEqual(audit.newValues, { capabilities: [known] })

    const granted = await save(['reports.read', known])
    assert.deepEqual(granted.now, [known])
  })

  test('deleting a role somebody holds shows the reason in a toast and keeps it', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    await authz.store.createRole('reviewer')
    await withRole(await UserFactory.create(), 'reviewer')

    const response = await client
      .delete('/roles/reviewer')
      .header('referer', '/roles')
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/roles')
    assertToast(assert, response, {
      type: 'error',
      title: '1 user still has this role. Remove it from them before deleting it.',
    })
    assert.include(await authz.store.listRoles(), 'reviewer')
  })

  test('a role defined in code cannot be deleted: the reason shows in a toast', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const response = await client
      .delete(`/roles/${ROLES.USER}`)
      .header('referer', '/roles')
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assertToast(assert, response, {
      type: 'error',
      title: 'Built-in roles cannot be created, edited or deleted here.',
    })
  })

  test('changing a role that does not exist shows the reason in a toast', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const response = await client
      .put('/roles/ghost')
      .json({ capabilities: [] })
      .header('referer', '/roles')
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assertToast(assert, response, { type: 'error', title: 'The role ghost does not exist.' })
    assert.notInclude(await authz.store.listRoles(), 'ghost')
  })

  test('a capability outside the vocabulary shows the reason in a toast', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    await authz.store.createRole('reviewer')

    const response = await client
      .put('/roles/reviewer')
      .json({ capabilities: ['nothing.real'] })
      .header('referer', '/roles')
      .loginAs(admin)
      .withCsrfToken()
      .redirects(0)

    response.assertStatus(302)
    assertToast(assert, response, {
      type: 'error',
      title: 'Unknown capability: nothing.real.',
    })
    assert.deepEqual(await authz.store.getRolePermissions('reviewer'), [])
  })

  test('without users.manage_roles nobody creates, changes or deletes a role, the manager included', async ({
    client,
    assert,
  }) => {
    const manager = await UserFactory.create()
    await withRole(manager, ROLES.MANAGER)
    await authz.store.createRole('reviewer')

    const created = await client
      .post('/roles')
      .form({ name: 'intruder' })
      .loginAs(manager)
      .withCsrfToken()
      .redirects(0)
    const changed = await client
      .put('/roles/reviewer')
      .json({ capabilities: [CAPABILITIES_AUTH.usersManageRoles] })
      .loginAs(manager)
      .withCsrfToken()
      .redirects(0)
    const deleted = await client
      .delete('/roles/reviewer')
      .loginAs(manager)
      .withCsrfToken()
      .redirects(0)

    for (const response of [created, changed, deleted]) assertForbiddenRedirect(response)
    const roles = await authz.store.listRoles()
    assert.notInclude(roles, 'intruder')
    assert.include(roles, 'reviewer')
    assert.deepEqual(await authz.store.getRolePermissions('reviewer'), [])
  })
})
