import type { HttpContext } from '@adonisjs/core/http'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { IMPERSONATION_SESSION_KEY, type ImpersonationMark } from '#auth/enums/impersonation'
import User from '#auth/models/user'
import { isCurrentIdentity } from '#auth/services/session_user_provider'
import type Authorizer from '#core/authz/authorizer'

/** The admin's side of an impersonated session: whether it still stands, and the way back to it. */
export default class ImpersonationSession {
  /**
   * The admin behind an impersonation, or null once the session they started it
   * from would be closed: the account is gone or signed out everywhere. An
   * impersonation is that session under another name, and ends with it.
   */
  async adminBehind(mark: ImpersonationMark): Promise<User | null> {
    const admin = await User.find(mark.originalUserId)
    return admin && isCurrentIdentity(admin, mark.originalSession) ? admin : null
  }

  /**
   * Whether the admin could still start this impersonation. Asked on every
   * request, not only at the start: someone who lost the role would otherwise
   * keep an administrator's access for as long as they stayed in it.
   */
  async mayContinue(admin: User, target: User, authz: Authorizer): Promise<boolean> {
    if (!(await admin.mayAdminister(target))) return false
    return authz.can(admin, CAPABILITIES_AUTH.usersImpersonate)
  }

  /**
   * Gives the session back to the admin when the impersonation ends under them:
   * the account was deleted or signed out everywhere, or they may no longer act
   * as it. Without this they would
   * land on the sign in page, with an impersonation they can no longer stop.
   */
  async returnToAdmin({ auth, session }: Pick<HttpContext, 'auth' | 'session'>): Promise<boolean> {
    const mark = session.get(IMPERSONATION_SESSION_KEY) as ImpersonationMark | undefined
    const guard = auth.use('web')
    const [signedInId] = String(session.get(guard.sessionKeyName)).split('.')
    // A mark another sign in left behind hands this browser to nobody.
    if (!mark || signedInId !== String(mark.targetUserId)) return false

    const admin = await this.adminBehind(mark)
    if (!admin) return false

    session.forget(IMPERSONATION_SESSION_KEY)
    await guard.login(admin)
    const target = await User.find(mark.targetUserId)
    await (target ?? admin).auditCustom(AUDIT_EVENTS.IMPERSONATION_STOPPED, {
      metadata: { originalUserId: admin.id, targetUserId: mark.targetUserId },
    })
    return true
  }
}
