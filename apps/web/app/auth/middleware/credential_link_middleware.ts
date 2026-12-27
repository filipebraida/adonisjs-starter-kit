import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * For a page whose URL is a credential, such as the mailed link of a reset or
 * an invitation: the browser tells that URL to no other request, on the answers
 * that refuse the link too. Without a Referer `redirect().back()` has nowhere
 * to go, so what answers this page names its route.
 */
export default class CredentialLinkMiddleware {
  async handle({ response }: HttpContext, next: NextFn) {
    response.header('Referrer-Policy', 'no-referrer')
    return next()
  }
}
