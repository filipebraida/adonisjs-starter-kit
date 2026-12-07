import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Each person's notification preferences: one row per category and
 * channel, '*' for all of them (the pause is the row with both '*').
 */
export default class extends BaseSchema {
  protected tableName = 'inbox_preferences'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      table.string('tenant_id', 100).notNullable().defaultTo('')
      table.string('category', 100).notNullable()
      table.string('channel', 100).notNullable()
      table.boolean('enabled').nullable()
      table.jsonb('settings').nullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      table.unique(['notifiable_type', 'notifiable_id', 'tenant_id', 'category', 'channel'], {
        indexName: 'inbox_preferences_unique',
      })
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
