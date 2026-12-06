import testUtils from '@adonisjs/core/services/test_utils'
import facteur from '@facteurjs/adonisjs/services/main'
import { test } from '@japa/runner'
import inbox from 'adonis-inertia-notifications/services/main'
import { assertNotPaused, assertPaused } from 'adonis-inertia-notifications/testing'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'
import PasswordResetRequestedNotification from '#auth/notifications/password_reset_requested_notification'
import ReportReadyNotification from '#notifications/tests/helpers/report_ready_notification'

const targetOf = (user: User) => ({ type: 'users', id: String(user.id), tenantId: null })

const inAnHour = () => new Date(Date.now() + 60 * 60 * 1000)

test.group('Notification pause', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('POST /pause pauses for an hour, in the counts; POST /resume ends it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const until = inAnHour()

    const paused = await client
      .post('/_notifications/pause')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')
      .json({ until: until.toISOString() })

    paused.assertStatus(200)
    await assertPaused(assert, inbox, targetOf(user), until)
    assert.equal(new Date(paused.body().counts.pausedUntil).getTime(), until.getTime())

    const resumed = await client
      .post('/_notifications/resume')
      .loginAs(user)
      .withCsrfToken()
      .accept('json')

    resumed.assertStatus(200)
    assert.isNull(resumed.body().counts.pausedUntil)
    await assertNotPaused(assert, inbox, targetOf(user))
  })

  test('while paused a notice arrives quietly, but not the password reset notice', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    await inbox.pause(targetOf(user), inAnHour())

    await facteur
      .notification(ReportReadyNotification)
      .params({ title: 'Report ready' })
      .to([user])
      .send()
    await facteur
      .notification(PasswordResetRequestedNotification)
      .params({ link: '/reset-password/x' })
      .to([user])
      .send()

    const report = await user.inbox().where('type', 'ReportReadyNotification').firstOrFail()
    const reset = await user
      .inbox()
      .where('type', 'PasswordResetRequestedNotification')
      .firstOrFail()
    assert.isTrue(report.quiet)
    assert.isFalse(reset.quiet)
  })
})
