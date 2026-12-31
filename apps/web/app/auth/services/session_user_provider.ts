import { SessionLucidUserProvider } from '@adonisjs/auth/session'

import type User from '#auth/models/user'

/**
 * Ends the sessions of an account when `User.endSessions` says so. They live
 * in the visitor's cookie, so there is no list of them to delete: each request
 * compares the version it brings with the account's. It does not depend on a
 * password, which an account that signs in with a provider does not have.
 */
export default class SessionUserProvider extends SessionLucidUserProvider<typeof User> {
  async createUserForGuard(user: User) {
    return { getId: () => user.sessionIdentity(), getOriginal: () => user }
  }

  async findById(identity: string | number | BigInt) {
    const [id] = String(identity).split('.')
    const found = await super.findById(id)
    return found && found.getOriginal().isCurrentIdentity(identity) ? found : null
  }
}
