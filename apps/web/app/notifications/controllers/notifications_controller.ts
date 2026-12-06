import type { HttpContext } from '@adonisjs/core/http'
import inbox from 'adonis-inertia-notifications/services/main'

import NotificationPolicy from '#notifications/policies/notification_policy'

/** The signed-in user's whole inbox: the first page of the scope in the url, rendered on the server. */
export default class NotificationsController {
  async index(ctx: HttpContext) {
    await ctx.bouncer.with(NotificationPolicy).authorize('viewList')

    return ctx.inertia.render('notifications/index', await inbox.page(ctx))
  }
}
