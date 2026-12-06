import { errors as authErrors } from '@adonisjs/auth'
import { errors } from '@adonisjs/bouncer'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction

  protected renderStatusPages = app.inProduction

  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    // The error stays out of the props: the pages do not read it, and it would
    // carry the stack and the internal message to the browser.
    '404': (_, { inertia }) => inertia.render('core/errors/not_found', {}),
    '500..599': (_, { inertia }) => inertia.render('core/errors/server_error', {}),
  }

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof errors.E_AUTHORIZATION_FAILURE) {
      if (ctx.request.accepts(['html', 'json']) === 'json') {
        const message = ctx.i18n?.t('errors.E_AUTHORIZATION_FAILURE') ?? error.message
        return ctx.response.status(403).send({ message })
      }
      // Server toasts go through ctx.toast, translated when delivered. Without
      // i18n (an error raised before its middleware) the key would show as is.
      ctx.toast.error(ctx.i18n ? 'errors.E_AUTHORIZATION_FAILURE' : error.message)
      return ctx.response.redirect().back()
    }

    // A throttled page request (the `throttle` middleware of start/limiter.ts):
    // the limiter would answer a bare 429 text page. Back where the user was,
    // with the limit headers and the reason as a toast. JSON keeps its answer.
    if (
      error instanceof limiterErrors.E_TOO_MANY_REQUESTS &&
      ctx.request.accepts(['html', 'json']) === 'html'
    ) {
      const headers = error.headers ?? error.getDefaultHeaders()
      for (const [name, value] of Object.entries(headers)) ctx.response.header(name, value)
      const key = error.translation?.identifier ?? error.identifier
      ctx.toast.error(ctx.i18n ? key : error.message).values(error.translation?.data ?? {})
      return ctx.response.redirect().back()
    }

    if (error instanceof authErrors.E_INVALID_CREDENTIALS) {
      const message = ctx.i18n?.t('errors.E_INVALID_CREDENTIALS') ?? error.message
      if (ctx.request.accepts(['html', 'json']) === 'json') {
        return ctx.response.status(401).send({ message })
      }
      ctx.session?.flash('error', message)
      return ctx.response.redirect().toRoute('auth.sign_in.show')
    }

    return super.handle(error, ctx)
  }

  /** Never send a response from here. */
  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }
}
