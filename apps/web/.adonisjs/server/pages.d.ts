import '@adonisjs/inertia/types'

import type React from 'react'
import type { Prettify } from '@adonisjs/core/types/common'

type ExtractProps<T> =
  T extends React.FC<infer Props>
    ? Prettify<Omit<Props, 'children'>>
    : T extends React.Component<infer Props>
      ? Prettify<Omit<Props, 'children'>>
      : never

declare module '@adonisjs/inertia/types' {
  export interface InertiaPages {
    'analytics/dashboard': ExtractProps<(typeof import('../../app/analytics/ui/pages/dashboard.tsx'))['default']>
    'auth/forgot_password': ExtractProps<(typeof import('../../app/auth/ui/pages/forgot_password.tsx'))['default']>
    'auth/link_identity': ExtractProps<(typeof import('../../app/auth/ui/pages/link_identity.tsx'))['default']>
    'auth/reset_password': ExtractProps<(typeof import('../../app/auth/ui/pages/reset_password.tsx'))['default']>
    'auth/roles/create': ExtractProps<(typeof import('../../app/auth/ui/pages/roles/create.tsx'))['default']>
    'auth/roles/index': ExtractProps<(typeof import('../../app/auth/ui/pages/roles/index.tsx'))['default']>
    'auth/sign_in': ExtractProps<(typeof import('../../app/auth/ui/pages/sign_in.tsx'))['default']>
    'auth/sign_up': ExtractProps<(typeof import('../../app/auth/ui/pages/sign_up.tsx'))['default']>
    'core/errors/not_found': ExtractProps<(typeof import('../../app/core/ui/pages/errors/not_found.tsx'))['default']>
    'core/errors/server_error': ExtractProps<(typeof import('../../app/core/ui/pages/errors/server_error.tsx'))['default']>
    'core/more': ExtractProps<(typeof import('../../app/core/ui/pages/more.tsx'))['default']>
    'help/help/index': ExtractProps<(typeof import('../../app/help/ui/pages/help/index.tsx'))['default']>
    'help/help/show': ExtractProps<(typeof import('../../app/help/ui/pages/help/show.tsx'))['default']>
    'marketing/show': ExtractProps<(typeof import('../../app/marketing/ui/pages/show.tsx'))['default']>
    'notifications/index': ExtractProps<(typeof import('../../app/notifications/ui/pages/index.tsx'))['default']>
    'users/activity': ExtractProps<(typeof import('../../app/users/ui/pages/activity.tsx'))['default']>
    'users/create': ExtractProps<(typeof import('../../app/users/ui/pages/create.tsx'))['default']>
    'users/edit': ExtractProps<(typeof import('../../app/users/ui/pages/edit.tsx'))['default']>
    'users/index': ExtractProps<(typeof import('../../app/users/ui/pages/index.tsx'))['default']>
    'users/invite': ExtractProps<(typeof import('../../app/users/ui/pages/invite.tsx'))['default']>
    'users/settings': ExtractProps<(typeof import('../../app/users/ui/pages/settings.tsx'))['default']>
  }
}
