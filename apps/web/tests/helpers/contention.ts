import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { setTimeout } from 'node:timers/promises'

import env from '#start/env'

/**
 * Runs the calls at the same time, each on its own connection, while another
 * one holds `lock`; it is released once they all wait on it, so they really
 * overlap. Code that takes no lock is let through after a second, and the
 * assertions then show what it got wrong. The rows must be committed: such a
 * test cannot run inside the global transaction, and cleans up after itself.
 */
export async function contend<T>(
  lock: (trx: TransactionClientContract) => Promise<unknown>,
  calls: (() => Promise<T>)[]
): Promise<PromiseSettledResult<T>[]> {
  const holder = await db.transaction()
  try {
    await lock(holder)
    const settled = Promise.allSettled(calls.map((call) => call()))
    const deadline = Date.now() + 1000
    while (Date.now() < deadline && (await waiting()) < calls.length) await setTimeout(20)
    await holder.commit()
    return await settled
  } finally {
    if (!holder.isCompleted) await holder.rollback()
  }
}

async function waiting(): Promise<number> {
  const sessions = await db
    .from('pg_stat_activity')
    .where({ datname: env.get('DB_DATABASE'), wait_event_type: 'Lock' })
  return sessions.length
}
