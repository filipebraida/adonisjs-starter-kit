import type { HttpContext } from '@adonisjs/core/http'

/**
 * After a change to one row, back to the list with its search, filters, sort and
 * page as they were. Only the query of the list itself is kept: from any other
 * address (a form opened by its own link, another site) it is the plain list.
 */
export function backToList({ request, response }: HttpContext, listUrl: string): void {
  const previous = URL.parse(request.getPreviousUrl([], ''), 'http://internal')

  if (previous?.pathname === listUrl) return response.redirect().withQs().back(listUrl)
  return response.redirect().toPath(listUrl)
}
