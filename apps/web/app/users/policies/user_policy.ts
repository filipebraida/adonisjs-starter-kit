import { BasePolicy } from '@adonisjs/bouncer'
import { type AuthorizerResponse } from '@adonisjs/bouncer/types'
import { inject } from '@adonisjs/core'

import Authorizer from '#core/authz/authorizer'

import { CAPABILITIES_AUTH } from '#auth/enums/capability'
import { ROLES } from '#auth/enums/role'
import { CAPABILITIES_USERS } from '#users/enums/capability'
import type User from '#auth/models/user'
import type { ImpersonationMark } from '#auth/enums/impersonation'

@inject()
export default class UserPolicy extends BasePolicy {
  constructor(private authz: Authorizer) {
    super()
  }

  async viewList(currentUser: User): Promise<AuthorizerResponse> {
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersViewList)
  }

  async view(currentUser: User, user: User): Promise<AuthorizerResponse> {
    if (currentUser.id === user.id) return true
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersViewList)
  }

  async create(currentUser: User): Promise<AuthorizerResponse> {
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersCreate)
  }

  /** One's own name and picture, also from an impersonated session. */
  async updateProfile(currentUser: User, user: User): Promise<AuthorizerResponse> {
    return currentUser.id === user.id
  }

  /** One's own password: an admin behind an impersonation must not leave with the account. */
  async changePassword(
    _currentUser: User,
    mark: ImpersonationMark | null
  ): Promise<AuthorizerResponse> {
    return mark === null
  }

  /** What signs in to one's own account: like the password, not for an admin behind an impersonation. */
  async manageIdentities(
    _currentUser: User,
    mark: ImpersonationMark | null
  ): Promise<AuthorizerResponse> {
    return mark === null
  }

  /** The account form, which holds e-mail, role and password: closed to an impersonated session. */
  async update(
    currentUser: User,
    user: User,
    mark: ImpersonationMark | null
  ): Promise<AuthorizerResponse> {
    if (mark !== null) return false
    if (currentUser.id === user.id) return true
    if (!(await currentUser.mayAdminister(user))) return false
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersUpdate)
  }

  async delete(currentUser: User, user: User): Promise<AuthorizerResponse> {
    if (currentUser.id === user.id) return false
    if (!(await currentUser.mayAdminister(user))) return false
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersDelete)
  }

  async viewActivity(currentUser: User): Promise<AuthorizerResponse> {
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersAudit)
  }

  async manageRoles(
    currentUser: User,
    mark: ImpersonationMark | null
  ): Promise<AuthorizerResponse> {
    if (mark !== null) return false
    return this.authz.can(currentUser, CAPABILITIES_AUTH.usersManageRoles)
  }

  /** The admin role opens every account, so managing roles is not enough to hand it out. */
  async grantAdmin(currentUser: User, mark: ImpersonationMark | null): Promise<AuthorizerResponse> {
    if (!(await currentUser.isAdministrator())) return false
    return this.manageRoles(currentUser, mark)
  }

  /**
   * The role a new account starts with. This only closes the roles above the
   * default to an impersonated session; `RoleAssignments` decides who grants them.
   */
  async startWithRole(
    _currentUser: User,
    role: string,
    mark: ImpersonationMark | null
  ): Promise<AuthorizerResponse> {
    return mark === null || role === ROLES.USER
  }

  async invite(currentUser: User): Promise<AuthorizerResponse> {
    return this.authz.can(currentUser, CAPABILITIES_USERS.usersInvite)
  }
}
