import type User from '#auth/models/user'
import type { AccessChange } from '#auth/types/access_change'

declare module '@adonisjs/core/types' {
  interface EventsList {
    /**
     * The ways into an account changed, and it is committed. One event for one
     * operation, whatever it changed at once: its owner gets one message.
     */
    'user:access_changed': {
      user: User
      changes: AccessChange[]
      /** The address that signed in until now, when it is what changed. */
      previousEmail?: string
    }
  }
}
