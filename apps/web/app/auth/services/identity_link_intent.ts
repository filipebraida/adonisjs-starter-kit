import type { HttpContext } from '@adonisjs/core/http'

import type { SocialProvider } from '#auth/enums/social_provider'
import User from '#auth/models/user'
import { TokenUtils } from '#core/utils/token_utils'

const SESSION_KEY = 'identity_link'
export const IDENTITY_LINK_MINUTES = 30

interface Intent {
  provider: SocialProvider
  userId: number
  /** A new password, or an identity taken away, ends the intent with the sessions. */
  authVersion: number
  expiresAt: number
}

/** Asked in the settings, by someone signed in who confirmed the password: the provider has yet to answer. */
interface RequestedLink extends Intent {
  step: 'requested'
}

/** The provider answered with the e-mail of an account: whoever holds this has yet to prove it is theirs. */
export interface PendingLink extends Intent {
  step: 'pending'
  providerUserId: string
  /** Names this intent in the mailed link. No secret: the link's signature is the proof. */
  nonce: string
  mailConfirmed: boolean
}

/**
 * The intention to link a provider's account to one of ours. It lives in the
 * visitor's session, which the framework seals, so nothing of it can be chosen
 * by the browser, and a link mailed for it works only in the browser that
 * started: whoever sends that mail to someone else gains nothing by their click.
 */
export default class IdentityLinkIntent {
  constructor(private session: HttpContext['session']) {}

  request(user: User, provider: SocialProvider) {
    this.put({ step: 'requested', ...this.intentOf(user, provider) })
  }

  hold(user: User, identity: { provider: SocialProvider; providerUserId: string }) {
    this.put({
      step: 'pending',
      ...this.intentOf(user, identity.provider),
      providerUserId: identity.providerUserId,
      nonce: TokenUtils.generateToken(),
      mailConfirmed: false,
    })
  }

  /** What the settings asked of this provider, used up by reading it. `account` is null when it no longer stands. */
  async takeRequest(provider: SocialProvider): Promise<{ account: User | null } | null> {
    const intent = this.read()
    if (intent?.step !== 'requested' || intent.provider !== provider) return null
    this.forget()
    return { account: await this.accountOf(intent) }
  }

  /** The link waiting for its confirmation, with its account, or null once it no longer stands. */
  async pending(): Promise<{ intent: PendingLink; user: User } | null> {
    const intent = this.read()
    if (intent?.step !== 'pending') return null
    const user = await this.accountOf(intent)
    if (user) return { intent, user }
    this.forget()
    return null
  }

  confirmByMail(intent: PendingLink) {
    this.put({ ...intent, mailConfirmed: true })
  }

  forget() {
    this.session.forget(SESSION_KEY)
  }

  private read() {
    return this.session.get(SESSION_KEY) as RequestedLink | PendingLink | undefined
  }

  private put(intent: RequestedLink | PendingLink) {
    this.session.put(SESSION_KEY, intent)
  }

  private intentOf(user: User, provider: SocialProvider): Intent {
    return {
      provider,
      userId: user.id,
      authVersion: user.authVersion,
      expiresAt: Date.now() + IDENTITY_LINK_MINUTES * 60_000,
    }
  }

  private async accountOf(intent: Intent): Promise<User | null> {
    if (intent.expiresAt <= Date.now()) return null
    const user = await User.find(intent.userId)
    return user?.authVersion === intent.authVersion ? user : null
  }
}
