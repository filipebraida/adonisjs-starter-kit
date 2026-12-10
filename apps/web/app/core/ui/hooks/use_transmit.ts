import { type Transmit } from '@adonisjs/transmit-client'
import { reconnectingEventSource } from 'adonis-inertia-notifications/client/realtime'

let transmitSingleton: Transmit | null = null
let transmitPromise: Promise<Transmit> | null = null

// crypto.randomUUID only exists in secure contexts (HTTPS or localhost); over
// plain HTTP on a LAN hostname the client's default generator throws.
function clientUid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Single Transmit (SSE) client per tab, lazily loaded (its own chunk).
 * All channel subscriptions reuse the same EventSource at `/__transmit/events`.
 */
export async function getTransmitSingleton(): Promise<Transmit> {
  if (transmitSingleton) return transmitSingleton

  if (!transmitPromise) {
    transmitPromise = (async () => {
      const { Transmit } = await import('@adonisjs/transmit-client')
      const instance = new Transmit({
        baseUrl: window.location.origin,
        uidGenerator: clientUid,
        // The client closes the stream for good after 5 failed attempts (~15 s, one every 3 s),
        // and an Inertia tab never reloads: an outage longer than that left every open tab
        // without realtime. EventSource keeps retrying every 3 s instead, while the server is
        // unreachable.
        maxReconnectAttempts: Number.POSITIVE_INFINITY,
        // An HTTP error from a proxy (a 502/503 during a deploy) closes the stream for good:
        // this one opens it again.
        eventSourceFactory: reconnectingEventSource(),
      })
      transmitSingleton = instance
      return instance
    })().catch((error) => {
      // A chunk that failed to download must not be remembered: the notifications client asks
      // again after a while, and would get the same rejection back forever.
      transmitPromise = null
      throw error
    })
  }

  return transmitPromise
}
