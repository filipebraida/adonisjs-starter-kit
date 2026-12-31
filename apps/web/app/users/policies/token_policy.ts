import { BasePolicy } from '@adonisjs/bouncer'
import { type AuthorizerResponse } from '@adonisjs/bouncer/types'
import { inject } from '@adonisjs/core'

import Authorizer from '#core/authz/authorizer'
import type { ImpersonationMark } from '#core/utils/impersonation'

import { CAPABILITIES_USERS } from '#users/enums/capability'
import type User from '#auth/models/user'

@inject()
export default class TokenPolicy extends BasePolicy {
  constructor(private authz: Authorizer) {
    super()
  }

  /** A token outlives the session, so an impersonated one creates none. */
  async create(user: User, mark: ImpersonationMark | null): Promise<AuthorizerResponse> {
    if (mark !== null) return false
    return this.authz.can(user, CAPABILITIES_USERS.tokensCreate)
  }

  async viewList(user: User): Promise<AuthorizerResponse> {
    return this.authz.can(user, CAPABILITIES_USERS.tokensViewList)
  }

  async delete(user: User): Promise<AuthorizerResponse> {
    return this.authz.can(user, CAPABILITIES_USERS.tokensDelete)
  }
}
