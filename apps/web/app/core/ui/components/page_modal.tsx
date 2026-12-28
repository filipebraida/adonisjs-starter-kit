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
 * The root of a page opened with `inertia.modal(...)`, named by its title. A
 * `<Form guard>` inside stands before every exit while it has changes.
 */
export function PageModal({ title, description, children }: PageModalProps) {
  const { t } = useTranslation()
  const id = React.useId()
  const modal = useModal()
  const guardRef = React.useRef<AskToLeave | null>(null)

  return (
    <Modal
      maxWidth="md"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      closeLabel={t('core.dialog.close')}
      onBeforeClose={() => {
        if (!guardRef.current) return
        // The guard closes it: now, with nothing to lose, or once the person agrees.
        guardRef.current(() => modal?.close({ force: true }))
        return false
      }}
    >
      {({ close }) => (
        <ModalGuardContext value={guardRef}>
          <div className="space-y-4">
            <header className="space-y-1 text-left">
              <h2 id={`${id}-title`} className="flex items-center gap-2 pr-8 text-lg font-semibold">
                {title}
              </h2>
              <p id={`${id}-description`} className="text-sm text-muted-foreground">
                {description}
              </p>
            </header>
            {children({ close })}
          </div>
        </ModalGuardContext>
      )}
    </Modal>
  )
}
