import 'i18next'

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: {
      translation: {
        analytics: typeof import('../../app/analytics/resources/lang/en/analytics.json')
        auth: typeof import('../../app/auth/resources/lang/en/auth.json')
        errors: typeof import('../../app/auth/resources/lang/en/errors.json')
        core: typeof import('../../app/core/resources/lang/en/core.json')
        help: typeof import('../../app/help/resources/lang/en/help.json')
        marketing: typeof import('../../app/marketing/resources/lang/en/marketing.json')
        inbox: typeof import('../../app/notifications/resources/lang/en/inbox.json')
        notifications: typeof import('../../app/notifications/resources/lang/en/notifications.json')
        users: typeof import('../../app/users/resources/lang/en/users.json')
        validator: typeof import('../../app/users/resources/lang/en/validator.json')
      }
    }
  }
}
