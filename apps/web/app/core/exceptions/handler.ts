import { errors as authErrors } from '@adonisjs/auth'
import { errors } from '@adonisjs/bouncer'
import { Exception } from '@adonisjs/core/exceptions'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import type { HttpError, StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'
import { errors as shieldErrors } from '@adonisjs/shield'

import { refusedPageRedirectRoute } from '#config/app'

const isInertia = ({ request }: HttpContext) => request.header('x-inertia') !== undefined

/**
 * Answered with a status and no page, a form stays on the screen with what was
 * typed. With a page of Inertia, whatever its status, it would be taken for accepted.
 */
const isForm = (ctx: HttpContext) => isInertia(ctx) && ctx.request.method() !== 'GET'

/** A page-modal being opened reads only its own prop: a page of error sent to it would show nowhere. */
const opensModal = ({ request }: HttpContext) =>
  request.header('x-inertia-partial-data') === 'modal'

const keepsPage = (ctx: HttpContext) => isForm(ctx) || opensModal(ctx)

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction

  protected renderStatusPages = app.inProduction

  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    // The error stays out of the props: the pages do not read it, and it would
    // carry the stack and the internal message to the browser.
    '404': (_, ctx) =>
      keepsPage(ctx) ? 'Not found' : ctx.inertia.render('core/errors/not_found', {}),
    '500..599': (_, ctx) =>
      keepsPage(ctx) ? 'Server error' : ctx.inertia.render('core/errors/server_error', {}),
  }

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof errors.E_AUTHORIZATION_FAILURE) {
      const key = 'errors.E_AUTHORIZATION_FAILURE'
      const message = ctx.i18n?.t(key) ?? 'Access denied'
      if (ctx.request.accepts(['html', 'json']) === 'json') {
        return ctx.response.status(403).send({ message })
      }
      // The page stays, and the notifications client shows the toast of the status.
      if (isInertia(ctx)) return ctx.response.status(403).send(message)
      // Opened by its address. Not `back()`: the page behind may be refused too, without end.
      // Without i18n (an error raised before its middleware) the key would show as is.
      ctx.toast.error(ctx.i18n ? key : message)
      return ctx.response.redirect().toRoute(refusedPageRedirectRoute)
    }

    // Shield would redirect with an error Inertia does not read, and so take the form for accepted.
    if (error instanceof shieldErrors.E_BAD_CSRF_TOKEN && isInertia(ctx)) {
      return ctx.response.status(419).send('Page expired')
    }

    if (error instanceof authErrors.E_INVALID_CREDENTIALS) {
      const message = ctx.i18n?.t('errors.E_INVALID_CREDENTIALS') ?? error.message
      if (ctx.request.accepts(['html', 'json']) === 'json') {
        return ctx.response.status(401).send({ message })
      }
      ctx.session?.flash('error', message)
      ctx.session?.flashInputErrors({ E_INVALID_CREDENTIALS: 'E_INVALID_CREDENTIALS' })
      return ctx.response.redirect().toRoute('auth.sign_in.show')
    }

    return super.handle(error, ctx)
  }

  async renderErrorAsJSON(error: HttpError, ctx: HttpContext) {
    return super.renderErrorAsJSON(this.withoutInternals(error, ctx), ctx)
  }

  async renderErrorAsJSONAPI(error: HttpError, ctx: HttpContext) {
    return super.renderErrorAsJSONAPI(this.withoutInternals(error, ctx), ctx)
  }

  /** The message of a 5xx is for the log: it may name a table, a host, a query. */
  private withoutInternals(error: HttpError, ctx: HttpContext): HttpError {
    if (error.status < 500 || this.isDebuggingEnabled(ctx)) return error
    return new Exception('Internal server error', { status: error.status })
  }

  /** Never send a response from here. */
  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }
}
