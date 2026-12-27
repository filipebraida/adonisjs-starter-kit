import type { HttpContext } from '@adonisjs/core/http'
import inbox from 'adonis-inertia-notifications/services/main'

import User from '#auth/models/user'
import { currentImpersonation } from '#auth/enums/impersonation'
import UserPolicy from '#users/policies/user_policy'
import TokenPolicy from '#users/policies/token_policy'
import ListUserIdentities from '#users/queries/list_user_identities'
import ListUserTokens from '#users/queries/list_user_tokens'
import TokenTransformer from '#users/transformers/token_transformer'
import UserTransformer from '#users/transformers/user_transformer'

interface NewToken {
  name: string
  value: string
}

/**
 * The signed-in user's settings page: profile, password,
 * linked providers, notification preferences and, with the capability, API tokens. A token just created is
 * shown once, from the flash.
 */
export default class SettingsController {
  async show(ctx: HttpContext) {
    const { auth, bouncer, inertia, logger, session } = ctx
    await bouncer.with(UserPolicy).authorize('view', auth.user!)

    await User.preComputeUrls(auth.user!)

    const canManageTokens = await bouncer.with(TokenPolicy).allows('viewList')
    const tokens = canManageTokens
      ? TokenTransformer.transform(await new ListUserTokens().handle({ owner: auth.user! }))
      : []

    const newToken = (session.flashMessages.get('newToken') as NewToken | undefined) ?? null

    // The table as it is now, in the request's language, so the server renders it.
    // A failed read costs only the table: the component then loads it itself
    // and shows its own error with a retry.
    let notificationPreferences: Awaited<ReturnType<typeof inbox.preferencesFor>> | null = null
    try {
      const target = await inbox.targetFor(ctx)
      notificationPreferences = target ? await inbox.preferencesFor(target, ctx.i18n) : null
    } catch (error) {
      logger.error({ err: error }, 'reading the notification preferences failed')
    }

    const mark = currentImpersonation(session, auth.user!.id)

    return inertia.render('users/settings', {
      can: {
        changePassword: await bouncer.with(UserPolicy).allows('changePassword', mark),
        manageIdentities: await bouncer.with(UserPolicy).allows('manageIdentities', mark),
        createToken: await bouncer.with(TokenPolicy).allows('create', mark),
      },
      profile: UserTransformer.transform(auth.user!).useVariant('forProfile'),
      identities: await new ListUserIdentities().handle({ owner: auth.user! }),
      tokens,
      newToken,
      notificationPreferences,
    })
  }
}
