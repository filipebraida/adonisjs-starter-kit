import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import transmit from '@adonisjs/transmit/services/main'

import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'

router
  .get('/notifications', [controllers.notifications.Notifications, 'index'])
  .use(middleware.auth())
  .as('notifications.index')

// The inbox JSON API of adonis-inertia-notifications, under `/_notifications`.
// Named `inbox.*`: `notifications.index` is the page above.
router.notifications({ middleware: [middleware.auth()], as: 'inbox' })

// The bell's realtime feed: SSE endpoints for signed-in users only. The package
// authorizes the channels itself, each user to their own.
transmit.registerRoutes((route) => route.use(middleware.auth()))

// An open event stream never ends on its own, and on shutdown the HTTP server
// waits for every connection before the Transmit provider gets to close them:
// with a tab signed in, the process would hang. The streams must close first.
// Terminating hooks run in reverse order and the HTTP server registers its own
// once it listens, so this one is registered after that, when the app is ready.
app.ready(() => {
  app.terminating(() => transmit.closeAllStreams())
})
