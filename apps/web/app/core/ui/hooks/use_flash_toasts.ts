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
    if (flash?.error) toast.error(flash?.error)
  }, [flash?.error])

  useEffect(() => {
    if (flash?.success) toast.success(flash?.success)
  }, [flash?.success])
}
