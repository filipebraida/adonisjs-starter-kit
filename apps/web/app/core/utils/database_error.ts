/** Whether a write lost to a unique constraint, which decides between two at once where a check before it cannot. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === '23505'
}
