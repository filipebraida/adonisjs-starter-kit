import testUtils from '@adonisjs/core/services/test_utils'
import lucid from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

import { AUTHZ_TABLES } from '@adonis-agora/authz'
import authz from '@adonis-agora/authz/services/main'

import DeleteUser from '#users/actions/delete_user'
import UpdateUser from '#users/actions/update_user'
import { ROLES } from '#auth/enums/role'
import LastAdminException from '#auth/exceptions/last_admin_exception'
import { UserFactory } from '#auth/database/factories/user'
import { contend } from '#tests/helpers/contention'
import { withRole } from '#tests/helpers/rbac'

test.group('DeleteUser', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('removes the user from the database', async ({ db }) => {
    const alvo = await UserFactory.create()

    await new DeleteUser().handle({ target: alvo })

    await db.assertModelMissing(alvo)
  })

  test('the last administrator is not deleted, but one of two is', async ({ db, assert }) => {
    // Rolled back with the test: only the admins created here hold the role.
    await lucid.from(AUTHZ_TABLES.subjectRole).delete()
    const first = await UserFactory.create()
    await withRole(first, ROLES.ADMIN)
    const second = await UserFactory.create()
    await withRole(second, ROLES.ADMIN)

    await new DeleteUser().handle({ target: first })
    await assert.rejects(() => new DeleteUser().handle({ target: second }), LastAdminException)

    await db.assertModelMissing(first)
    await db.assertModelExists(second)
    assert.deepEqual(await second.getRoles(), [ROLES.ADMIN])
  })
})

test.group('Removing administrators, two at once', () => {
  test('two administrators removing each other leave one', async ({ assert, cleanup }) => {
    const [first, second] = await UserFactory.createMany(2)
    cleanup(async () => {
      await lucid.from('users').whereIn('id', [first.id, second.id]).delete()
    })
    await withRole(first, ROLES.ADMIN)
    await withRole(second, ROLES.ADMIN)

    const results = await contend<unknown>(
      (trx) => trx.from(AUTHZ_TABLES.roles).where('name', ROLES.ADMIN).forUpdate(),
      [
        () => new DeleteUser().handle({ target: first }),
        () =>
          new UpdateUser().handle({
            target: second,
            fullName: 'Demoted',
            email: second.email,
            role: ROLES.USER,
            executor: first,
          }),
      ]
    )

    const refused = results.filter((result) => result.status === 'rejected')
    assert.lengthOf(refused, 1)
    assert.instanceOf(refused[0].reason, LastAdminException)
    assert.isAbove(await authz.store.countSubjectsForRole(ROLES.ADMIN), 0)
  })
})
