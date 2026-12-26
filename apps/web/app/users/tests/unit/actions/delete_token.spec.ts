import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import CreateToken from '#users/actions/create_token'
import DeleteToken from '#users/actions/delete_token'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'
import { UserFactory } from '#auth/database/factories/user'

test.group('DeleteToken', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.teardown(() => sinon.restore())

  test('removes the token of the owner', async ({ assert }) => {
    const owner = await UserFactory.create()
    await new CreateToken().handle({ owner, name: 'para-deletar' })
    await new CreateToken().handle({ owner, name: 'sobrevivente' })

    const [alvo, mantido] = await User.accessTokens.all(owner)

    await new DeleteToken().handle({ owner, tokenId: String(alvo.identifier) })

    const remanescentes = await User.accessTokens.all(owner)
    assert.lengthOf(remanescentes, 1)
    assert.equal(remanescentes[0].identifier, mantido.identifier)
  })

  test('does not remove a token of another user even with a valid id', async ({ assert }) => {
    const owner = await UserFactory.create()
    const outro = await UserFactory.create()
    await new CreateToken().handle({ owner })
    await new CreateToken().handle({ owner: outro })

    const [tokenDoOwner] = await User.accessTokens.all(owner)

    await new DeleteToken().handle({ owner: outro, tokenId: String(tokenDoOwner.identifier) })

    const doOwnerAinda = await User.accessTokens.all(owner)
    assert.lengthOf(doOwnerAinda, 1)
  })

  test('records the revocation, and nothing when there was no token to revoke', async ({
    assert,
  }) => {
    const owner = await UserFactory.create()
    await new CreateToken().handle({ owner })
    const [token] = await User.accessTokens.all(owner)
    const tokenId = String(token.identifier)

    await new DeleteToken().handle({ owner, tokenId })
    await new DeleteToken().handle({ owner, tokenId })

    const audits = await owner.audits().where('event', AUDIT_EVENTS.TOKEN_REVOKED)
    assert.lengthOf(audits, 1)
    assert.deepEqual(audits[0].oldValues, { tokenId })
  })

  test('a failing audit surfaces, but never brings a revoked token back', async ({ assert }) => {
    const owner = await UserFactory.create()
    await new CreateToken().handle({ owner })
    const [token] = await User.accessTokens.all(owner)
    sinon.stub(owner, 'auditCustom').rejects(new Error('audit store down'))

    await assert.rejects(
      () => new DeleteToken().handle({ owner, tokenId: String(token.identifier) }),
      'audit store down'
    )

    assert.isEmpty(await User.accessTokens.all(owner))
  })
})
