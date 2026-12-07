import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The inbox: the notifications each person got, and the groups they muted.
 */
export default class extends BaseSchema {
  protected tableName = 'inbox_notifications'
  protected mutesTableName = 'inbox_mutes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id').primary()
      // Who got it: their type, id and tenant ('' without one).
      table.string('notifiable_type', 100).notNullable().defaultTo('users')
      table.string('notifiable_id', 100).notNullable()
      table.string('tenant_id', 100).notNullable().defaultTo('')
      table.string('type').notNullable()
      table.string('category').nullable()
      table.string('group_key').nullable()
      table.string('unique_key').nullable()
      table.jsonb('data').notNullable()
      // Stored without a toast: quiet, or past its category's throttle.
      table.boolean('quiet').notNullable().defaultTo(false)
      table.boolean('throttled').notNullable().defaultTo(false)
      table.dateTime('read_at').nullable()
      table.dateTime('seen_at').nullable()
      table.dateTime('archived_at').nullable()
      table.jsonb('result').nullable()
      table.dateTime('snoozed_until').nullable()
      // A collapsing item takes in the next ones of its group until then.
      table.dateTime('collapses_until').nullable()
      table.jsonb('collapsed').nullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      table.unique(['notifiable_type', 'notifiable_id', 'tenant_id', 'unique_key'], {
        indexName: 'inbox_notifications_unique_key',
      })
      table.index(
        ['notifiable_type', 'notifiable_id', 'tenant_id', 'archived_at', 'id'],
        'inbox_notifications_list'
      )
      table.index(['notifiable_type', 'notifiable_id', 'read_at'], 'inbox_notifications_read')
      table.index(
        ['notifiable_type', 'notifiable_id', 'tenant_id', 'snoozed_until'],
        'inbox_notifications_snoozed'
      )
      table.index(['snoozed_until'], 'inbox_notifications_snoozed_until')
      table.index(
        ['notifiable_type', 'notifiable_id', 'tenant_id', 'group_key', 'collapses_until'],
        'inbox_notifications_collapse'
      )
      table.index(['unique_key', 'id'], 'inbox_notifications_key')
    })

    this.schema.createTable(this.mutesTableName, (table) => {
      table.increments('id')
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      table.string('tenant_id', 100).notNullable().defaultTo('')
      table.string('group_key', 255).notNullable()
      table.dateTime('created_at').notNullable()

      table.unique(['notifiable_type', 'notifiable_id', 'tenant_id', 'group_key'], {
        indexName: 'inbox_mutes_unique',
      })
    })
  }

  async down() {
    this.schema.dropTable(this.mutesTableName)
    this.schema.dropTable(this.tableName)
  }
}
