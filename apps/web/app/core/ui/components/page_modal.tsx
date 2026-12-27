import * as React from 'react'
import { Modal, useModal } from 'adonis-inertia-modal/react'

import { type AskToLeave, ModalGuardContext } from '#core/ui/components/form_context'
import { useTranslation } from '#core/ui/hooks/use_translation'

interface PageModalProps {
  title: React.ReactNode
  description: React.ReactNode
  children: (modal: { close: () => void }) => React.ReactNode
}

/**
 * The root of a page opened with `inertia.modal(...)`: its title names the
 * dialog. The package's own close button only speaks English, so this one
 * takes its place.
 *
 * Every exit is `close`: this button, the one the page renders, Esc and a click
 * outside. A `<Form guard>` inside stands before it while it has changes.
 */
export function PageModal({ title, description, children }: PageModalProps) {
  const { t } = useTranslation()
  const titleId = React.useId()
  const modal = useModal()
  const dialogRef = React.useRef<HTMLDialogElement | null>(null)

  const [ask, setAsk] = React.useState<AskToLeave | null>(null)
  const guard = React.useCallback((next: AskToLeave) => {
    setAsk(() => next)
    return () => setAsk(null)
  }, [])
  const leave = () => modal?.close()
  const close = () => (ask ? ask(leave) : leave())

  // `Modal` takes no label and renders the `<dialog>` itself: the title points it out.
  const nameDialog = React.useCallback(
    (heading: HTMLElement | null) => {
      dialogRef.current = heading?.closest('dialog') ?? null
      dialogRef.current?.setAttribute('aria-labelledby', titleId)
    },
    [titleId]
  )

  // `Modal` closes on Esc and on a click outside without a way to refuse, only
  // to turn both off (`closeExplicitly`): while guarded, they are asked for here.
  const guarded = ask !== null
  const onTop = modal?.onTopOfStack ?? false
  const askToClose = React.useEffectEvent(close)
  const closeNow = React.useEffectEvent(leave)
  React.useEffect(() => {
    const dialog = dialogRef.current
    if (!guarded || !onTop || !dialog) return

    const listeners = new AbortController()
    const { signal } = listeners
    document.addEventListener(
      'keydown',
      (event) => {
        // Already taken by what is open over the form: a select, the question itself.
        if (event.key !== 'Escape' || event.defaultPrevented) return
        // Or the browser closes the `<dialog>` by itself on the second Esc in a row.
        event.preventDefault()
        askToClose()
      },
      { signal }
    )
    const onDialog = (type: string, listener: () => void) =>
      dialog.addEventListener(type, (event) => event.target === dialog && listener(), { signal })
    onDialog('click', () => askToClose())
    // Android's back gesture. The browser lets a page refuse it once per
    // interaction, then closes the `<dialog>`: the modal goes with it.
    onDialog('cancel', () => askToClose())
    onDialog('close', () => closeNow())
    return () => listeners.abort()
  }, [guarded, onTop])

  return (
    <Modal maxWidth="md" closeButton={false} closeExplicitly={guarded}>
      {() => (
        <ModalGuardContext value={guard}>
          <button
            type="button"
            className="im-close-button"
            aria-label={t('core.dialog.close')}
            onClick={close}
          >
            ×
          </button>
          <div className="space-y-4">
            <header className="space-y-1 text-left">
              <h2
                ref={nameDialog}
                id={titleId}
                className="flex items-center gap-2 text-lg font-semibold"
              >
                {title}
              </h2>
              <p className="text-sm text-muted-foreground">{description}</p>
            </header>
            {children({ close })}
          </div>
        </ModalGuardContext>
      )}
    </Modal>
  )
}
