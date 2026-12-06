import { test } from '@japa/runner'

test.group('Realtime notifications channel', () => {
  test('the event stream requires a signed-in user', async ({ client, assert }) => {
    const response = await client.get('/__transmit/events').redirects(0)
    response.assertStatus(302)
    assert.equal(response.header('location'), '/login')
  })
})
