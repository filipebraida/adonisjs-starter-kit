import db from '@adonisjs/lucid/services/db'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import type { SocialProvider } from '#auth/enums/social_provider'
import User from '#auth/models/user'
import UserIdentity from '#auth/models/user_identity'
import { isUniqueViolation } from '#core/utils/database_error'

export interface SocialUserInfo {
  /** The provider's own id: the e-mail may change there, this never does. */
  id: string
  /** Null unless the provider itself verified it. */
  verifiedEmail: string | null
  name: string | null
  avatarUrl: string | null
}

export interface AuthenticateWithSocialInput {
  provider: SocialProvider
  socialUser: SocialUserInfo
  locale: string
}

export type SocialAuthentication =
  | { outcome: 'signed_in'; user: User }
  /** The e-mail is of an account this identity does not open: its owner must confirm the link. */
  | { outcome: 'confirm'; user: User }
  | { outcome: 'email_not_verified' }

/**
 * Finds the account a provider's identity opens, or creates one with it, with
 * no password. An account that merely has the same e-mail is never opened nor
 * linked here: anyone may have registered that address before its owner.
 */
export default class AuthenticateWithSocial {
  async handle(input: AuthenticateWithSocialInput): Promise<SocialAuthentication> {
    try {
      return await this.authenticate(input)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // The account was created meanwhile, by a second click or by a sign up: found now.
      return this.authenticate(input)
    }
  }

  private async authenticate({
    provider,
    socialUser,
    locale,
  }: AuthenticateWithSocialInput): Promise<SocialAuthentication> {
    const identity = await UserIdentity.query()
      .where({ provider, provider_user_id: socialUser.id })
      .preload('user')
      .first()
    if (identity) return { outcome: 'signed_in', user: identity.user }

    const email = socialUser.verifiedEmail?.trim().toLowerCase()
    if (!email) return { outcome: 'email_not_verified' }

    const existing = await User.findBy('email', email)
    if (existing) return { outcome: 'confirm', user: existing }

    const user = await db.transaction(async (trx) => {
      const created = await User.create(
        {
          fullName: socialUser.name,
          email,
          password: null,
          avatarUrl: socialUser.avatarUrl,
          locale,
        },
        { client: trx }
      )
      await created.related('identities').create({ provider, providerUserId: socialUser.id })
      await created.auditCustom(AUDIT_EVENTS.IDENTITY_LINKED, { new: { provider } })
      return created
    })
    return { outcome: 'signed_in', user }
  }
}
