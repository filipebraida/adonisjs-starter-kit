import env from '#start/env'
import { defineConfig } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'

// Without this key, or with another one, what was encrypted (cookies, signed
// URLs) can no longer be read: keep it secret.
export const appKey = env.get('APP_KEY')

export const appUrl = env.get('APP_URL')

// Where a page opened by its address leads when it is refused: one that refuses
// nobody, signed in or not, or the redirects would not end.
export const refusedPageRedirectRoute = 'marketing.show'

export const http = defineConfig({
  generateRequestId: true,
  allowMethodSpoofing: false,

  useAsyncLocalStorage: true,

  // Lists as the browser writes them (`roles[]=user`). The default, `roles[0]=user`, is another
  // parameter to the browser: a refused form would close its page-modal, and an accepted one
  // would leave a second history entry for the same list.
  qs: {
    stringify: { arrayFormat: 'brackets', encodeValuesOnly: true },
  },

  // The session cookie is configured apart, in `config/session.ts`.
  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: app.inProduction,
    sameSite: 'lax',
  },
})
