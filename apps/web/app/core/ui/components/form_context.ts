import { createContext } from 'react'

export type FormErrors = Record<string, string | string[] | undefined>

export const FormErrorsContext = createContext<FormErrors | undefined>(undefined)

/** The connection failures of the submits so far, until the server answers one. */
export const FormFailureContext = createContext<
  { count: number; onShown: () => () => void } | undefined
>(undefined)
export const FieldNameContext = createContext<string | undefined>(undefined)
