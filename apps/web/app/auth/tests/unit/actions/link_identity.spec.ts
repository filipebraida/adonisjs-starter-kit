import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import LinkIdentity from '#auth/actions/link_identity'
import { UserFactory } from '#auth/database/factories/user'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import IdentityLinkException from '#auth/exceptions/identity_link_exception'
import User from '#auth/models/user'
import UserIdentity from '#auth/models/user_identity'
import { contend } from '#tests/helpers/contention'
import { marker } from '#tests/helpers/marker'

const link = (target: User, providerUserId: string) => () =>
  new LinkIdentity().handle({
    target,
    provider: 'google',
    providerUserId,
    proof: 'confirmed_before',
  })

test.group('LinkIdentity', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('the same one again changes nothing; another of the provider is refused', async ({
    db,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    await link(user, 'first')()
    await link(user, 'first')()

    const [refused] = await Promise.allSettled([link(user, 'second')()])

    assert.equal(refused.status === 'rejected' && refused.reason.failure, 'replaced')
    await db.assertHas('user_identities', { user_id: user.id }, 1)
    await db.assertHas('user_identities', { user_id: user.id, provider_user_id: 'first' }, 1)
    assert.lengthOf(await user.audits().where('event', AUDIT_EVENTS.IDENTITY_LINKED), 1)
  })
})

test.group('LinkIdentity, two at once', () => {
  test('one confirmation sent twice links once and is recorded once', async ({
    db,
    assert,
    cleanup,
  }) => {
    using events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.create()
    cleanup(() => user.delete())
    const id = marker('one')

    const results = await contend(
      (trx) => User.query({ client: trx }).where('id', user.id).forUpdate().firstOrFail(),
      [link(user, id), link(user, id)]
    )

    assert.deepEqual(
      results.map(({ status }) => status),
      ['fulfilled', 'fulfilled']
    )
    await db.assertHas('user_identities', { user_id: user.id }, 1)
    assert.lengthOf(await user.audits().where('event', AUDIT_EVENTS.IDENTITY_LINKED), 1)
    events.assertEmittedCount('user:access_changed', 1)
  })

  test('one identity claimed by two accounts goes to one of them', async ({ assert, cleanup }) => {
    using _events = emitter.fake(['user:access_changed'])
    const users = await UserFactory.createMany(2)
    cleanup(async () => {
      for (const user of users) await user.delete()
    })
    const id = marker('claimed')

    const results = await contend(
      (trx) =>
        User.query({ client: trx })
          .whereIn(
            'id',
            users.map((user) => user.id)
          )
          .forUpdate(),
      users.map((user) => link(user, id))
    )

    const refused = results.filter((result) => result.status === 'rejected')
    assert.lengthOf(refused, 1)
    assert.instanceOf(refused[0].reason, IdentityLinkException)
    assert.equal(refused[0].reason.failure, 'taken')
    assert.lengthOf(await UserIdentity.query().where('providerUserId', id), 1)
  })
})
