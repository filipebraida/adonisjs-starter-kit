import { defineConfig } from 'adonis-inertia-notifications'

/**
 * Every option is optional; the commented lines show the default, so
 * uncomment one only when you want a different value.
 */
export default defineConfig({
  // Table that stores the inbox items. The published migration hardcodes
  // 'inbox_notifications': if you change it here, rename it in the migration too.
  // table: 'inbox_notifications',

  // Value stored as the notifiable type. Change it if your recipients are not users.
  // notifiableType: 'users',

  // Prefix of the routes registered by router.notifications().
  // routePrefix: '/_notifications',

  // Name of the Inertia shared prop that carries the inbox.
  // sharedProp: 'inbox',

  // Session flash key used to carry toasts across redirects.
  // flashKey: 'notifications',

  // Items per page, and the most a client may ask for.
  // perPage: 20,
  // maxPerPage: 100,

  // Read or archived items older than this many days are removed by the inbox:prune command.
  // pruneAfterDays: 90,

  // Turn individual inbox actions off. Snoozing (the Snoozed tab) and muting
  // a thread are on by default, so the kit relies on the defaults here.
  // actions: { unread: true, archive: true, delete: true, complete: true, snooze: true, mute: true },

  // Throttle per category (past a limit a minute, items arrive quietly): https://github.com/filipebraida/adonis-inertia-notifications/blob/main/docs/item-lifecycle.md

  // The categories items are sent with (`.category('team')`), in display
  // order; the label is a translation key. Every category gets its unread count.
  // A category is also a row of the preferences table on /settings: `account`
  // is locked (security notices always reach the user), `team` can be turned
  // off per channel.
  categories: {
    account: {
      label: 'notifications.categories.account',
      description: 'notifications.descriptions.account',
      locked: true,
    },
    team: {
      label: 'notifications.categories.team',
      description: 'notifications.descriptions.team',
    },
  },

  // The columns of the preferences table: the inbox and Facteur's `mail`
  // channel (a class sends by mail through `withInboxRules()` to follow them).
  preferences: {
    channels: {
      inbox: { label: 'notifications.channels.inbox' },
      mail: { label: 'notifications.channels.mail' },
    },
  },

  // Web push (notifications with the app closed): https://github.com/filipebraida/adonis-inertia-notifications/blob/main/docs/web-push.md

  // Digests and notification hours (mail gathered hourly, daily or weekly; quiet hours): https://github.com/filipebraida/adonis-inertia-notifications/blob/main/docs/digests-and-hours.md

  // "Pause notifications" in the bell's and the page's "More actions" menu,
  // with the default times.
  pause: {},

  // Announcements (one message for every user, from `node ace inbox:announce`): https://github.com/filipebraida/adonis-inertia-notifications/blob/main/docs/announcements.md

  // Show the categories as filter chips in the bell's panel and on the page.
  categoryFilter: true,

  // Tabs next to All / Unread / Snoozed / Archived: the items of a category, optionally
  // narrowed by the `.with()` meta they were sent with.
  tabs: [{ key: 'team', label: 'notifications.tabs.team', category: 'team' }],

  // Checkboxes and bulk actions on the selected items.
  // selectable: true,

  // Push inbox changes to the browser through @adonisjs/transmit when it is
  // installed. Set to false to stay offline even with Transmit registered.
  // realtime: 'auto',

  // Who `node ace inbox:send` sends to (an email or an id, as typed), to try
  // out a notification with the sample params of its class (`static sample()`).
  async findNotifiable(search) {
    const { default: User } = await import('#auth/models/user')
    return /^\d+$/.test(search)
      ? User.find(Number(search))
      : User.findBy('email', search.toLowerCase())
  },
})
