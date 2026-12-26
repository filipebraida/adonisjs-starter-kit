import authzService from '@adonis-agora/authz/services/main'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'

import { UserFactory } from '#auth/database/factories/user'
import type { Role } from '#auth/enums/role'
import User from '#auth/models/user'
import capabilities from '#config/capabilities'
import type Authorizer from '#core/authz/authorizer'

/**
 * Assigns a role in authz. What the role grants comes from `roleGrants` in
 * config/capabilities.ts, resolved from code at check time, so there is no
 * catalog to seed; the assignment row is rolled back with the test's global
 * transaction.
 */
export async function withRole(user: User, role: string): Promise<void> {
  await user.assignRole(role)
}

/**
 * Gives a user capabilities through an institutional role of their own, as the
 * roles page would: someone delegated, who is not an administrator.
 */
export async function delegate(user: User, granted: string[]): Promise<void> {
  const role = `delegate_${user.id}`
  for (const capability of granted) await authzService.store.givePermissionToRole(role, capability)
  await withRole(user, role)
}

// Idempotent: reuses the row if a prior run left it behind, overwrites password + role.
export async function ensureUser(input: {
  email: string
  password: string
  fullName?: string
  role?: Role
}): Promise<User> {
  const existing = await User.query().where('email', input.email).first()

  const user = existing
    ? await existing
        .merge({
          password: input.password,
          fullName: input.fullName ?? existing.fullName,
        })
        .save()
    : await UserFactory.merge({
        email: input.email,
        password: input.password,
        fullName: input.fullName,
      }).create()

  if (input.role) await withRole(user, input.role)

  return user
}

/**
 * The capabilities that, each held alone, open an ability. An admin holds them
 * all and a plain user none, so neither notices a policy that checks the wrong
 * one.
 */
export async function capabilitiesOpening(
  ability: (authz: Authorizer) => AuthorizerResponse | Promise<AuthorizerResponse>
): Promise<string[]> {
  const opening: string[] = []
  for (const held of capabilities.vocabulary) {
    const authz = { can: async (_user, asked) => asked === held } as Authorizer
    if ((await ability(authz)) === true) opening.push(held)
  }
  return opening
}
