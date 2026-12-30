import { usePage } from '@inertiajs/react'
import { useEffect } from 'react'

import { toast } from '#core/ui/app/toast'

/**
 * Shows a bare `session.flash('error' | 'success', text)` as a toast, in the
 * logged-in shells. Server toasts with more than a text go through `ctx.toast`.
 */
export default function useFlashToasts() {
  const { flash } = usePage()

  useEffect(() => {
    // On the object and not its texts: each answer brings a new one, so the same text
    // is told again, and a render or Back, which bring none, tell nothing.
    if (flash?.error) toast.error(flash.error)
    if (flash?.success) toast.success(flash.success)
  }, [flash])
}
