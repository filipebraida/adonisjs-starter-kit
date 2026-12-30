import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { TuyauProvider } from '@adonisjs/inertia/react'
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { ThemeProvider } from '@workspace/ui/components/theme-provider'
import { TooltipProvider } from '@workspace/ui/components/tooltip'
import { ModalRoot, ModalStackProvider } from 'adonis-inertia-modal/react'
import 'adonis-inertia-modal/styles.css'
import '../css/app.css'
import { client } from '#core/ui/app/client'
import { Toaster } from '#core/ui/components/toaster'

import { isSSREnableForPage } from 'config/ssr'
import { I18nextProvider } from 'react-i18next'
import { createI18n, loadResources } from '#core/ui/app/i18n'
import {
  NotificationsRoot,
  drawLucideIcons,
  startNotifications,
  translateNotifications,
} from '#core/ui/app/notifications'

const appName = import.meta.env.VITE_APP_NAME || 'AdonisJS Starter Kit'

startNotifications()
drawLucideIcons()

createInertiaApp({
  progress: { color: 'var(--primary)' },

  title: (title) => (title ? `${title} - ${appName}` : appName),

  resolve: (name) => {
    const firstPart = name.split('/')[0]
    const rest = name.split('/').slice(1).join('/')
    return resolvePageComponent<ResolvedComponent>(
      `/app/${firstPart}/ui/pages/${rest}.tsx`,
      import.meta.glob<ResolvedComponent>('/app/*/ui/pages/**/*.tsx')
    )
  },

  setup: async ({ el, App, props }) => {
    const componentName = props.initialPage.component
    const isSSREnabled = isSSREnableForPage(componentName)

    const { locale, fallbackLocale } = props.initialPage.props as unknown as {
      locale?: string
      fallbackLocale?: string
    }

    const currentLocale = locale ?? 'en'
    const fallback = fallbackLocale ?? 'en'
    const i18nInstance = createI18n({
      locale: currentLocale,
      fallbackLocale: fallback,
      resources: await loadResources([currentLocale, fallback]),
    })
    translateNotifications(i18nInstance)

    // One tree for both branches, the one ssr.tsx renders: the provider gives the
    // server's inbox snapshot to the first render, so the markup matches.
    const tree = (
      <I18nextProvider i18n={i18nInstance}>
        <ThemeProvider>
          <TooltipProvider>
            <TuyauProvider client={client}>
              <ModalStackProvider>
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
          </TooltipProvider>
        </ThemeProvider>
      </I18nextProvider>
    )

    if (isSSREnabled) hydrateRoot(el, tree)
    else createRoot(el).render(tree)
  },
})
