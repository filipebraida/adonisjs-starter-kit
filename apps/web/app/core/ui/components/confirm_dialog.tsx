import { useModalContainer } from 'adonis-inertia-modal/react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@workspace/ui/components/alert-dialog'
import { Button } from '@workspace/ui/components/button'

import { useTranslation } from '#core/ui/hooks/use_translation'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  disabled?: boolean
  desc: React.JSX.Element | string
  cancelBtnText?: string
  confirmText?: React.ReactNode
  /** `solid` for the button that finally does it, as DESIGN.md asks; the others are still tinted. */
  destructive?: boolean | 'solid'
  handleConfirm: () => void
  isLoading?: boolean
  /** What gets the keyboard back on close, when what opened the dialog is gone by then (a menu item). */
  returnFocus?: React.RefObject<HTMLElement | null>
  children?: React.ReactNode
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { t } = useTranslation()
  // A page-modal is in the browser's top layer: over it, only what is inside it shows.
  const modalContainer = useModalContainer()
  const {
    title,
    desc,
    children,
    confirmText,
    cancelBtnText,
    destructive,
    isLoading,
    disabled = false,
    handleConfirm,
    returnFocus,
    ...actions
  } = props
  const confirmVariant =
    destructive === 'solid' ? 'destructive-solid' : destructive ? 'destructive' : 'default'
  return (
    <AlertDialog {...actions}>
      <AlertDialogContent
        container={modalContainer ?? undefined}
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.current) return
          event.preventDefault()
          returnFocus.current.focus()
        }}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{desc}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>
            {cancelBtnText ?? t('core.confirm.cancel')}
          </AlertDialogCancel>
          <Button variant={confirmVariant} onClick={handleConfirm} disabled={disabled || isLoading}>
            {confirmText ?? t('core.confirm.continue')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
