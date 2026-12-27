import { SessionLucidUserProvider } from '@adonisjs/auth/session'

import type User from '#auth/models/user'

/**
 * What a session keeps of who signed in: the user's id and the version of
 * their account's access at that moment. It is no secret and proves nothing by
 * itself: the framework seals the cookie that carries it.
 */
export function sessionIdentity(user: User): string {
  return `${user.id}.${user.authVersion}`
}

/** Whether a session opened with this identity still stands: nothing ended the account's sessions since. */
export function isCurrentIdentity(user: User, identity: unknown): boolean {
  return sessionIdentity(user) === identity
}

/**
 * Ends the sessions of an account when `User.endSessions` says so. They live
 * in the visitor's cookie, so there is no list of them to delete: each request
 * compares the version it brings with the account's. It does not depend on a
 * password, which an account that signs in with a provider does not have.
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
