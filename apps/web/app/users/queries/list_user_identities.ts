import { SOCIAL_PROVIDERS, type SocialProvider } from '#auth/enums/social_provider'
import type User from '#auth/models/user'

// A type, not an interface: a page's props must be plain JSON to Inertia.
export type UserIdentityRow = {
  provider: SocialProvider
  /** Null while it is not linked. */
  linkedAt: string | null
}

/** Every provider the app offers, and since when each opens the account. */
export default class ListUserIdentities {
  async handle({ owner }: { owner: User }): Promise<UserIdentityRow[]> {
    const identities = await owner.related('identities').query()

    return SOCIAL_PROVIDERS.map((provider) => {
      const linked = identities.find((identity) => identity.provider === provider)
      return { provider, linkedAt: linked?.createdAt.toISO() ?? null }
    })
  }
}
