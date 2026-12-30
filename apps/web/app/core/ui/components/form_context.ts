import { createContext } from 'react'

export type FormErrors = Record<string, string | string[] | undefined>

export const FormErrorsContext = createContext<FormErrors | undefined>(undefined)

/** A submit may have been saved with nobody told so, until one is accepted. Undefined outside the project's `<Form>`. */
export const OutcomeUnknownContext = createContext<boolean | undefined>(undefined)

/** Asks before leaving when there is something to lose, and runs `leave` when there is not or the person agrees. */
export type AskToLeave = (leave: () => void) => void

/** Given by a page-modal: a form inside it puts here what stands before its exits. */
export const ModalGuardContext = createContext<React.RefObject<AskToLeave | null> | undefined>(
  undefined
)
export const FieldNameContext = createContext<string | undefined>(undefined)
