import { type HttpContext } from '@adonisjs/core/http'
import type { Resolver } from '@filipebraida/adonis-auditing/types'

/**
 * The path the action came from. The trail outlives any credential and more
 * people read it, so a `:token` of the route is hidden and the query string,
 * which carries the code of a social sign in, is left out.
 */
export default class UrlResolver implements Resolver {
  async resolve({ request, params }: HttpContext) {
    const url = request.url()
    return params?.token ? url.replace(params.token, '[redacted]') : url
  }
}
