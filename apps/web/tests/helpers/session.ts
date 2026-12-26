import type { ImpersonationMark } from '#auth/enums/impersonation'
import type User from '#auth/models/user'
import { sessionIdentity } from '#auth/services/session_user_provider'

/** The mark `admin` leaves in a session while acting as `target`. */
export function impersonationMark(admin: User, target: User): ImpersonationMark {
  return {
    originalUserId: admin.id,
    originalSession: sessionIdentity(admin),
    targetUserId: target.id,
  }
}

/** Session of `admin` acting as `target`: `.withSession(impersonating(admin, target)).loginAs(target)`. */
export function impersonating(admin: User, target: User) {
  return { impersonation: impersonationMark(admin, target) }
}
