import { BasePolicy } from '@adonisjs/bouncer'
import { type AuthorizerResponse } from '@adonisjs/bouncer/types'
import { inject } from '@adonisjs/core'

import Authorizer from '#core/authz/authorizer'

import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import type User from '#auth/models/user'
import type { ImpersonationMark } from '#auth/enums/impersonation'

/** The roles page. It takes the capability to assign roles: whoever grants roles already decides privilege. */
@inject()
export default class RolePolicy extends BasePolicy {
  constructor(private authz: Authorizer) {
    super()
  }

  async viewList(currentUser: User): Promise<AuthorizerResponse> {
    return this.authz.can(currentUser, CAPABILITIES_AUTH.usersManageRoles)
  }

  /** Closed to an impersonated session: what a role grants outlives it. */
  async manage(currentUser: User, mark: ImpersonationMark | null): Promise<AuthorizerResponse> {
    if (mark !== null) return false
    return this.authz.can(currentUser, CAPABILITIES_AUTH.usersManageRoles)
  }
}
