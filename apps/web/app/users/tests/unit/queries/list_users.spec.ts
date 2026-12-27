import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import ListUsers from '#users/queries/list_users'
import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import { withRole } from '#tests/helpers/rbac'
import { marker } from '#tests/helpers/marker'

test.group('ListUsers', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('filters by name substring (ilike)', async ({ assert }) => {
    const tag = marker('nome')
    await UserFactory.merge({ fullName: `${tag}-alpha`, email: `${tag}-a@example.test` }).create()
    await UserFactory.merge({ fullName: `${tag}-beta`, email: `${tag}-b@example.test` }).create()
    await UserFactory.merge({ fullName: 'ruido-fora-do-tag' }).create()

    const result = await new ListUsers().handle({ q: `${tag}-alp` }, { page: 1, perPage: 50 })

    const nomes = result.all().map((u) => u.fullName)
    assert.include(nomes, `${tag}-alpha`)
    assert.notInclude(nomes, `${tag}-beta`)
  })

  test('matches % and _ in the search literally, not as wildcards', async ({ assert }) => {
    const tag = marker('like')
    await UserFactory.merge({ fullName: `${tag}-alpha`, email: `${tag}-l@example.test` }).create()

    const underscore = await new ListUsers().handle({ q: `${tag}_alpha` }, { page: 1, perPage: 50 })
    const percent = await new ListUsers().handle({ q: `${tag}%alpha` }, { page: 1, perPage: 50 })

    assert.lengthOf(underscore.all(), 0)
    assert.lengthOf(percent.all(), 0)
  })

  test('filters by email substring (ilike)', async ({ assert }) => {
    const tag = marker('email').toLowerCase()
    await UserFactory.merge({ email: `${tag}-alpha@example.test` }).create()
    await UserFactory.merge({ email: `${tag}-beta@example.test` }).create()

    const result = await new ListUsers().handle({ q: `${tag}-al` }, { page: 1, perPage: 50 })

    const emails = result.all().map((u) => u.email)
    assert.include(emails, `${tag}-alpha@example.test`)
    assert.notInclude(emails, `${tag}-beta@example.test`)
  })

  test('filters by role (whereHas)', async ({ assert }) => {
    const tag = marker('role')
    const admin1 = await UserFactory.merge({ fullName: `${tag}-admin` }).create()
    await withRole(admin1, ROLES.ADMIN)
    const user1 = await UserFactory.merge({ fullName: `${tag}-user` }).create()
    await withRole(user1, ROLES.USER)

    const result = await new ListUsers().handle(
      { q: tag, roles: [ROLES.ADMIN] },
      { page: 1, perPage: 50 }
    )

    const nomes = result.all().map((u) => u.fullName)
    assert.include(nomes, `${tag}-admin`)
    assert.notInclude(nomes, `${tag}-user`)
  })

  test('sorts the matching names in both directions', async ({ assert }) => {
    const tag = marker('sort')
    await UserFactory.merge({ fullName: `${tag}-charlie` }).create()
    await UserFactory.merge({ fullName: `${tag}-alpha` }).create()
    await UserFactory.merge({ fullName: `${tag}-bravo` }).create()

    const result = await new ListUsers().handle(
      { q: tag, sort: 'fullName', order: 'asc' },
      { page: 1, perPage: 50 }
    )

    const descending = await new ListUsers().handle(
      { q: tag, sort: 'fullName', order: 'desc' },
      { page: 1, perPage: 50 }
    )
    const names = [`${tag}-alpha`, `${tag}-bravo`, `${tag}-charlie`]
    assert.deepEqual(
      result.all().map((user) => user.fullName),
      names
    )
    assert.deepEqual(
      descending.all().map((user) => user.fullName),
      names.toReversed()
    )
  })

  test('roles preload comes populated', async ({ assert }) => {
    const tag = marker('preload')
    const user = await UserFactory.merge({ fullName: `${tag}-x` }).create()
    await withRole(user, ROLES.ADMIN)

    const result = await new ListUsers().handle({ q: tag }, { page: 1, perPage: 50 })

    const encontrado = result.all().find((u) => u.id === user.id)
    assert.isNotNull(encontrado)
    assert.lengthOf(encontrado!.roles, 1)
    assert.equal(encontrado!.roles[0].name, ROLES.ADMIN)
  })

  test('past the last page gives the last one, as when its only row is deleted', async ({
    assert,
  }) => {
    const tag = marker('page')
    await UserFactory.merge([
      { fullName: `${tag}-a` },
      { fullName: `${tag}-b` },
      { fullName: `${tag}-c` },
    ]).createMany(3)
    const filters = { q: tag, sort: 'fullName', order: 'asc' } as const

    const past = await new ListUsers().handle(filters, { page: 3, perPage: 2 })
    const noMatch = await new ListUsers().handle({ q: `${tag}-none` }, { page: 3, perPage: 2 })

    assert.equal(past.currentPage, 2)
    assert.deepEqual(
      past.all().map((user) => user.fullName),
      [`${tag}-c`]
    )
    assert.lengthOf(noMatch.all(), 0)
  })
})
