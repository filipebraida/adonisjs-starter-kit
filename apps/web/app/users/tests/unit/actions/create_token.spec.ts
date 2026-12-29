import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import { Secret } from '@adonisjs/core/helpers'
import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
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

    const [token] = await User.accessTokens.all(owner)
    const audit = await owner.audits().where('event', AUDIT_EVENTS.TOKEN_CREATED).firstOrFail()
    assert.deepEqual(audit.newValues, { tokenId: String(token.identifier), name: 'CI Bot' })
    assert.notInclude(JSON.stringify(audit), created.token)
  })

  test("follows the options of the model's provider", async ({ assert }) => {
    const owner = await UserFactory.create()
    const configured = DbAccessTokensProvider.forModel(User, {
      type: 'kit_token',
      prefix: 'kit_',
      expiresIn: '1 day',
    })
    sinon.stub(User, 'accessTokens').value(configured)

    const created = await new CreateToken().handle({ owner })

    assert.equal(created.type, 'kit_token')
    assert.isTrue(created.token.startsWith('kit_'))
    const verified = await configured.verify(new Secret(created.token))
    assert.equal(verified?.tokenableId, owner.id)
    assert.exists(verified?.expiresAt)
  })
})

// Committed rows: inside the global transaction a token on another connection would not show.
test.group('CreateToken, committed', (group) => {
  group.each.teardown(() => sinon.restore())

  test('the token opens the account of its owner', async ({ assert, cleanup }) => {
    const owner = await UserFactory.create()
    cleanup(() => owner.delete())

    const created = await new CreateToken().handle({ owner })

    const verified = await User.accessTokens.verify(new Secret(created.token))
    assert.equal(verified?.tokenableId, owner.id)
    assert.equal(verified?.type, created.type)
    assert.deepEqual(verified?.abilities, ['*'])
    assert.isNull(verified?.expiresAt)
  })

  test('a token whose audit fails does not stay behind', async ({ assert, cleanup }) => {
    const owner = await UserFactory.create()
    cleanup(() => owner.delete())
    const audit = sinon.stub(User.prototype, 'auditCustom').rejects(new Error('audit store down'))

    await assert.rejects(() => new CreateToken().handle({ owner }), 'audit store down')

    sinon.assert.calledOnce(audit)
    assert.isEmpty(await User.accessTokens.all(owner))
  })

  test('a failure after both writes leaves neither the token nor its audit', async ({
    assert,
    cleanup,
  }) => {
    const owner = await UserFactory.create()
    cleanup(() => owner.delete())
    const written: Record<string, unknown[]> = {}
    // Raised once the token and its audit row are written: only a rollback undoes them.
    cleanup(
      emitter.on('audit:created', async ({ audit }) => {
        const { tokenId } = audit.newValues!
        const client = audit.$trx ?? db
        written.tokens = await client.from('auth_access_tokens').where('id', tokenId).select('id')
        written.audits = await client.from('audits').where('id', audit.id).select('id')
        written.visibleOutside = await User.accessTokens.all(owner)
        throw new Error('fails after the writes')
      })
    )

    await assert.rejects(() => new CreateToken().handle({ owner }), 'fails after the writes')

    assert.lengthOf(written.tokens, 1)
    assert.lengthOf(written.audits, 1)
    assert.isEmpty(await User.accessTokens.all(owner))
    assert.isEmpty(await owner.audits().where('event', AUDIT_EVENTS.TOKEN_CREATED))
    assert.isEmpty(written.visibleOutside)
  })

  test('one that fails takes nothing from another created at once', async ({ assert, cleanup }) => {
    const owner = await UserFactory.create()
    cleanup(() => owner.delete())
    cleanup(
      emitter.on('audit:created', ({ audit }) => {
        if (audit.newValues?.name === 'doomed') throw new Error('fails after the writes')
      })
    )

    const results = await Promise.allSettled(
      ['doomed', 'kept'].map((name) => new CreateToken().handle({ owner, name }))
    )

    assert.deepEqual(
      results.map(({ status }) => status),
      ['rejected', 'fulfilled']
    )
    const tokens = await User.accessTokens.all(owner)
    const audits = await owner.audits().where('event', AUDIT_EVENTS.TOKEN_CREATED)
    assert.deepEqual(
      tokens.map(({ name }) => name),
      ['kept']
    )
    assert.deepEqual(
      audits.map(({ newValues }) => newValues),
      [{ tokenId: String(tokens[0].identifier), name: 'kept' }]
    )
  })
})
