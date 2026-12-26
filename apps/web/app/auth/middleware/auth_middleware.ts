import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import { errors } from '@adonisjs/auth'

import { afterAuthRedirectRoute } from '#config/auth'

import { currentImpersonation, IMPERSONATION_SESSION_KEY } from '#auth/enums/impersonation'
import ImpersonationSession from '#auth/services/impersonation_session'

export const returnToKey = 'return_to'

export default class AuthMiddleware {
  protected redirectTo = '/login'

  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: {
      guards?: (keyof Authenticators)[]
    } = {}
  ) {
    try {
      await ctx.auth.authenticateUsing(options.guards, {
        loginRoute: this.redirectTo,
      })
      await this.endWithItsAdmin(ctx)
    } catch (err) {
      if (err instanceof errors.E_UNAUTHORIZED_ACCESS) {
        if (await new ImpersonationSession().returnToAdmin(ctx)) {
          ctx.toast.warning('auth.impersonation.ended')
          return ctx.response.redirect().toRoute(afterAuthRedirectRoute)
        }
        ctx.session.put(returnToKey, ctx.request.url(true))
      }

      throw err
    }

    return next()
  }

  /** Signs an impersonation out when the admin who started it no longer has a session. */
  private async endWithItsAdmin({ auth, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    if (!mark || (await new ImpersonationSession().adminBehind(mark))) return

    session.forget(IMPERSONATION_SESSION_KEY)
    await auth.use('web').logout()
    throw new errors.E_UNAUTHORIZED_ACCESS('The admin session behind this one has ended', {
      guardDriverName: 'session',
      redirectTo: this.redirectTo,
    })
  }
}
