/**
 * `ref={initialFocus}` on the first field of a page-modal: without it the
 * keyboard lands on the close button. The native `<dialog>` looks for the
 * attribute when it opens, and React's `autoFocus` never writes it.
 */
export function initialFocus(field: HTMLElement | null): void {
  field?.setAttribute('autofocus', '')
}
