import { globSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import app from '@adonisjs/core/services/app'
import edge from 'edge.js'
import { test } from '@japa/runner'

import { mailContext } from '#core/utils/mail_context'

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

test.group('Mail templates in the layout', () => {
  // An Edge component does not see the state of the view that calls it: a template that
  // does not hand the app's name and URL to the layout mails "undefined" in their place.
  test('every mail shows the name and the URL of the app', async ({ assert }) => {
    const root = fileURLToPath(app.appRoot)
    const templates = globSync('app/*/ui/emails/*.edge', { cwd: root })
    const { appName, appUrl } = mailContext()

    assert.isNotEmpty(templates)
    for (const file of templates) {
      const [, mod, , , name] = file.split(/[\\/]/)
      const html = await edge.render(`${mod}::emails/${name.replace('.edge', '')}`, mailContext())

      assert.include(html, `>${appName}</a>`, file)
      assert.include(html, `href="${appUrl}"`, file)
    }
  })
})
