import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { DateTime } from 'luxon'

import type { SocialProvider } from '#auth/enums/social_provider'
import User from '#auth/models/user'

/**
 * Who an account is at a provider. The account is found by the provider's own
 * id, which never changes there; the e-mail does, and says nothing about whose
 * account it is here. Nothing else the provider answers is kept.
 */
export default class UserIdentity extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number

  @column()
  declare provider: SocialProvider

  @column({ serializeAs: null })
  declare providerUserId: string

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
