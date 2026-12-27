export const CAPABILITIES_AUTH = {
  usersManageRoles: 'users.manage_roles',
  usersImpersonate: 'users.impersonate',
  workflowsView: 'workflows.view',
} as const

export type CapabilityAuth = (typeof CAPABILITIES_AUTH)[keyof typeof CAPABILITIES_AUTH]
