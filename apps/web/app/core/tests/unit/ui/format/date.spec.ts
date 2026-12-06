import { test } from '@japa/runner'

import { formatRelativeTime } from '#core/ui/format/date'

const now = new Date('2026-12-01T12:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)

test.group('formatRelativeTime', () => {
  test('under 10 seconds it says the given "just now"', ({ assert }) => {
    assert.equal(formatRelativeTime(now, 'en', { justNow: 'just now', now }), 'just now')
    assert.equal(
      formatRelativeTime(ago(9_000), 'pt', { justNow: 'agora há pouco', now }),
      'agora há pouco'
    )
  })

  test('from 10 seconds on it counts the time', ({ assert }) => {
    assert.equal(
      formatRelativeTime(ago(10_000), 'en', { justNow: 'just now', now }),
      '10 seconds ago'
    )
    assert.equal(formatRelativeTime(ago(2 * 3_600_000), 'en', { now }), '2 hours ago')
  })

  test('without "just now" it keeps the plain relative time', ({ assert }) => {
    assert.equal(formatRelativeTime(ago(1_000), 'en', { now }), '1 second ago')
  })
})
