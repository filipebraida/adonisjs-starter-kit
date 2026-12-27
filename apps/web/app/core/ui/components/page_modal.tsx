import * as React from 'react'
import { Modal } from 'adonis-inertia-modal/react'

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
 */
export function PageModal({ title, description, children }: PageModalProps) {
  const { t } = useTranslation()
  const titleId = React.useId()

  // `Modal` takes no label and renders the `<dialog>` itself: the title points it out.
  const nameDialog = React.useCallback(
    (heading: HTMLElement | null) =>
      heading?.closest('dialog')?.setAttribute('aria-labelledby', titleId),
    [titleId]
  )

  return (
    <Modal maxWidth="md" closeButton={false}>
      {({ close }) => (
        <>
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
        </>
      )}
    </Modal>
  )
}
