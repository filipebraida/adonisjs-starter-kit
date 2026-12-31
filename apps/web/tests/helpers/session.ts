import type User from '#auth/models/user'
import type { ImpersonationMark } from '#core/utils/impersonation'

/** The mark `admin` leaves in a session while acting as `target`. */
export function impersonationMark(admin: User, target: User): ImpersonationMark {
  return {
    originalUserId: admin.id,
    originalSession: admin.sessionIdentity(),
    targetUserId: target.id,
  }
}

/** Session of `admin` acting as `target`: `.withSession(impersonating(admin, target)).loginAs(target)`. */
export function impersonating(admin: User, target: User) {
  return { impersonation: impersonationMark(admin, target) }
}
