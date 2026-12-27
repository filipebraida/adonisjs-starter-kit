import { createContext, use } from 'react'

export type FormErrors = Record<string, string | string[] | undefined>

export const FormErrorsContext = createContext<FormErrors | undefined>(undefined)

/**
 * `count`: the connection failures of the submits so far, until the server answers one.
 * `outcomeUnknown`: a submit may have been saved with nobody told so, until one is accepted.
 */
export const FormFailureContext = createContext<
  { count: number; outcomeUnknown: boolean; onShown: () => () => void } | undefined
>(undefined)

/** Outside the project's `<Form>` a piece of it would be there and never tell anything: better to break at once. */
export function useFormFailure(piece: string) {
  const failure = use(FormFailureContext)
  if (!failure) {
    throw new Error(`<${piece}> works only inside <Form> from #core/ui/components/form`)
  }
  return failure
}

/** Asks before leaving when there is something to lose, and runs `leave` when there is not or the person agrees. */
export type AskToLeave = (leave: () => void) => void

/** Set by a page-modal: a form inside it stands before its exits until the returned function runs. */
export const ModalGuardContext = createContext<((ask: AskToLeave) => () => void) | undefined>(
  undefined
)
export const FieldNameContext = createContext<string | undefined>(undefined)
