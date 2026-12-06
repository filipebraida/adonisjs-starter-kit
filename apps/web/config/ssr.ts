/**
 * Pages rendered on the server: the public ones, where first paint and
 * crawlers matter, and the pages of the authenticated layout a user lands on
 * (the dashboard, the notifications page, the help), whose bell
 * and list come from the server (no request, no jump on the first paint). A page name matches by prefix, so an admin page living in
 * the auth module (`auth/roles/*`) stays client-rendered like the rest of the
 * admin area.
 */
export const SSR_ROUTES = [
  'marketing',
  'auth/sign_in',
  'auth/sign_up',
  'auth/forgot_password',
  'auth/reset_password',
  'notifications',
  'analytics/dashboard',
  'help',
]

export const isSSREnableForPage = (page: string) =>
  SSR_ROUTES.some((prefix) => page.startsWith(prefix))
