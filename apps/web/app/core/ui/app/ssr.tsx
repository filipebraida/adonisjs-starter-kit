import { TuyauProvider } from '@adonisjs/inertia/react'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import ReactDOMServer from 'react-dom/server'
import { ModalRoot, ModalStackProvider } from 'adonis-inertia-modal/react'
import { client } from '#core/ui/app/client'
import { Toaster } from '#core/ui/components/toaster'

import { I18nextProvider } from 'react-i18next'
import { buildResources, createI18n } from '#core/ui/app/i18n'
import { NotificationsRoot, drawLucideIcons } from '#core/ui/app/notifications'

// The server renders any locale, so it bundles them all up front.
const localeFiles = import.meta.glob<Record<string, unknown>>('/app/*/resources/lang/*/*.json', {
  eager: true,
  import: 'default',
})
const resources = buildResources(localeFiles)

drawLucideIcons()

export default function render(page: any) {
  return createInertiaApp({
    page,
    render: ReactDOMServer.renderToString,
    resolve: (name) => {
      const firstPart = name.split('/')[0]
      const rest = name.split('/').slice(1).join('/')

      const pages = import.meta.glob<ResolvedComponent>('/app/*/ui/pages/**/*.tsx', {
        eager: true,
      })
      return pages[`/app/${firstPart}/ui/pages/${rest}.tsx`]
    },
    setup: ({ App, props }) => {
      const { locale, fallbackLocale } = props.initialPage.props as unknown as {
        locale?: string
        fallbackLocale?: string
      }

      const i18nInstance = createI18n({
        locale: locale ?? 'en',
        fallbackLocale: fallbackLocale ?? 'en',
        resources,
      })

      return (
        <I18nextProvider i18n={i18nInstance}>
          <TuyauProvider client={client}>
            <ModalStackProvider>
              {/* The tree app.tsx hydrates. The Toaster renders nothing here, but
                  must sit where app.tsx puts it: a different sibling count shifts
                  every useId under <App>. */}
              <NotificationsRoot page={props.initialPage}>
                <App {...props}>
                  {({ renderPage }) => (
                    <>
                      {renderPage()}
                      <ModalRoot />
                    </>
                  )}
                </App>
                <Toaster />
              </NotificationsRoot>
            </ModalStackProvider>
          </TuyauProvider>
        </I18nextProvider>
      )
    },
  })
}
