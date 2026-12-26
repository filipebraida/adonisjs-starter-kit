import { createHash } from 'node:crypto'

import { safeEqual } from '@adonisjs/core/helpers'
import { SessionLucidUserProvider } from '@adonisjs/auth/session'

import type User from '#auth/models/user'

/**
 * What a session keeps of who signed in: the user's id and a digest of their
 * current password hash. The hash is salted, so every new password changes it.
 */
export function sessionIdentity(user: User): string {
  const digest = createHash('sha256')
    .update(user.password ?? '')
    .digest('base64url')
  return `${user.id}.${digest}`
}

/** Whether a session opened with this identity still stands: nobody changed the password since. */
export function isCurrentIdentity(user: User, identity: unknown): boolean {
  return safeEqual(sessionIdentity(user), String(identity))
}

/**
 * Ends the sessions of an account whose password changed. They live in the
 * visitor's cookie, so there is no list of them to delete: each request
 * compares the identity it brings with the account as it is now. Whoever
 * writes the password, in whatever transaction, revokes them by doing so.
 */
export default class SessionUserProvider extends SessionLucidUserProvider<typeof User> {
  async createUserForGuard(user: User) {
    return { getId: () => sessionIdentity(user), getOriginal: () => user }
  }

  async findById(identity: string | number | BigInt) {
    const [id] = String(identity).split('.')
    const found = await super.findById(id)
    return found && isCurrentIdentity(found.getOriginal(), identity) ? found : null
  }
}
