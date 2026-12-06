import { globSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import app from '@adonisjs/core/services/app'
import { test } from '@japa/runner'

test.group('Mail templates in the build', () => {
  // CI never builds the app: a module's template left out of `metaFiles` (c41bb7c) only
  // shows as every mail failing in production.
  test('every template under a module ui/ is copied to the production build', ({ assert }) => {
    const root = fileURLToPath(app.appRoot)
    const copied = new Set(
      app.rcFile.metaFiles.flatMap(({ pattern }) => globSync(pattern, { cwd: root }))
    )
    const templates = globSync('app/*/ui/**/*.edge', { cwd: root })

    assert.isNotEmpty(templates)
    assert.deepEqual(
      templates.filter((file) => !copied.has(file)),
      []
    )
  })
})
