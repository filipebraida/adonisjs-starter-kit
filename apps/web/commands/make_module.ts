import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Scaffold a new bounded-context module AND wire every manual registration
 * step, so the touchpoints that otherwise fail silently at runtime (routes, preloads,
 * migration paths, module dependencies) are never forgotten.
 *
 * @example
 *   node ace make:module billing
 *   node ace make:module billing --db --events
 */
export default class MakeModule extends BaseCommand {
  static commandName = 'make:module'
  static description = 'Scaffold a new app/<module>/ and wire its config touchpoints'
  static options: CommandOptions = { startApp: false }

  @args.string({ description: 'Module name (lowercase, snake_case): billing, user_profile' })
  declare name: string

  @flags.boolean({ description: 'Add database/migrations and register its path' })
  declare db: boolean

  @flags.boolean({ description: 'Add start/events.ts + types/events.ts and preload them' })
  declare events: boolean

  private get pascal(): string {
    return this.name
      .split(/[_-]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
  }

  /** The key the codegen gives the module in `controllers`. */
  private get camel(): string {
    return this.pascal.charAt(0).toLowerCase() + this.pascal.slice(1)
  }

  private get title(): string {
    return this.name.charAt(0).toUpperCase() + this.name.slice(1).replaceAll('_', ' ')
  }

  private files = new Map<string, string>()
  private configs = new Map<string, { before: string; after: string }>()

  private make(relInModule: string, contents: string): void {
    this.files.set(this.app.makePath('app', this.name, relInModule), contents)
  }

  /** Validate all registrations before creating the directory. Roll back on write errors. */
  private save(): void {
    const root = this.app.makePath('app', this.name)
    mkdirSync(root)
    const touched: string[] = []
    try {
      for (const [path, contents] of this.files) {
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, contents, { flag: 'wx' })
      }
      for (const [path, { before, after }] of this.configs) {
        if (readFileSync(path, 'utf8') !== before)
          throw new Error(`${path} changed during generation`)
        touched.push(path)
        writeFileSync(path, after)
      }
    } catch (error) {
      this.recover(root, () => rmSync(root, { recursive: true }))
      for (const path of touched) {
        const { before } = this.configs.get(path)!
        this.recover(path, () => {
          if (readFileSync(path, 'utf8') !== before) writeFileSync(path, before)
        })
      }
      throw error
    }
  }

  /** One failed step must not stop the others nor replace the error that caused the rollback. */
  private recover(path: string, step: () => void): void {
    try {
      step()
    } catch (error) {
      this.logger.error(`Could not restore ${path}, fix it by hand: ${(error as Error).message}`)
    }
  }

  private async registerModule(): Promise<void> {
    const manifestPath = this.app.makePath('package.json')
    const manifest = readFileSync(manifestPath, 'utf8')
    const pkg = JSON.parse(manifest)
    const alias = `#${this.name}/*`
    const path = this.app.makePath('module_dependencies.json')
    const before = readFileSync(path, 'utf8')
    const dependencies = JSON.parse(before)
    if (Object.hasOwn(pkg.imports, alias) || Object.hasOwn(dependencies, this.name)) {
      throw new Error(`Module or alias already registered: ${this.name}`)
    }
    pkg.imports[alias] = `./app/${this.name}/*.js`
    dependencies[this.name] = ['core', 'auth']
    const { format } = await import('prettier')
    this.configs.set(manifestPath, { before: manifest, after: `${JSON.stringify(pkg, null, 2)}\n` })
    this.configs.set(path, {
      before,
      after: await format(JSON.stringify(dependencies), { parser: 'json' }),
    })
  }

  async run(): Promise<void> {
    if (!/^[a-z][a-z0-9]*(?:_[a-z][a-z0-9]*)*$/.test(this.name)) {
      this.logger.error(`Invalid module name "${this.name}" — use lowercase snake_case`)
      this.exitCode = 1
      return
    }
    if (existsSync(this.app.makePath('app', this.name))) {
      this.logger.error(`Module or alias already exists: ${this.name}`)
      this.exitCode = 1
      return
    }

    const { name, pascal, camel } = this
    await this.registerModule()

    // ---- base skeleton -----------------------------------------------------
    this.make(
      'routes.ts',
      `import router from '@adonisjs/core/services/router'\n\n` +
        `import { controllers } from '#generated/controllers'\n` +
        `import { middleware } from '#start/kernel'\n\n` +
        `router\n` +
        `  .get('/${name}', [controllers.${camel}.${pascal}, 'index'])\n` +
        `  .middleware(middleware.auth())\n` +
        `  .as('${name}.index')\n`
    )
    this.make(
      `controllers/${name}_controller.ts`,
      `import type { HttpContext } from '@adonisjs/core/http'\n\n` +
        `import ${pascal}Policy from '#${name}/policies/${name}_policy'\n\n` +
        `/** The ${name} page. */\n` +
        `export default class ${pascal}Controller {\n` +
        `  async index({ bouncer, inertia }: HttpContext) {\n` +
        `    await bouncer.with(${pascal}Policy).authorize('viewList')\n\n` +
        `    return inertia.render('${name}/index', {})\n` +
        `  }\n}\n`
    )
    this.make(
      `policies/${name}_policy.ts`,
      `import { BasePolicy } from '@adonisjs/bouncer'\n` +
        `import type { AuthorizerResponse } from '@adonisjs/bouncer/types'\n\n` +
        `/** Access to the ${name} page: no capability gates it and guests are denied. */\n` +
        `export default class ${pascal}Policy extends BasePolicy {\n` +
        `  /** Every signed-in user. */\n` +
        `  viewList(): AuthorizerResponse {\n` +
        `    return true\n` +
        `  }\n}\n`
    )
    this.make(
      'ui/pages/index.tsx',
      `import { Head } from '@inertiajs/react'\n\n` +
        `import Heading from '#core/ui/components/heading'\n` +
        `import { Main } from '#core/ui/components/main'\n` +
        `import { useTranslation } from '#core/ui/hooks/use_translation'\n` +
        `import AuthenticatedLayout from '#core/ui/layouts/authenticated'\n\n` +
        `export default function Page() {\n` +
        `  const { t } = useTranslation()\n\n` +
        `  return (\n` +
        `    <AuthenticatedLayout>\n` +
        `      <Head title={t('${name}.title')} />\n` +
        `      <Main>\n` +
        `        <Heading title={t('${name}.title')} />\n` +
        `      </Main>\n` +
        `    </AuthenticatedLayout>\n` +
        `  )\n}\n`
    )
    for (const locale of ['en', 'pt']) {
      // config/i18n.ts and the frontend find the folder on their own.
      this.make(
        `resources/lang/${locale}/${name}.json`,
        `${JSON.stringify({ title: this.title }, null, 2)}\n`
      )
    }
    this.make(
      `tests/functional/${name}/${name}.spec.ts`,
      `import testUtils from '@adonisjs/core/services/test_utils'\n` +
        `import { test } from '@japa/runner'\n\n` +
        `import { UserFactory } from '#auth/database/factories/user'\n\n` +
        `test.group('Endpoint GET /${name}', (group) => {\n` +
        `  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())\n\n` +
        `  test('without auth redirects to /login', async ({ client, assert }) => {\n` +
        `    const response = await client.get('/${name}').redirects(0)\n\n` +
        `    response.assertStatus(302)\n` +
        `    assert.equal(response.header('location'), '/login')\n` +
        `  })\n\n` +
        `  test('authenticated renders ${name}/index', async ({ client }) => {\n` +
        `    const user = await UserFactory.create()\n\n` +
        `    const response = await client.get('/${name}').loginAs(user).withInertia().redirects(0)\n\n` +
        `    response.assertStatus(200)\n` +
        `    response.assertInertiaComponent('${name}/index')\n` +
        `  })\n})\n`
    )

    // ---- always-on wiring ---------------------------------------------------
    this.wireRoutes()
    if (this.events) this.wirePreloads()

    // ---- optional: database -------------------------------------------------
    if (this.db) {
      this.make('database/migrations/.gitkeep', '')
      this.wireDatabasePath()
    }

    // ---- optional: events ---------------------------------------------------
    if (this.events) {
      this.make(
        'types/events.ts',
        `declare module '@adonisjs/core/types' {\n` +
          `  interface EventsList {\n` +
          `    // '${name}:created': ${pascal}CreatedEvent\n` +
          `  }\n}\n\nexport {}\n`
      )
      this.make(
        'start/events.ts',
        `// Bind each domain event to a listener class that only schedules a\n` +
          `// durable workflow (see the actions-events skill), e.g.:\n` +
          `//   import emitter from '@adonisjs/core/services/emitter'\n` +
          `//   import { listeners } from '#generated/listeners'\n` +
          `//   emitter.on('${name}:created', [listeners.${camel}.NotifyCreatedListener])\n\n` +
          `export {}\n`
      )
    }

    this.save()
    this.nextSteps()
  }

  /** Append the module's routes to `start/routes.ts`, which registers them in order. */
  private wireRoutes(): void {
    const path = this.app.makePath('start/routes.ts')
    const before = readFileSync(path, 'utf8')
    const route = `#${this.name}/routes`
    if (before.includes(route)) throw new Error(`Route already registered: ${route}`)
    const lines = before.trimEnd().split('\n')
    const last = lines.findLastIndex((line) => line.startsWith('await import('))
    if (last === -1) throw new Error('Cannot locate module routes in start/routes.ts')
    lines.splice(last + 1, 0, `await import('${route}')`)
    this.configs.set(path, { before, after: `${lines.join('\n')}\n` })
  }

  /** Inject the events preload into the preloads array specifically (not commands/providers). */
  private wirePreloads(): void {
    const path = this.app.makePath('adonisrc.ts')
    const src = readFileSync(path, 'utf-8')
    if (src.includes(`#${this.name}/start/events`)) {
      throw new Error('Events already registered in adonisrc.ts')
    }
    const block = `\n\n    //${this.name}\n    () => import('#${this.name}/start/events'),`

    // Match `preloads: [ ...entries... \n  ],` and append before the closing `]`.
    const updated = src.replace(
      /(preloads:\s*\[)([\s\S]*?)(\n {2}\],)/,
      (_match, open, body, close) => `${open}${body}${block}${close}`
    )
    if (updated === src) {
      throw new Error('Cannot locate preloads in adonisrc.ts')
    }
    this.configs.set(path, { before: src, after: updated })
  }

  private wireDatabasePath(): void {
    const path = this.app.makePath('config/database.ts')
    const src = readFileSync(path, 'utf-8')
    const needle = `app/${this.name}/database/migrations`
    if (src.includes(needle)) {
      throw new Error('Migration path already registered in config/database.ts')
    }
    const updated = src.replace(
      /(migrations:\s*\{[^}]*paths:\s*\[)([^\]]*)(\])/,
      (_match, pre, list, post) =>
        `${pre}${list.trimEnd().replace(/,$/, '')},\n          '${needle}',\n        ${post}`
    )
    if (updated === src) {
      throw new Error('Cannot locate migration paths in config/database.ts')
    }
    this.configs.set(path, { before: src, after: updated })
  }

  private nextSteps(): void {
    this.logger.log('')
    this.logger.info(`Module app/${this.name}/ created and wired.`)
    this.logger.info('Next: run `pnpm ace codegen` to regenerate route/page types,')
    this.logger.info('then `pnpm typecheck`.')
    if (this.db)
      this.logger.info(
        'DB: add migrations under database/migrations, review `pnpm ace migration:status`, then `pnpm ace migration:run`.'
      )
  }
}
