import type { HttpContext } from '@adonisjs/core/http'

import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import type User from '#auth/models/user'
import { IMPERSONATION_SESSION_KEY, type ImpersonationMark } from '#core/utils/impersonation'

export interface ImpersonateUserInput {
  impersonated: User
  original: User
  session: HttpContext['session']
  auth: HttpContext['auth']
}

/**
 * Signs the session in as another user, marking who started it so the audit
 * trail attributes the actions to the admin.
 */
export default class ImpersonateUser {
  async handle(input: ImpersonateUserInput): Promise<void> {
    // Recorded before the login swaps the session, so the actor is still the admin.
    await input.impersonated.auditCustom(AUDIT_EVENTS.IMPERSONATION_STARTED, {
      metadata: { originalUserId: input.original.id },
    })

    const mark: ImpersonationMark = {
      originalUserId: input.original.id,
      originalSession: input.original.sessionIdentity(),
      targetUserId: input.impersonated.id,
    }
    input.session.put(IMPERSONATION_SESSION_KEY, mark)
    await input.auth.use('web').login(input.impersonated)
  }
}
