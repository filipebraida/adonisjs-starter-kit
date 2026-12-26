import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import { AUTHZ_TABLES, AuthzService } from '@adonis-agora/authz'
import authz from '@adonis-agora/authz/services/main'

import CreateRole from '#auth/actions/create_role'
import DeleteRole from '#auth/actions/delete_role'
import UpdateRoleCapabilities from '#auth/actions/update_role_capabilities'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import RoleHasMembersException from '#auth/exceptions/role_has_members_exception'
import RoleNotFoundException from '#auth/exceptions/role_not_found_exception'
import StructuralRoleException from '#auth/exceptions/structural_role_exception'
import UnknownCapabilityException from '#auth/exceptions/unknown_capability_exception'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { marker } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'

test.group('Role actions', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.teardown(() => sinon.restore())

  test('creates an institutional role and records it on the executor', async ({ assert }) => {
    const admin = await UserFactory.create()

    await new CreateRole().handle({ name: 'auditor', executor: admin })

    assert.include(await authz.store.listRoles(), 'auditor')
    const audit = await admin.audits().where('event', AUDIT_EVENTS.ROLE_CREATED).firstOrFail()
    assert.deepEqual(audit.metadata?.role, 'auditor')
  })

  test('a role whose audit fails is not created', async ({ assert }) => {
    const admin = await UserFactory.create()
    const audit = sinon.stub(admin, 'auditCustom').rejects(new Error('audit store down'))

    await assert.rejects(
      () => new CreateRole().handle({ name: 'unaudited', executor: admin }),
      'audit store down'
    )

    sinon.assert.calledOnceWithExactly(audit, AUDIT_EVENTS.ROLE_CREATED, {
      metadata: { role: 'unaudited' },
    })
    assert.notInclude(await authz.store.listRoles(), 'unaudited')
  })

  test('refuses to create, edit or delete a role defined in code', async ({ assert }) => {
    const admin = await UserFactory.create()

    await assert.rejects(
      () => new CreateRole().handle({ name: ROLES.ADMIN, executor: admin }),
      StructuralRoleException
    )
    await assert.rejects(
      () =>
        new UpdateRoleCapabilities().handle({
          role: ROLES.USER,
          capabilities: [],
          executor: admin,
        }),
      StructuralRoleException
    )
    await assert.rejects(
      () => new DeleteRole().handle({ role: ROLES.ADMIN, executor: admin }),
      StructuralRoleException
    )
  })

  test('sets the capabilities to exactly the list and records before and after', async ({
    assert,
  }) => {
    const admin = await UserFactory.create()
    await new CreateRole().handle({ name: 'auditor', executor: admin })
    await authz.store.givePermissionToRole('auditor', CAPABILITIES_AUTH.usersManageRoles)

    await new UpdateRoleCapabilities().handle({
      role: 'auditor',
      capabilities: [],
      executor: admin,
    })

    assert.deepEqual(await authz.store.getRolePermissions('auditor'), [])
    const audit = await admin
      .audits()
      .where('event', AUDIT_EVENTS.ROLE_CAPABILITIES_CHANGED)
      .firstOrFail()
    assert.deepEqual(audit.oldValues, { capabilities: [CAPABILITIES_AUTH.usersManageRoles] })
    assert.deepEqual(audit.newValues, { capabilities: [] })
  })

  test('refuses a capability outside the vocabulary', async ({ assert }) => {
    const admin = await UserFactory.create()
    await new CreateRole().handle({ name: 'auditor', executor: admin })

    await assert.rejects(
      () =>
        new UpdateRoleCapabilities().handle({
          role: 'auditor',
          capabilities: ['nothing.real'],
          executor: admin,
        }),
      UnknownCapabilityException
    )
  })

  test('refuses to edit a role that was never created', async ({ assert }) => {
    const admin = await UserFactory.create()

    await assert.rejects(
      () =>
        new UpdateRoleCapabilities().handle({ role: 'ghost', capabilities: [], executor: admin }),
      RoleNotFoundException
    )
    assert.notInclude(await authz.store.listRoles(), 'ghost')
  })

  test('deletes a role nobody holds, but not one somebody does', async ({ assert }) => {
    const admin = await UserFactory.create()
    const member = await UserFactory.create()
    await new CreateRole().handle({ name: 'auditor', executor: admin })
    await new CreateRole().handle({ name: 'reviewer', executor: admin })
    await withRole(member, 'reviewer')

    await new DeleteRole().handle({ role: 'auditor', executor: admin })
    await assert.rejects(
      () => new DeleteRole().handle({ role: 'reviewer', executor: admin }),
      RoleHasMembersException
    )

    const roles = await authz.store.listRoles()
    assert.notInclude(roles, 'auditor')
    assert.include(roles, 'reviewer')
  })

  test('creating a role that exists records no creation', async ({ assert }) => {
    const admin = await UserFactory.create()
    const other = await UserFactory.create()
    await new CreateRole().handle({ name: 'auditor', executor: admin })

    await new CreateRole().handle({ name: 'auditor', executor: other })

    assert.include(await authz.store.listRoles(), 'auditor')
    assert.isEmpty(await other.audits().where('event', AUDIT_EVENTS.ROLE_CREATED))
  })

  test('saving the same capabilities records no change', async ({ assert }) => {
    const admin = await UserFactory.create()
    await new CreateRole().handle({ name: 'auditor', executor: admin })
    const input = {
      role: 'auditor',
      capabilities: [CAPABILITIES_AUTH.usersManageRoles],
      executor: admin,
    }

    await new UpdateRoleCapabilities().handle(input)
    await new UpdateRoleCapabilities().handle(input)

    const audits = await admin.audits().where('event', AUDIT_EVENTS.ROLE_CAPABILITIES_CHANGED)
    assert.lengthOf(audits, 1)
  })
})

test.group('Role actions, two at once', () => {
  test('one of two creations of the same name is recorded', async ({ assert, cleanup }) => {
    const name = marker('role').toLowerCase()
    const executors = await UserFactory.createMany(2)
    for (const executor of executors) await withRole(executor, ROLES.ADMIN)
    cleanup(async () => {
      await authz.store.deleteRole(name)
      for (const executor of executors) await executor.delete()
    })

    await contend(
      (trx) => trx.from(AUTHZ_TABLES.roles).where('name', ROLES.ADMIN).forUpdate(),
      executors.map((executor) => () => new CreateRole().handle({ name, executor }))
    )

    const audits = await Promise.all(
      executors.map((executor) =>
        executor.audits().where('event', AUDIT_EVENTS.ROLE_CREATED).first()
      )
    )
    assert.lengthOf(audits.filter(Boolean), 1)
    assert.include(await authz.store.listRoles(), name)
  })

  test('a role being assigned is not deleted under its new member', async ({ assert, cleanup }) => {
    const name = marker('role').toLowerCase()
    const [member, executor] = await UserFactory.createMany(2)
    cleanup(async () => {
      await authz.store.deleteRole(name)
      await member.delete()
      await executor.delete()
    })
    await authz.store.createRole(name)

    const service = await app.container.make(AuthzService)
    const ref = service.refOf(member)!

    const [result] = await contend(
      (trx) => authz.store.withClient(trx).assignRole(ref, name),
      [() => new DeleteRole().handle({ role: name, executor })]
    )

    assert.instanceOf((result as PromiseRejectedResult).reason, RoleHasMembersException)
    assert.deepEqual(await member.getRoles(), [name])
  })
})
