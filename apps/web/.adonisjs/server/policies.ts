export const policies = {
  AnalyticsDashboardPolicy: () => import('#app/analytics/policies/dashboard_policy'),
  AuthRolePolicy: () => import('#app/auth/policies/role_policy'),
  CoreMorePolicy: () => import('#app/core/policies/more_policy'),
  HelpPolicy: () => import('#app/help/policies/help_policy'),
  NotificationPolicy: () => import('#app/notifications/policies/notification_policy'),
  UsersImpersonatePolicy: () => import('#app/users/policies/impersonate_policy'),
  UsersTokenPolicy: () => import('#app/users/policies/token_policy'),
  UserPolicy: () => import('#app/users/policies/user_policy'),
}

