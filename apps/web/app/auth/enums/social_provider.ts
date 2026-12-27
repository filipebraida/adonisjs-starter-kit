import type { SocialProviders } from '@adonisjs/ally/types'

/** The providers someone may sign in with, as `config/ally.ts` names them. */
export const SOCIAL_PROVIDERS = ['google'] as const satisfies (keyof SocialProviders)[]

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]
