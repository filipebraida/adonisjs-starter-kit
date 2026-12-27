import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import i18nManager from '@adonisjs/i18n/services/main'

import { setUserLocaleCookie } from '#core/utils/user_locale'

export default class SwitchLocaleMiddleware {
  async handle(ctx: HttpContext, _next: NextFn) {
    const locale = ctx.params.locale

    if (!i18nManager.supportedLocales().includes(locale)) return this.answer(ctx)

    setUserLocaleCookie(ctx.response, locale)

    try {
      const user = await ctx.auth.use('web').authenticate()
      user.locale = locale
      await user.save()
    } catch {
      // Anonymous request: the cookie fallback is enough.
    }

    return this.answer(ctx)
  }

  /** The app's switcher reloads the page it is on; a plain form goes back to it. */
  private answer({ request, response }: HttpContext) {
    if (request.accepts(['html', 'json']) === 'json') return response.noContent()
    return response.redirect().back()
  }
}
