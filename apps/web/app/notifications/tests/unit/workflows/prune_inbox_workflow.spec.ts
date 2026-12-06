import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import inbox from 'adonis-inertia-notifications/services/main'
import sinon from 'sinon'

import PruneInboxWorkflow from '#notifications/workflows/prune_inbox_workflow'

function engine() {
  const t = createTestEngine()
  const { name, version } = PruneInboxWorkflow.workflow
  t.engine.register(name, version, (ctx) => new PruneInboxWorkflow().run(ctx))
  return { t, name }
}

test.group('PruneInboxWorkflow', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('runs once a day and skips a day while a run is still pruning', ({ assert }) => {
    assert.deepEqual(PruneInboxWorkflow.schedule, { everyMs: 86_400_000, overlap: 'skip' })
  })

  test('keeps its failed, cancelled and dead runs a day at most', async ({ assert }) => {
    type RetentionPolicy = { statuses: string[]; maxAge: string; scope?: { workflows?: string[] } }
    const { default: config } = await import('#config/durable')
    const { name } = PruneInboxWorkflow.workflow
    const policies = (config as { retention?: { policies: RetentionPolicy[] } }).retention!.policies
    const kept = (status: string) =>
      policies.find(
        (policy) => policy.statuses.includes(status) && policy.scope?.workflows?.includes(name)
      )?.maxAge
    assert.deepEqual(['failed', 'cancelled', 'dead'].map(kept), ['1d', '1d', '1d'])
  })

  // Fails if the run reaches for digests or announcements, which the kit leaves off.
  test('prunes the inbox; digests and announcements are off', async ({ assert, cleanup }) => {
    const items = sinon.stub(inbox, 'prune').resolves(3)
    const digests = sinon.stub(inbox.digests, 'prune').resolves(2)
    const announcements = sinon.stub(inbox.announcements, 'prune').resolves(1)
    cleanup(() => {
      items.restore()
      digests.restore()
      announcements.restore()
    })

    const { t, name } = engine()
    await t.run(name, undefined, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.isTrue(items.calledOnceWithExactly())
    assert.isFalse(digests.called)
    assert.isFalse(announcements.called)
  })

  // Fails if a prune that cannot run fails the run without a word in the app log.
  test('a prune that throws is logged with its error and fails the run', async ({
    assert,
    cleanup,
  }) => {
    const failure = new Error('relation "inbox_notifications" does not exist')
    const items = sinon.stub(inbox, 'prune').rejects(failure)
    const error = sinon.stub(logger, 'error')
    cleanup(() => {
      items.restore()
      error.restore()
    })

    const { t, name } = engine()
    await t.run(name, undefined, 'run-1').catch(() => {})

    await assertRunStatus(t.store, 'run-1', 'failed')
    assert.isTrue(error.calledOnce)
    assert.deepInclude(error.firstCall.args[0] as unknown as object, { err: failure })
  })
})
