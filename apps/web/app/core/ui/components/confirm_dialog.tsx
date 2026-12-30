import { useRef } from 'react'
import { WifiOff } from 'lucide-react'
import { useModalContainer } from 'adonis-inertia-modal/react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@workspace/ui/components/alert-dialog'

import { PendingButton } from '#core/ui/components/pending_button'
import { useTranslation } from '#core/ui/hooks/use_translation'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  disabled?: boolean
  desc: React.JSX.Element | string
  cancelBtnText?: string
  confirmText?: React.ReactNode
  /** Solid: this is the button that finally does it. What opens the dialog is quieter. */
  destructive?: boolean
  handleConfirm: () => void
  /** What it confirmed is running: it cannot be confirmed again. It can be closed, which does not cancel it. */
  isLoading?: boolean
  /** No answer came: what to check before trying again (`useConfirmedRequest`). */
  noAnswer?: React.ReactNode
  /** What gets the keyboard back on close, when it is not what had it on open (a menu item, gone by then). */
  returnFocus?: React.RefObject<HTMLElement | null>
  children?: React.ReactNode
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { t } = useTranslation()
  // A page-modal is in the browser's top layer: over it, only what is inside it shows.
  const modalContainer = useModalContainer()
  const openerRef = useRef<Element | null>(null)
  const {
    title,
    desc,
    children,
    confirmText,
    cancelBtnText,
    destructive,
    isLoading = false,
    noAnswer,
    disabled = false,
    handleConfirm,
    returnFocus,
    ...actions
  } = props
  return (
    <AlertDialog {...actions}>
      <AlertDialogContent
        container={modalContainer ?? undefined}
        // Opened by a prop, it has no trigger of its own to give the keyboard back to.
        onOpenAutoFocus={() => {
          openerRef.current = document.activeElement
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = returnFocus?.current ?? openerRef.current
          if (target instanceof HTMLElement) target.focus()
        }}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{desc}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {noAnswer && (
          <Alert variant="destructive">
            <WifiOff aria-hidden />
            <AlertTitle>{t('core.form.no_answer.title')}</AlertTitle>
            <AlertDescription>{noAnswer}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>
            {isLoading ? t('core.dialog.close') : (cancelBtnText ?? t('core.confirm.cancel'))}
          </AlertDialogCancel>
          <PendingButton
            variant={destructive ? 'destructive-solid' : 'default'}
            onClick={() => !isLoading && handleConfirm()}
            disabled={disabled}
            processing={isLoading}
          >
            {confirmText ?? t('core.confirm.continue')}
          </PendingButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
