import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

// Where `redirect().back()` of @adonisjs/session looks before the Referer.
const PREVIOUS_URL_KEY = 'redirect.previousUrl'

/**
 * For a page whose URL is a credential, such as the mailed link of a reset or
 * an invitation. `Referrer-Policy: no-referrer` keeps the browser from telling
 * that URL to any other request, on the answers that refuse the link too.
 *
 * Without a Referer, `back()` would land on `/` when the form is refused or the
 * language is switched. The page then leaves its own address in the visitor's
 * session, which `back()` consumes, and a link that was used up leaves none.
 */
export default class CredentialLinkMiddleware {
  async handle({ request, response, session }: HttpContext, next: NextFn) {
    response.header('Referrer-Policy', 'no-referrer')
    session.put(PREVIOUS_URL_KEY, request.url())

    // An error leaves here as an exception, and the handler still finds the address.
    const output = await next()

    const showsThePage = request.method() === 'GET' && response.getStatus() === 200
    if (!showsThePage) session.forget(PREVIOUS_URL_KEY)

    return output
  }
}
