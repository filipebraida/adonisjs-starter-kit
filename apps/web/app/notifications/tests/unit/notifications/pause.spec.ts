import testUtils from '@adonisjs/core/services/test_utils'
import facteur from '@facteurjs/adonisjs/services/main'
import { test } from '@japa/runner'
import inbox from 'adonis-inertia-notifications/services/main'

import { UserFactory } from '#auth/database/factories/user'
import type User from '#auth/models/user'
import PasswordResetRequestedNotification from '#auth/notifications/password_reset_requested_notification'
import ReportReadyNotification from '#notifications/tests/helpers/report_ready_notification'

const targetOf = (user: User) => ({ type: 'users', id: String(user.id), tenantId: null })

const inAnHour = () => new Date(Date.now() + 60 * 60 * 1000)

test.group('Notification pause', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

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
