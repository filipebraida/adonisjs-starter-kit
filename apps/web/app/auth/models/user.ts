import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import {
  beforeCreate,
  beforeSave,
  beforeUpdate,
  column,
  hasMany,
  manyToMany,
} from '@adonisjs/lucid/orm'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'

import { authzRolesRelation } from '@adonis-agora/authz'
import { Auditable } from '@filipebraida/adonis-auditing'
import { hasPermissions } from '@adonis-agora/authz/mixins'
import { attachment, type AttachmentRelation } from '@jrmc/adonis-attachment/lucid'
import { withInbox } from 'adonis-inertia-notifications'

import BaseModel from '#core/models/base_model'

import { AUDITABLE_TYPES } from '#auth/enums/auditable_type'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import { ROLES } from '#auth/enums/role'
import type { SocialProvider } from '#auth/enums/social_provider'
import AuthzRole from '#auth/models/authz_role'
import ResetPasswordToken from '#auth/models/reset_password_token'
import UserIdentity from '#auth/models/user_identity'

const AuthFinder = withAuthFinder(() => hash.use('scrypt'), {
  uids: ['email'],
  passwordColumnName: 'password',
})

export default class User extends compose(
  BaseModel,
  AuthFinder,
  hasPermissions(),
  Auditable,
  withInbox()
) {
  static auditableName = AUDITABLE_TYPES.USER
  static auditMask = ['password']
  // The avatar JSON and its derived URL change with every upload; the upload itself is not a security event.
  // The session version says nothing the password or identity event beside it does not.
  static auditExclude = ['avatarUrl', 'authVersion']

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare fullName: string | null

  @column()
  declare email: string

  @column({ serializeAs: null })
  declare password: string | null

  /** Which sessions still stand: one opened under an older version is closed. See `endSessions`. */
  @column({ serializeAs: null })
  declare authVersion: number

  @column()
  declare locale: string | null

  @attachment<User>({ folder: 'avatars', variants: ['thumbnail'], meta: false })
  declare avatar: AttachmentRelation

  /** The picture a social login brought, used while no picture was uploaded. */
  @column()
  declare avatarUrl: string | null

  /** The uploaded picture's thumbnail URL, set by `preComputeUrls` before a screen reads it. */
  avatarThumbnailUrl: string | null = null

  /** Read-only view of the authz role assignments, for preload and `whereHas`. */
  @manyToMany(() => AuthzRole, authzRolesRelation())
  declare roles: ManyToMany<typeof AuthzRole>

  @hasMany(() => ResetPasswordToken)
  declare resetPasswordTokens: HasMany<typeof ResetPasswordToken>

  /** The provider accounts that open this one. */
  @hasMany(() => UserIdentity)
  declare identities: HasMany<typeof UserIdentity>

  @beforeSave()
  static async normalizeEmail(user: User) {
    if (user.$dirty.email && typeof user.email === 'string') {
      user.email = user.email.trim().toLowerCase()
    }
  }

  @beforeCreate()
  static startAuthVersion(user: User) {
    user.authVersion ??= 1
  }

  /** A new password, whoever sets it and why, closes the sessions opened with the old one. */
  @beforeUpdate()
  static async endSessionsOfOldPassword(user: User) {
    if (user.$dirty.password !== undefined) await user.endSessions()
  }

  /**
   * A new password or address revokes the reset link already mailed: whoever
   * holds it, such as the owner of the old address, could undo the change.
   */
  @beforeUpdate()
  static async revokeResetToken(user: User) {
    if (user.$dirty.password === undefined && user.$dirty.email === undefined) return
    await user.related('resetPasswordTokens').query().delete()
  }

  /** Holds the structural admin role. An institutional role with the same capabilities does not count. */
  async isAdministrator(): Promise<boolean> {
    if (this.$preloaded.roles) return this.roles.some((role) => role.name === ROLES.ADMIN)
    return this.hasRole(ROLES.ADMIN)
  }

  /**
   * Whether this user may administer the target's account: only an
   * administrator changes another one's, whatever capabilities someone else
   * was given. It narrows a capability and never replaces it.
   */
  async mayAdminister(target: User): Promise<boolean> {
    if (target.id === this.id || !(await target.isAdministrator())) return true
    return this.isAdministrator()
  }

  /**
   * Ends every API token of the account, each on the trail. For a password set
   * from outside the account, by a reset or an admin: whoever had it before may
   * have left a token behind, and it ends with the password or not at all.
   */
  async revokeAccessTokens(trx: TransactionClientContract) {
    // The provider's own table has no model, and the provider takes no transaction.
    const revoked: { id: number; name: string | null }[] = await trx
      .from('auth_access_tokens')
      .where('tokenable_id', this.id)
      .delete(['id', 'name'])
    for (const { id, name } of revoked) {
      await this.useTransaction(trx).auditCustom(AUDIT_EVENTS.TOKEN_REVOKED, {
        old: { tokenId: String(id), name },
      })
    }
  }

  /**
   * Takes what a provider opens off the account, or everything any provider
   * does, each on the trail. The caller, which holds the lock on this row, makes
   * sure a password remains and that the sessions end with it (`endSessions`, or
   * a new password). Returns the providers taken off.
   */
  async unlinkIdentities(provider?: SocialProvider): Promise<SocialProvider[]> {
    const query = UserIdentity.query({ client: this.$trx }).where('user_id', this.id)
    if (provider) query.where({ provider })
    const identities = await query
    for (const identity of identities) {
      await identity.delete()
      await this.auditCustom(AUDIT_EVENTS.IDENTITY_UNLINKED, {
        old: { provider: identity.provider },
      })
    }
    return identities.map((identity) => identity.provider)
  }

  /**
   * Signs the account out everywhere: sessions carry the version they were
   * opened under (`SessionUserProvider`). The database adds the one, so two
   * changes at once count as two. Whoever keeps the current browser signed in
   * logs this instance in again, which already knows the new version.
   */
  async endSessions(): Promise<void> {
    const mine = () => User.query({ client: this.$trx }).where('id', this.id)
    await mine().increment('auth_version', 1)
    const { authVersion } = await mine().select('id', 'auth_version').firstOrFail()
    // Already stored: left dirty, a later save could write it over a newer one.
    this.$attributes.authVersion = authVersion
    this.$original.authVersion = authVersion
  }

  /**
   * What a session keeps of who signed in: the user's id and the version of
   * their account's access at that moment. It is no secret and proves nothing by
   * itself: the framework seals the cookie that carries it.
   */
  sessionIdentity(): string {
    return `${this.id}.${this.authVersion}`
  }

  /** Whether a session opened with this identity still stands: nothing ended the account's sessions since. */
  isCurrentIdentity(identity: unknown): boolean {
    return this.sessionIdentity() === identity
  }

  /** Facteur's target per channel; the inbox channel also pushes the SSE event itself. */
  notificationTargets() {
    return { inbox: { notifiableId: String(this.id) }, mail: { email: this.email } }
  }

  /**
   * The person an inbox item is about (`InboxMessage.actor(user)`): the
   * avatar and the name of its actors line, such as each person invited to
   * the team. Keyed by id, so two people with the same name stay two actors
   * when items collapse. The thumbnail is there only after `preComputeUrls`.
   */
  toInboxActor() {
    return {
      key: String(this.id),
      name: this.fullName ?? this.email,
      avatar: this.avatarThumbnailUrl ?? this.avatarUrl,
    }
  }

  static async preComputeUrls(models: User | User[]) {
    if (Array.isArray(models)) {
      await Promise.all(models.map((model) => this.preComputeUrls(model)))
      return
    }

    // The original stands in while the thumbnail is still being made.
    models.avatarThumbnailUrl = await models.avatar.getUrl('thumbnail', { fallback: 'original' })
  }

  static accessTokens = DbAccessTokensProvider.forModel(User)
}
