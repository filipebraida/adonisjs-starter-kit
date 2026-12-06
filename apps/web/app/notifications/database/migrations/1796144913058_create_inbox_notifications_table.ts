import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'inbox_notifications'
  protected mutesTableName = 'inbox_mutes'
  protected preferencesTableName = 'inbox_preferences'
  protected pushTableName = 'inbox_push_subscriptions'
  protected digestTableName = 'inbox_digest_items'
  protected announcementsTableName = 'inbox_announcements'
  protected announcementStatesTableName = 'inbox_announcement_states'

  async up() {
    // MySQL compares strings without regard to case and accents by default
    // (and trailing spaces, under an older PAD SPACE collation): every
    // table is binary there, so tenants, owners, keys, groups and audiences
    // match exactly, as on the other databases (tenant "Acme" must never
    // read tenant "acme"'s notifications). MySQL 8's binary collation pads
    // nothing (utf8mb4_bin would take "x" for "x ").
    const exact = (table: { charset(name: string): unknown; collate(name: string): unknown }) => {
      if (this.db.dialect.name !== 'mysql') return
      table.charset('utf8mb4')
      table.collate('utf8mb4_0900_bin')
    }
    this.schema.createTable(this.tableName, (table) => {
      exact(table)
      table.string('id').primary()
      // The three owner columns are bounded: together with unique_key they
      // make one index, and MySQL refuses an index key over 3072 bytes
      // (four utf8mb4 columns of 255 characters are 4080).
      table.string('notifiable_type', 100).notNullable().defaultTo('users')
      table.string('notifiable_id', 100).notNullable()
      // Never null: a unique index treats NULLs as distinct, so "no tenant"
      // is stored as '' to make the unique key work the same on every database.
      table.string('tenant_id', 100).notNullable().defaultTo('')
      table.string('type').notNullable()
      table.string('category').nullable()
      table.string('group_key').nullable()
      table.string('unique_key').nullable()
      table.jsonb('data').notNullable()
      table.boolean('quiet').notNullable().defaultTo(false)
      // Stored past its category's throttle, so it arrived without a toast.
      table.boolean('throttled').notNullable().defaultTo(false)
      // Every date is a dateTime: DATETIME on MySQL, whose TIMESTAMP ends
      // in 2038 (timestamptz on Postgres, as before). Written and compared
      // in JS, never against the database's clock.
      table.dateTime('read_at').nullable()
      table.dateTime('seen_at').nullable()
      table.dateTime('archived_at').nullable()
      table.jsonb('result').nullable()
      // A snoozed item comes back at this time.
      table.dateTime('snoozed_until').nullable()
      // A collapsing item takes in the next ones of its group until this
      // time; the collapsed column keeps their actors and count (JSON, read in JS).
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
      // The Snoozed tab and the check for snoozes that are due.
      table.index(
        ['notifiable_type', 'notifiable_id', 'tenant_id', 'snoozed_until'],
        'inbox_notifications_snoozed'
      )
      // The sweep of every owner's ended snoozes (the inbox:unsnooze command).
      table.index(['snoozed_until'], 'inbox_notifications_snoozed_until')
      // The open collapsing item of a group.
      table.index(
        ['notifiable_type', 'notifiable_id', 'tenant_id', 'group_key', 'collapses_until'],
        'inbox_notifications_collapse'
      )
      // The by-key actions for every recipient (updateAll, retractAll...):
      // every row with a key, in id order. 255 + 255 characters, at most
      // 2040 bytes on MySQL's utf8mb4.
      table.index(['unique_key', 'id'], 'inbox_notifications_key')
    })

    // The groups each notifiable muted, per tenant like every inbox read.
    this.schema.createTable(this.mutesTableName, (table) => {
      exact(table)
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

    // The choices of each notifiable, per tenant like every inbox read: one
    // row a category and channel, '*' standing for every category (the
    // channel's own switch) or both (the owner's settings, such as a pause).
    this.schema.createTable(this.preferencesTableName, (table) => {
      exact(table)
      table.increments('id')
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      table.string('tenant_id', 100).notNullable().defaultTo('')
      table.string('category', 100).notNullable()
      table.string('channel', 100).notNullable()
      // Null on a settings row, and for "the default" should a row need one.
      table.boolean('enabled').nullable()
      // JSON read and written in JS after a locked select, never queried.
      table.jsonb('settings').nullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      // Five columns of 100 characters: 2000 bytes on MySQL's utf8mb4,
      // under its 3072-byte cap on an index key.
      table.unique(['notifiable_type', 'notifiable_id', 'tenant_id', 'category', 'channel'], {
        indexName: 'inbox_preferences_unique',
      })
    })

    // The browsers a person turned push on in: a device belongs to the
    // person, in every tenant, so there is no tenant column.
    this.schema.createTable(this.pushTableName, (table) => {
      exact(table)
      table.string('id', 36).primary()
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      // Up to 2048 characters, past what MySQL indexes: its SHA-256 is the key.
      table.text('endpoint').notNullable()
      table.specificType('endpoint_hash', 'char(64)').notNullable()
      // The browser's keys, URL-safe base64: a P-256 point and 16 bytes.
      table.string('p256dh', 100).notNullable()
      table.string('auth', 50).notNullable()
      // Where the browser subscribed from, for the absolute link of a push
      // (null when the request gave no http(s) origin: push.url is then used).
      table.string('origin', 255).nullable()
      table.text('user_agent').nullable()
      // A DATETIME on MySQL: a browser may name a time past 2038.
      table.dateTime('expires_at').nullable()
      // The VAPID key the browser subscribed with: a rotated key needs a new subscription.
      table.string('vapid_public_key', 100).notNullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      table.unique(['endpoint_hash'], { indexName: 'inbox_push_subscriptions_endpoint_hash' })
      table.index(
        ['notifiable_type', 'notifiable_id', 'updated_at'],
        'inbox_push_subscriptions_owner'
      )
    })

    // Messages held for a later send: a digest, a send that waits to see
    // whether it is read (unlessReadWithin), a push that waits. One row per
    // send and channel, by owner and tenant ('' without one).
    this.schema.createTable(this.digestTableName, (table) => {
      exact(table)
      // Rows come and go all day: a 64-bit id never runs out.
      table.bigIncrements('id')
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      table.string('tenant_id', 100).notNullable().defaultTo('')
      // The id the send stored its inbox row under (a v7 uuid).
      table.specificType('send_id', 'char(36)').notNullable()
      // digest, redeliver or push.
      table.string('kind', 16).notNullable()
      table.string('channel', 100).notNullable()
      table.string('category', 100).nullable()
      // The send's key and group, as long as the inbox table's columns.
      table.string('item_key', 255).nullable()
      table.string('item_group', 255).nullable()
      // JSON read and written in JS, never queried.
      table.jsonb('data').notNullable()
      table.boolean('unless_read').notNullable().defaultTo(false)
      table.boolean('in_inbox').notNullable().defaultTo(false)
      // Whether the send's inbox row was stored: set by the inbox, or by the
      // hold when the row was there first. A row never stored is not a row
      // removed: the sender sends such an item rather than drop it.
      table.boolean('row_stored').notNullable().defaultTo(false)
      // A mention passes a mute: the sender's mute check leaves it in.
      table.boolean('mention').notNullable().defaultTo(false)
      // Failed sends so far: the next try waits 1, 2, 4… minutes, at most 60.
      table.integer('attempts').notNullable().defaultTo(0)
      // DATETIME on MySQL: no session zone, no 2038 end. Always compared
      // with a time computed in JS, never the database's clock.
      table.dateTime('digest_at').nullable()
      // The end of an unlessReadWithin() wait: a digest item waiting to be
      // read never goes before it, whatever the frequency becomes.
      table.dateTime('wait_until').nullable()
      table.dateTime('send_at').notNullable()
      // The sender that claimed it, until when.
      table.specificType('claimed_by', 'char(36)').nullable()
      table.dateTime('claimed_until').nullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      // Four columns of 100 characters and one of 36: 1744 bytes on
      // MySQL's utf8mb4, under its 3072-byte cap on an index key.
      table.unique(['notifiable_type', 'notifiable_id', 'tenant_id', 'send_id', 'channel'], {
        indexName: 'inbox_digest_items_unique',
      })
      table.index(['send_at'], 'inbox_digest_items_send_at')
      // A sender reads back what it claimed by its token, every minute.
      // The owner needs no index of its own: the unique key starts with it.
      table.index(['claimed_by'], 'inbox_digest_items_claimed_by')
    })

    // An announcement is stored once, for everyone, a tenant or a named
    // audience; each person's state of it lives in the states table.
    this.schema.createTable(this.announcementsTableName, (table) => {
      exact(table)
      // A v7 uuid minted when it is published.
      table.string('id', 36).primary()
      // Makes a publication idempotent: null without one (any number of them).
      table.string('unique_key', 255).nullable()
      // An audience of the config with its parameters (name:param,param);
      // null for everyone.
      table.string('audience', 255).nullable()
      // Null for every tenant.
      table.string('tenant_id', 100).nullable()
      table.string('type', 100).notNullable()
      table.string('category').nullable()
      // The message's data, as the inbox table keeps it: read in JS, never queried.
      table.jsonb('data').notNullable()
      // The end as an instant: epoch milliseconds, exact on every database
      // (no zone, no daylight saving hour, no second cut off). Always
      // compared with a time computed in JS, never the database's clock.
      table.bigInteger('expires_at').nullable()
      table.dateTime('created_at').notNullable()
      table.dateTime('updated_at').notNullable()

      table.unique(['unique_key'], { indexName: 'inbox_announcements_unique_key' })
      table.index(['audience'], 'inbox_announcements_audience')
      table.index(['tenant_id'], 'inbox_announcements_tenant')
      table.index(['expires_at'], 'inbox_announcements_expires_at')
    })

    // Each person's state of an announcement, in every tenant: a row only
    // once they act on it. No column shares a name with the announcements
    // table, so the lists can join the two without naming tables.
    this.schema.createTable(this.announcementStatesTableName, (table) => {
      exact(table)
      table.string('announcement_id', 36).notNullable()
      table.string('notifiable_type', 100).notNullable()
      table.string('notifiable_id', 100).notNullable()
      table.dateTime('read_at').nullable()
      table.dateTime('seen_at').nullable()
      table.dateTime('archived_at').nullable()
      table.dateTime('snoozed_until').nullable()
      // Removed from this person's notification center.
      table.dateTime('dismissed_at').nullable()
      // When this state last changed: the revision of the lists reads it.
      table.dateTime('state_changed_at').notNullable()

      // 36 + 100 + 100 characters: 944 bytes on MySQL's utf8mb4, under its
      // 3072-byte cap on an index key.
      table.primary(['announcement_id', 'notifiable_type', 'notifiable_id'])
      // Forgetting an owner removes their states.
      table.index(['notifiable_type', 'notifiable_id'], 'inbox_announcement_states_owner')
      // Hygiene only: the package deletes states itself, and SQLite applies
      // the cascade only with its foreign keys pragma on.
      table
        .foreign('announcement_id', 'inbox_announcement_states_announcement')
        .references('id')
        .inTable(this.announcementsTableName)
        .onDelete('CASCADE')
    })
  }

  async down() {
    this.schema.dropTable(this.announcementStatesTableName)
    this.schema.dropTable(this.announcementsTableName)
    this.schema.dropTable(this.digestTableName)
    this.schema.dropTable(this.pushTableName)
    this.schema.dropTable(this.preferencesTableName)
    this.schema.dropTable(this.mutesTableName)
    this.schema.dropTable(this.tableName)
  }
}
