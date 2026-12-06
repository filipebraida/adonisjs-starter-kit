import { setWorkflowEngineResolver } from '@adonis-agora/durable'
import { createTestEngine } from '@adonis-agora/durable/testing'
import logger from '@adonisjs/core/services/logger'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import NotifyMemberInvited from '#users/listeners/notify_member_invited_listener'
import NotifyMemberInvitedWorkflow, {
  type NotifyMemberInvitedInput,
} from '#users/workflows/notify_member_invited_workflow'

const translations = {
  subject: 'Welcome!',
  title: 'Welcome',
  subtitle: 'Set your password.',
  actionBtn: 'Set password',
  defaultMessage: 'Enjoy!',
}

function engine(cleanup: (fn: () => void) => void) {
  const t = createTestEngine()
  const { name, version } = NotifyMemberInvitedWorkflow.workflow
  t.engine.register(name, version, (ctx, input) =>
    new NotifyMemberInvitedWorkflow().run(ctx, input as NotifyMemberInvitedInput)
  )
  setWorkflowEngineResolver(() => t.engine)
  cleanup(() => setWorkflowEngineResolver(undefined))
  return t
}

test.group('NotifyMemberInvited listener', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('schedules the notice with the person invited and who invited them', async ({
    assert,
    cleanup,
  }) => {
    router.commit()
    const [user, inviter] = await UserFactory.createMany(2)
    const t = engine(cleanup)

    await new NotifyMemberInvited().handle({
      user,
      token: 'invite-token',
      translations,
      invitedBy: inviter,
    })

    const [run] = await t.store.listRuns({})
    assert.exists(run)
    assert.deepEqual(run.input, { userId: user.id, invitedById: inviter.id })
    await t.engine.waitForRun(run.id)
  })

  // Fails if a registration that is not an invitation (no inviter) announces one.
  test('a registration without an inviter schedules nothing', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    const t = engine(cleanup)

    await new NotifyMemberInvited().handle({ user, token: 'token', translations })

    assert.lengthOf(await t.store.listRuns({}), 0)
  })

  // Fails if a notice that cannot be scheduled turns the committed invitation into an error.
  test('a notice that cannot be scheduled is logged, not thrown', async ({ assert, cleanup }) => {
    const [user, inviter] = await UserFactory.createMany(2)
    const failure = new Error('engine down')
    const dispatch = sinon.stub(NotifyMemberInvitedWorkflow, 'dispatch').rejects(failure)
    const error = sinon.stub(logger, 'error')
    cleanup(() => {
      dispatch.restore()
      error.restore()
    })

    await new NotifyMemberInvited().handle({
      user,
      token: 'invite-token',
      translations,
      invitedBy: inviter,
    })

    assert.isTrue(dispatch.calledOnce)
    assert.isTrue(error.calledOnce)
    assert.deepInclude(error.firstCall.args[0] as unknown as object, { err: failure })
  })
})
