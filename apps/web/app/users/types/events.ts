import type User from '#auth/models/user'
import { type MailBasicTranslation } from '#core/types/mail'

declare module '@adonisjs/core/types' {
  interface EventsList {
    'user:registered': {
      user: User
      /** The invitation's token by id: the payload ends in a stored run, so it never carries the secret. */
      resetTokenId: number
      translations: MailBasicTranslation
      message?: string
      /** The administrator who sent the invitation; none for a sign-up. */
      invitedBy?: User
    }
  }
}
