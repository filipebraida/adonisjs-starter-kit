import { channels, defineConfig } from '@facteurjs/adonisjs'
import { databases } from '@facteurjs/adonisjs/database'
import type { InferChannels } from '@facteurjs/adonisjs/types'
import { inboxChannel } from 'adonis-inertia-notifications'

const config = defineConfig({
  databaseAdapter: databases.lucid({ connectionName: 'postgres' }),
  channels: {
    inbox: inboxChannel(),
    // The app's default mailer (config/mail.ts); `mail.fake()` catches it in tests.
    mail: channels.mail(),
  },
})

export default config

declare module '@facteurjs/adonisjs/types' {
  interface NotificationChannels extends InferChannels<typeof config> {}
}
