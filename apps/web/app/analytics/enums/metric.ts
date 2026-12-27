/** Which way a metric improves: revenue going up, churn going down. */
export const GOOD_WHEN = {
  UP: 'up',
  DOWN: 'down',
} as const

export type GoodWhen = (typeof GOOD_WHEN)[keyof typeof GOOD_WHEN]
