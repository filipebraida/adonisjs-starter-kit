import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import { errors } from '@adonisjs/auth'

import { afterAuthRedirectRoute } from '#config/auth'

import ImpersonationSession from '#auth/services/impersonation_session'
import Authorizer from '#core/authz/authorizer'
import { currentImpersonation, IMPERSONATION_SESSION_KEY } from '#core/utils/impersonation'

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
        // Where to go back to after signing in. A page opened by its address is kept
        // by the framework (`withIntendedUrl`), which leaves an Inertia visit out.
        if (ctx.request.method() === 'GET' && ctx.request.header('x-inertia')) {
          ctx.session.setIntendedUrl(ctx.request.url(true))
        }
      }

      throw err
    }

    return next()
  }

  /**
   * Ends an impersonation whose admin no longer has a session, by signing out,
   * or may no longer impersonate this account, by going back to their own.
   */
  private async endWithItsAdmin({ auth, containerResolver, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    if (!mark) return

    const impersonation = new ImpersonationSession()
    const admin = await impersonation.adminBehind(mark)
    if (admin) {
      const authz = await containerResolver.make(Authorizer)
      if (await impersonation.mayContinue(admin, auth.user!, authz)) return
    } else {
      session.forget(IMPERSONATION_SESSION_KEY)
      await auth.use('web').logout()
    }
    throw new errors.E_UNAUTHORIZED_ACCESS('This impersonation has ended', {
      guardDriverName: 'session',
      redirectTo: this.redirectTo,
    })
  }
}
