import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'
import User from '#auth/models/user'

export default class ResetPasswordToken extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number

  /** Finds the row of the link someone opened. */
  @column({ serializeAs: null })
  declare tokenHash: string

  /** What the mail step sends again; only `PasswordResetService` opens it. Elsewhere, refer to the row by id. */
  @column({ serializeAs: null })
  declare tokenEncrypted: string

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare createdAt: DateTime

  @column.dateTime()
  declare expiresAt: DateTime

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
