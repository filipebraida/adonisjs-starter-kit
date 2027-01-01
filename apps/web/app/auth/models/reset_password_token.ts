import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

import { ResetPasswordTokenSchema } from '#core/database/schema'
import User from '#auth/models/user'

export default class ResetPasswordToken extends ResetPasswordTokenSchema {
  /** Finds the row of the link someone opened. */
  @column({ serializeAs: null })
  declare tokenHash: string

  /** What the mail step sends again; only `PasswordResetService` opens it. Elsewhere, refer to the row by id. */
  @column({ serializeAs: null })
  declare tokenEncrypted: string

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
