import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import { router } from '@inertiajs/react'

import { claimRequestFailure, toast } from '#core/ui/app/toast'
import { useTranslation } from '#core/ui/hooks/use_translation'

interface Shown {
  close: () => void
  tellNoAnswer: (noAnswer: boolean) => void
}

// Outside the component: the dialog may be closed, or opened again, before the
// answer. One is enough, because Inertia interrupts a request to send another.
let running: string | null = null
const shown = new Map<string, Shown>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function setRunning(request: string | null) {
  running = request
  for (const listener of listeners) listener()
}

/**
 * A request with no fields to be a `<Form>`, such as the one a `ConfirmDialog`
 * confirms: sent once however often it is pressed, its dialog closed and opened
 * again included. `noAnswer` stays true from a failure of the connection until
 * the server answers, and whoever uses this has to tell it: the general toast
 * tells it only when the dialog is closed.
 */
export function useConfirmedRequest(
  method: 'post' | 'put' | 'patch' | 'delete',
  url: string,
  { onSuccess, onClose }: { onSuccess?: () => void; onClose?: () => void } = {}
) {
  const request = `${method} ${url}`
  const { t } = useTranslation()
  const [noAnswer, setNoAnswer] = useState(false)
  const processing = useSyncExternalStore(
    subscribe,
    () => running === request,
    () => false
  )

  const close = useEffectEvent(() => onClose?.())
  useEffect(() => {
    const self: Shown = { close: () => close(), tellNoAnswer: setNoAnswer }
    shown.set(request, self)
    return () => {
      if (shown.get(request) === self) shown.delete(request)
    }
  }, [request])

  const send = () => {
    // Read here and not from `processing`: the second press may come before the next render.
    if (running === request) return

    router.visit(url, {
      method,
      preserveState: true,
      preserveScroll: true,
      onStart: () => setRunning(request),
      onBeforeUpdate: () => shown.get(request)?.tellNoAnswer(false),
      onHttpException: () => shown.get(request)?.tellNoAnswer(false),
      onSuccess: () => {
        shown.get(request)?.close()
        onSuccess?.()
      },
      onNetworkError: (error) => {
        const dialog = shown.get(request)
        if (dialog) {
          claimRequestFailure(error)
          dialog.tellNoAnswer(true)
        }
        return false
      },
      // Closed, and then left for another page: the server may have done it.
      onCancel: () => toast.warning(t('core.errors.outcome_unknown')),
      onFinish: () => {
        if (running === request) setRunning(null)
      },
    })
  }

  return { send, processing, noAnswer }
}
