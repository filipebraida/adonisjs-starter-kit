import { createContext } from 'react'

export type FormErrors = Record<string, string | string[] | undefined>

export const FormErrorsContext = createContext<FormErrors | undefined>(undefined)

/**
 * `count`: the connection failures of the submits so far, until the server answers one.
 * `outcomeUnknown`: a submit may have been saved with nobody told so, until one is accepted.
 */
export const FormFailureContext = createContext<
  { count: number; outcomeUnknown: boolean; onShown: () => () => void } | undefined
>(undefined)
/** Asks before leaving when there is something to lose, and runs `leave` when there is not or the person agrees. */
export type AskToLeave = (leave: () => void) => void

/** Set by a page-modal: a form inside it stands before its exits until the returned function runs. */
export const ModalGuardContext = createContext<((ask: AskToLeave) => () => void) | undefined>(
  undefined
)
export const FieldNameContext = createContext<string | undefined>(undefined)
