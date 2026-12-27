import { MemoryHeapCheck, Result } from '@adonisjs/core/health'
import { test } from '@japa/runner'
import sinon from 'sinon'

test.group('Health probes', () => {
  test('liveness answers without a session', async ({ client }) => {
    const response = await client.get('/health/live')

    response.assertStatus(200)
    response.assertBody({ status: 'live' })
  })

  test('readiness answers only the status when the database is up', async ({ client, cleanup }) => {
    // The heap here is the whole suite's, not the app's, and grows with every spec.
    const heap = sinon.stub(MemoryHeapCheck.prototype, 'run').resolves(Result.ok('stubbed'))
    cleanup(() => heap.restore())

    const response = await client.get('/health/ready')

    response.assertStatus(200)
    response.assertBody({ status: 'ready' })
  })
})
