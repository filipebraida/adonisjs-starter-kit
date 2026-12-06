import { BasePolicy } from '@adonisjs/bouncer'
import { type AuthorizerResponse } from '@adonisjs/bouncer/types'

/**
 * Access to the signed-in user's own inbox page: no capability gates it and
 * guests are denied. The inbox routes of adonis-inertia-notifications scope
 * every read and write to the owner, so a foreign id 404s.
 */
export default class NotificationPolicy extends BasePolicy {
  /** Every signed-in user, on their own notifications. */
  viewList(): AuthorizerResponse {
    return true
  }
}
