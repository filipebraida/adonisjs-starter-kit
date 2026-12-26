import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * A user holds at most one reset token. Two requests at once could leave two
 * before this: the one issued last stays, and its owner can always ask for
 * another. A mail still queued for a dropped one ends without sending. `down`
 * drops the constraint; it cannot bring the dropped tokens back.
 */
export default class extends BaseSchema {
  protected tableName = 'reset_password_tokens'

  async up() {
    this.defer(async (db) => {
      await db.rawQuery(
        `DELETE FROM reset_password_tokens AS older
         USING reset_password_tokens AS newer
         WHERE older.user_id = newer.user_id AND older.id < newer.id`
      )
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.unique(['user_id'])
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['user_id'])
    })
  }
}
