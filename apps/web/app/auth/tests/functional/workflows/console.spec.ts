import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'

import engine from '@adonis-agora/durable/services/main'

import { ROLES } from '#auth/enums/role'
import { UserFactory } from '#auth/database/factories/user'
import SendPasswordResetWorkflow from '#auth/workflows/send_password_reset_workflow'
import { marker } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'

test.group('The console of the durable workflows', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('a guest is sent to the login, and its API answers 401', async ({ client, assert }) => {
    const page = await client.get('/workflows').redirects(0)
    const api = await client.get('/workflows/api/runs')

    page.assertStatus(302)
    assert.equal(page.header('location'), '/login')
    api.assertStatus(401)
  })

  test('a user without the capability is turned away, the manager included', async ({ client }) => {
    for (const role of [ROLES.MANAGER, ROLES.USER]) {
      const user = await UserFactory.create()
      await withRole(user, role)

      const response = await client.get('/workflows').loginAs(user)

      response.assertStatus(403)
    }
  })

  test('an admin opens the console and its API', async ({ client }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)

    const page = await client.get('/workflows').loginAs(admin)
    const api = await client.get('/workflows/api/runs').loginAs(admin)

    page.assertStatus(200)
    api.assertStatus(200)
  })

  test('hides the token of a run stored before tokens went by id', async ({ client, assert }) => {
    const admin = await UserFactory.create()
    await withRole(admin, ROLES.ADMIN)
    const input = { userId: admin.id, token: 'secret-marker', translations: {} }
    const runId = marker('run')
    await engine.start(SendPasswordResetWorkflow.workflow.name, input, runId)

    const detail = await client.get(`/workflows/api/runs/${runId}`).loginAs(admin)
    const list = await client.get('/workflows/api/runs').loginAs(admin)

    detail.assertStatus(200)
    assert.include(detail.text(), runId)
    assert.include(detail.text(), '[redacted]')
    assert.notInclude(detail.text(), 'secret-marker')
    assert.notInclude(list.text(), 'secret-marker')
  })
})
