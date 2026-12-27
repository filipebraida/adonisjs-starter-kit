/**
 * What failed in a delivery, without what it was about: an SMTP refusal names
 * the recipient's address in its message, response, `rejected` and envelope,
 * and the app logs only identifiers. The error's name and codes are enough to
 * act on.
 */
export function deliveryFailureReason(error: unknown) {
  const { name, code, responseCode } = (error ?? {}) as Record<string, unknown>
  return {
    name: typeof name === 'string' ? name : 'Error',
    ...(typeof code === 'string' || typeof code === 'number' ? { code } : {}),
    ...(typeof responseCode === 'number' ? { responseCode } : {}),
  }
}

/** Thrown by a workflow step in place of the provider's error, which the run would keep whole. */
export class DeliveryFailed extends Error {
  code?: string | number
  responseCode?: number

  constructor(cause: unknown) {
    super('the message could not be delivered')
    const reason = deliveryFailureReason(cause)
    this.name = reason.name
    Object.assign(this, reason)
  }
}
