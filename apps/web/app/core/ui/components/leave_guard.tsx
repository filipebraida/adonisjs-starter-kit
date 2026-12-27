import { use, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { PendingVisit, VisitOptions } from '@inertiajs/core'
import { router, useFormContext } from '@inertiajs/react'

import { ConfirmDialog } from '#core/ui/components/confirm_dialog'
import {
  type AskToLeave,
  FormFailureContext,
  ModalGuardContext,
} from '#core/ui/components/form_context'
import { useTranslation } from '#core/ui/hooks/use_translation'

/**
 * What the form would send, to be compared. An empty field counts as none: one
 * that another field enables comes and goes. A file has no text of its own.
 */
const contents = (data: FormData) =>
  JSON.stringify(
    [...data]
      .filter(([, value]) => (value instanceof File ? value.name : value) !== '')
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, value]) =>
        value instanceof File ? [name, value.name, value.size, value.lastModified] : [name, value]
      )
  )

const address = ({ pathname, search }: URL | Location) => pathname + search

/** A visit that leaves the form mounted: a prefetch, a reload of part of this page, another form's submit. */
const staysHere = (visit: PendingVisit) =>
  visit.prefetch ||
  (visit.preserveState === true &&
    (visit.method !== 'get' || address(visit.url) === address(window.location)))

interface LeaveGuardProps {
  /** The visit let through: the form's own submit, which is not an exit, or the exit agreed to. */
  ownVisitRef: React.RefObject<PendingVisit | null>
  /** Set when there is nothing to lose any more: the form was accepted, or the person agreed. */
  releasedRef: React.RefObject<boolean>
  /** Filled here with the way out of a form closed in place. */
  askRef: React.RefObject<AskToLeave | null>
}

/** `<Form guard>`: asks before an exit throws away what was changed. */
export function LeaveGuard({ ownVisitRef, releasedRef, askRef }: LeaveGuardProps) {
  const { t } = useTranslation()
  const { getFormData, processing, wasSuccessful } = useFormContext()!
  const outcomeUnknown = use(FormFailureContext)?.outcomeUnknown ?? false
  const modalGuardRef = use(ModalGuardContext)

  const startRef = useRef<string | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const [leave, setLeave] = useState<(() => void) | null>(null)

  // The server may have saved it.
  const unknown = processing || outcomeUnknown

  const now = useEffectEvent(() => contents(getFormData()))
  const hasChanges = useEffectEvent(() => !releasedRef.current && now() !== startRef.current)

  const ask = useEffectEvent<AskToLeave>((go) => {
    if (!hasChanges()) return go()
    // Asked again over the question (Android's back gesture): it closes the question.
    if (leave) return setLeave(null)
    // After a few Esc in a row the browser closes a `<dialog>` without a chance to
    // refuse, and it opens again with the focus already out: the last place holds.
    const focused = document.activeElement as HTMLElement | null
    if (focused?.closest('dialog') || !returnFocusRef.current?.closest('dialog')) {
      returnFocusRef.current = focused
    }
    setLeave(() => go)
  })

  const askToClose = useEffectEvent<AskToLeave>((close) =>
    ask(() => {
      const released = releasedRef.current
      releasedRef.current = true
      close()
      // A page-modal opened by its own link closes with a visit, which starts at
      // once and may fail: what was typed is still there, and still guarded.
      releasedRef.current = released
    })
  )

  // Before the first paint, and not by Inertia's `isDirty`, which comes a render
  // after the change: someone may type and leave at once.
  useLayoutEffect(() => {
    // A `Select` has its value only after the renders that follow this effect, all
    // of them done by the microtask. Nobody can have typed yet: what is there is
    // the start, and it is taken once.
    queueMicrotask(() => {
      startRef.current ??= now()
    })

    const refs = [askRef, modalGuardRef]
    for (const ref of refs) if (ref) ref.current = (close) => askToClose(close)

    const stopVisits = router.on('before', ({ detail: { visit } }) => {
      if (visit === ownVisitRef.current || staysHere(visit) || !hasChanges()) return
      const options = visit as VisitOptions
      ask(() =>
        router.visit(visit.url, {
          ...options,
          onBefore: (resumed) => {
            ownVisitRef.current = resumed
          },
          // Let go only once it leaves: it may be refused before, or fail and
          // leave the form where it was.
          onStart: (started) => {
            releasedRef.current = true
            return options.onStart?.(started)
          },
          onFinish: (finished) => {
            releasedRef.current = false
            return options.onFinish?.(finished)
          },
        })
      )
      return false
    })

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasChanges()) event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)

    // Back and Forward: `popstate` comes too late to refuse. The browser lets a
    // page refuse once per interaction, so a second Back always leaves.
    const { navigation } = window as { navigation?: Navigation }
    const onNavigate = (event: NavigateEvent) => {
      if (event.navigationType !== 'traverse' || !event.cancelable || !hasChanges()) return
      event.preventDefault()
      const { key } = event.destination
      ask(() => {
        releasedRef.current = true
        const { committed, finished } = navigation!.traverseTo(key)
        Promise.all([committed, finished]).catch(() => {
          releasedRef.current = false
        })
      })
    }
    navigation?.addEventListener('navigate', onNavigate)

    return () => {
      stopVisits()
      window.removeEventListener('beforeunload', onBeforeUnload)
      navigation?.removeEventListener('navigate', onNavigate)
      for (const ref of refs) if (ref) ref.current = null
    }
  }, [askRef, modalGuardRef, ownVisitRef, releasedRef])

  // Saved and still on screen: the next change is compared with this.
  const restart = useEffectEvent(() => {
    startRef.current = now()
    releasedRef.current = false
  })
  const saved = wasSuccessful && !processing
  useEffect(() => {
    if (saved) restart()
    // Saved while the question was open: there is nothing left to ask.
    return () => setLeave(null)
  }, [saved])

  return (
    <ConfirmDialog
      open={leave !== null}
      onOpenChange={() => setLeave(null)}
      title={t(unknown ? 'core.form.leave_unknown.title' : 'core.form.leave.title')}
      desc={t(unknown ? 'core.form.leave_unknown.description' : 'core.form.leave.description')}
      cancelBtnText={t('core.form.leave.stay')}
      confirmText={t(unknown ? 'core.form.leave_unknown.confirm' : 'core.form.leave.confirm')}
      destructive
      returnFocus={returnFocusRef}
      handleConfirm={() => {
        setLeave(null)
        leave?.()
      }}
    />
  )
}
