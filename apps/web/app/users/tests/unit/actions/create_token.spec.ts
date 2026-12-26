import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import CreateToken from '#users/actions/create_token'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'

test.group('CreateToken', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.teardown(() => sinon.restore())

  test('generates a token bound to the owner with a custom name', async ({ assert }) => {
    const owner = await UserFactory.create()

    const created = await new CreateToken().handle({ owner, name: 'CI Bot' })

    assert.isNotEmpty(created.type)
    assert.isNotEmpty(created.token)

    const tokens = await User.accessTokens.all(owner)
    assert.lengthOf(tokens, 1)
    assert.equal(tokens[0].name, 'CI Bot')
  })

  test('uses "Secret Token" as the default name', async ({ assert }) => {
    const owner = await UserFactory.create()

    await new CreateToken().handle({ owner })

    const tokens = await User.accessTokens.all(owner)
    assert.equal(tokens[0].name, 'Secret Token')
  })

  test('records the token creation on the owner, without the secret', async ({ assert }) => {
    const owner = await UserFactory.create()

    const created = await new CreateToken().handle({ owner, name: 'CI Bot' })

    const audit = await owner.audits().where('event', AUDIT_EVENTS.TOKEN_CREATED).firstOrFail()
    assert.equal(audit.newValues?.name, 'CI Bot')
    assert.notInclude(JSON.stringify(audit.newValues), created.token)
  })

  test('a token whose audit fails does not stay behind', async ({ assert }) => {
    const owner = await UserFactory.create()
    sinon.stub(owner, 'auditCustom').rejects(new Error('audit store down'))

    await assert.rejects(
      () => new CreateToken().handle({ owner, name: 'CI Bot' }),
      'audit store down'
    )

    assert.isEmpty(await User.accessTokens.all(owner))
  })

  test('a token that cannot be taken back is logged by id, and the audit error stands', async ({
    assert,
  }) => {
    const owner = await UserFactory.create()
    sinon.stub(owner, 'auditCustom').rejects(new Error('audit store down'))
    sinon.stub(User.accessTokens, 'delete').rejects(new Error('token store down'))
    const log = sinon.stub(logger, 'error')

    await assert.rejects(
      () => new CreateToken().handle({ owner, name: 'CI Bot' }),
      'audit store down'
    )

    const [token] = await User.accessTokens.all(owner)
    const [fields] = log.firstCall.args as unknown as [Record<string, unknown>]
    assert.deepEqual(Object.keys(fields).sort(), ['err', 'tokenId', 'userId'])
    assert.equal(fields.tokenId, String(token.identifier))
    assert.equal(fields.userId, owner.id)
  })
})
