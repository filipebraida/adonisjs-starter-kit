import type { HttpContext } from '@adonisjs/core/http'

/** Session key of the impersonation mark: who started it and whom it targets. */
export const IMPERSONATION_SESSION_KEY = 'impersonation'

/** Who started the impersonation and whom it targets, kept in the session. */
export interface ImpersonationMark {
  originalUserId: number
  /** The admin's own session identity: once it no longer stands, neither does this. */
  originalSession: string
  targetUserId: number
}

/**
 * The live impersonation of this session, or null. A mark whose target is no
 * longer the signed-in user is stale (a later login replaced it) and is
 * dropped, so it never attributes someone else's actions to the old admin.
 * On a page that signs nobody in, such as the public ones, it is kept: the
 * admin still has an impersonation to stop on the next one.
 */
export function currentImpersonation(
  session: HttpContext['session'],
  currentUserId: number | undefined
): ImpersonationMark | null {
  const mark = session.get(IMPERSONATION_SESSION_KEY) as ImpersonationMark | undefined
  if (!mark || currentUserId === undefined) return null
  if (mark.targetUserId !== currentUserId) {
    session.forget(IMPERSONATION_SESSION_KEY)
    return null
  }
  return mark
}
