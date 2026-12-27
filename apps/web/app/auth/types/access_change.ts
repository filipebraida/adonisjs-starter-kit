import type { SocialProvider } from '#auth/enums/social_provider'

/** What changed in the ways into an account, as its owner is told: no address, no id. */
export type AccessChange =
  | { kind: 'password_changed' | 'password_reset' | 'email_changed' }
  | { kind: 'identity_linked' | 'identity_unlinked'; provider: SocialProvider }
