import { configApp } from '@adonisjs/eslint-config'
import { adonis, ui } from '@filipebraida/eslint-config-adonis'
import dependencies from './module_dependencies.json' with { type: 'json' }

export default configApp(
  ...ui({ files: ['app/*/ui/**/*.{ts,tsx}'], registry: [], ui: '@workspace/ui/components' }),
  ...adonis({
    layout: 'modules',
    aliasesOnly: true,
    indexedListeners: true,
    boundaries: {
      dependencies,
      layers: true,
      composition: [
        'app/core/middleware/inertia_middleware.ts',
        'app/core/ui/app/navigation.ts',
        // Core's specs build fixtures with auth's factories.
        'app/core/tests/**',
      ],
    },
  }),
  { linterOptions: { noInlineConfig: true } },
  {
    // Theme previews and brand marks must keep their colors across themes.
    name: 'Drawings and brand marks keep their own colors',
    files: ['app/core/ui/components/icons/theme_*.tsx', 'app/auth/ui/components/login_form.tsx'],
    rules: { 'shadcn/no-raw-colors': 'off' },
  },
  {
    // The validated path saved by auth middleware has no route name.
    name: 'Sign-in returns to the saved URL',
    files: ['app/auth/controllers/sign_in_controller.ts'],
    rules: { 'adonis/redirect-by-route': 'off' },
  }
)
