import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import type { SocialProvider } from '#auth/enums/social_provider'
import IdentityLinkException from '#auth/exceptions/identity_link_exception'
import User from '#auth/models/user'
import UserIdentity from '#auth/models/user_identity'
import PasswordConfirmation from '#auth/services/password_confirmation'
import { isUniqueViolation } from '#core/utils/database_error'

export interface LinkIdentityInput {
  /** The account as it was when the link was asked for. */
  target: Pick<User, 'id' | 'authVersion'>
  provider: SocialProvider
  providerUserId: string
  /** Asked here and now, unless something else already proved the account is theirs. */
  proof: 'mailed_link' | 'confirmed_before' | { currentPassword: string | undefined }
}

/**
 * Lets a provider's account open one of ours, once whoever asks has proved it
 * is theirs, and tells them. The local password stays as it is. Linking the
 * same one again changes nothing.
 * @throws CurrentPasswordException if the password is asked for and not confirmed.
 * @throws IdentityLinkException if the account's access changed since, the
 * identity opens another account, or this one has another of that provider.
 */
export default class LinkIdentity {
  async handle(input: LinkIdentityInput): Promise<User> {
    const { provider, providerUserId, proof } = input
    try {
      const { user, linked } = await db.transaction(async (trx) => {
        const account = await User.query({ client: trx })
          .where('id', input.target.id)
          .where('auth_version', input.target.authVersion)
          .forUpdate()
          .first()
        if (!account) throw new IdentityLinkException('expired')
        if (typeof proof === 'object') {
          await new PasswordConfirmation().confirm(account, proof.currentPassword)
        }

        const holder = await UserIdentity.query({ client: trx })
          .where({ provider, provider_user_id: providerUserId })
          .first()
        if (holder?.userId === account.id) return { user: account, linked: false }
        if (holder) throw new IdentityLinkException('taken')

        const another = await account.related('identities').query().where({ provider }).first()
        if (another) throw new IdentityLinkException('replaced')

        await account.related('identities').create({ provider, providerUserId })
        await account.auditCustom(AUDIT_EVENTS.IDENTITY_LINKED, { new: { provider } })
        return { user: account, linked: true }
      })
      if (linked) {
        await emitter.emit('user:access_changed', {
          user,
          changes: [{ kind: 'identity_linked', provider }],
        })
      }
      return user
    } catch (error) {
      // Another account linked it between the check and the write.
      if (isUniqueViolation(error)) throw new IdentityLinkException('taken')
      throw error
    }
  }
}
