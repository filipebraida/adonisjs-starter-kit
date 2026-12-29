import { useSyncExternalStore } from 'react'

import { Toaster as NotificationsToaster } from 'adonis-inertia-notifications/react'

/**
 * Tailwind's `max-lg`: from `lg` on, no shell has a tab bar at the foot of the page.
 * `css/toasts.css` has the same limit.
 */
const WITH_TAB_BAR = '(width < 64rem)'

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(WITH_TAB_BAR)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/**
 * The app's toasts: on a phone at the top, clear of the tab bar and of a form's buttons.
 * The room for the shell's header is in `css/toasts.css`.
 */
export function Toaster() {
  const isNarrow = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WITH_TAB_BAR).matches,
    () => false
  )
  return <NotificationsToaster position={isNarrow ? 'top-center' : 'bottom-right'} />
}
