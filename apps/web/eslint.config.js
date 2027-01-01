import { configApp } from '@adonisjs/eslint-config'
import { adonis, ui } from '@filipebraida/eslint-config-adonis'
import dependencies from './module_dependencies.json' with { type: 'json' }

export default configApp(
  ...ui({ files: ['app/*/ui/**/*.{ts,tsx}'], registry: [], ui: '@workspace/ui/components' }),
  ...adonis({
    layout: 'modules',
    aliasesOnly: true,
    indexedListeners: true,
    auditedWrites: true,
    boundaries: {
      dependencies,
      layers: true,
      composition: [
        // Generated: a column may take its type from the module that owns the table.
        'app/core/database/schema.ts',
        'app/core/middleware/inertia_middleware.ts',
        'app/core/ui/app/navigation.ts',
        // Core's specs build fixtures with auth's factories.
        'app/core/tests/**',
        // Checks the capabilities the help cites against the registry of every module.
        'app/help/tests/unit/services/help_capabilities.spec.ts',
      ],
      // They compose the modules and nothing in one needs them back. The files
      // a module does read stay out: start/kernel.ts, config/auth.ts and the
      // navigation, which the shells render.
      entrypoints: [
        'app/core/middleware/inertia_middleware.ts',
        'app/core/ui/app/{app,ssr}.tsx',
        'config/capabilities.ts',
      ],
    },
  }),
  { linterOptions: { noInlineConfig: true } },
  {
    // Theme previews and brand marks must keep their colors across themes.
    name: 'Drawings and brand marks keep their own colors',
    files: ['app/core/ui/components/icons/theme_*.tsx', 'app/auth/ui/components/login_form.tsx'],
    rules: { 'shadcn/no-raw-colors': 'off' },
  }
)
