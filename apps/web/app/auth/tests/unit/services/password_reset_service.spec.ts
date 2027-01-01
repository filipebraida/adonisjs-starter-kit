import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { inspect } from 'node:util'

import { UserFactory } from '#auth/database/factories/user'
import ResetPasswordToken from '#auth/models/reset_password_token'
import PasswordResetService from '#auth/services/password_reset_service'
import { issueResetToken } from '#tests/helpers/reset_token'

test.group('PasswordResetService', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('the row holds the secret in no readable form, and the link still finds it', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const { id, token } = await issueResetToken(user)

    const row = await db.from('reset_password_tokens').where('id', id).firstOrFail()
    assert.match(token, /^[0-9a-f]{40}$/)
    assert.notInclude(JSON.stringify(row), token)

    const service = new PasswordResetService()
    const found = await service.getToken(token)
    assert.equal(found?.id, id)
    // What the table shows opens nothing.
    assert.isNull(await service.getToken(row.token_hash))
    assert.isNull(await service.getToken(row.token_encrypted))
  })

  test('neither the model nor what it serializes shows the secret', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id, token } = await issueResetToken(user)

    const resetToken = await ResetPasswordToken.findOrFail(id)

    assert.notInclude(inspect(resetToken, { depth: 5 }), token)
    assert.sameMembers(Object.keys(resetToken.serialize()), [
      'id',
      'userId',
      'createdAt',
      'expiresAt',
      'updatedAt',
    ])
  })

  test('an encrypted secret moved to another account opens nothing', async ({ assert }) => {
    const [user, other] = await UserFactory.createMany(2)
    const service = new PasswordResetService()
    const theirs = await service.generateToken(user)
    const mine = await service.generateToken(other)

    await mine.merge({ tokenEncrypted: theirs.tokenEncrypted }).save()

    assert.isNull(service.secretOf(mine))
    assert.isNull(await service.issuedToken(other.id, { resetTokenId: mine.id }))
  })
})
