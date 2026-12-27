/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
  durableDashboard: {
    index: typeof routes['durable_dashboard.index']
    assets: typeof routes['durable_dashboard.assets']
    runs: {
      index: typeof routes['durable_dashboard.runs.index']
      values: typeof routes['durable_dashboard.runs.values']
      show: typeof routes['durable_dashboard.runs.show']
      fans: typeof routes['durable_dashboard.runs.fans']
      retry: typeof routes['durable_dashboard.runs.retry']
      retryWithInput: typeof routes['durable_dashboard.runs.retry_with_input']
      redispatch: typeof routes['durable_dashboard.runs.redispatch']
      republishLifecycle: typeof routes['durable_dashboard.runs.republish_lifecycle']
      cancel: typeof routes['durable_dashboard.runs.cancel']
      continue: typeof routes['durable_dashboard.runs.continue']
      signal: typeof routes['durable_dashboard.runs.signal']
      update: typeof routes['durable_dashboard.runs.update']
      taskComplete: typeof routes['durable_dashboard.runs.task_complete']
      taskFail: typeof routes['durable_dashboard.runs.task_fail']
      event: typeof routes['durable_dashboard.runs.event']
      stream: typeof routes['durable_dashboard.runs.stream']
    }
    workflows: {
      lifecycle: typeof routes['durable_dashboard.workflows.lifecycle']
    }
    webhooks: {
      deliver: typeof routes['durable_dashboard.webhooks.deliver']
    }
    metrics: typeof routes['durable_dashboard.metrics']
    schedules: {
      index: typeof routes['durable_dashboard.schedules.index']
      action: typeof routes['durable_dashboard.schedules.action']
    }
    openapi: typeof routes['durable_dashboard.openapi']
    bulk: typeof routes['durable_dashboard.bulk']
    apps: typeof routes['durable_dashboard.apps']
    tenants: typeof routes['durable_dashboard.tenants'] & {
      select: typeof routes['durable_dashboard.tenants.select']
    }
    consoles: typeof routes['durable_dashboard.consoles'] & {
      search: typeof routes['durable_dashboard.consoles.search']
    }
    health: typeof routes['durable_dashboard.health']
    workers: typeof routes['durable_dashboard.workers']
    topology: typeof routes['durable_dashboard.topology']
    compat: typeof routes['durable_dashboard.compat']
  }
  health: {
    live: typeof routes['health.live']
    ready: typeof routes['health.ready']
  }
  more: typeof routes['more']
  marketing: {
    show: typeof routes['marketing.show']
  }
  auth: {
    signIn: {
      show: typeof routes['auth.sign_in.show']
      handle: typeof routes['auth.sign_in.handle']
    }
    signOut: {
      handle: typeof routes['auth.sign_out.handle']
    }
    signUp: {
      show: typeof routes['auth.sign_up.show']
      handle: typeof routes['auth.sign_up.handle']
    }
    forgotPassword: {
      show: typeof routes['auth.forgot_password.show']
      handle: typeof routes['auth.forgot_password.handle']
    }
    resetPassword: {
      show: typeof routes['auth.reset_password.show']
      handle: typeof routes['auth.reset_password.handle']
    }
  }
  social: {
    create: typeof routes['social.create']
    callback: typeof routes['social.callback']
    link: {
      show: typeof routes['social.link.show']
      handle: typeof routes['social.link.handle']
      mail: {
        handle: typeof routes['social.link.mail.handle']
        show: typeof routes['social.link.mail.show']
      }
    }
  }
  locale: {
    switch: typeof routes['locale.switch']
  }
  roles: {
    index: typeof routes['roles.index']
    create: typeof routes['roles.create']
    store: typeof routes['roles.store']
    update: typeof routes['roles.update']
    destroy: typeof routes['roles.destroy']
  }
  users: {
    invite: {
      show: typeof routes['users.invite.show']
      handle: typeof routes['users.invite.handle']
    }
    impersonate: {
      handle: typeof routes['users.impersonate.handle']
      stop: typeof routes['users.impersonate.stop']
    }
    activity: typeof routes['users.activity']
    index: typeof routes['users.index']
    create: typeof routes['users.create']
    store: typeof routes['users.store']
    edit: typeof routes['users.edit']
    update: typeof routes['users.update']
    destroy: typeof routes['users.destroy']
  }
  settings: {
    index: typeof routes['settings.index']
  }
  profile: {
    update: typeof routes['profile.update']
  }
  password: {
    update: typeof routes['password.update']
  }
  identities: {
    store: typeof routes['identities.store']
    destroy: typeof routes['identities.destroy']
  }
  tokens: {
    destroy: typeof routes['tokens.destroy']
    store: typeof routes['tokens.store']
  }
  dashboard: {
    show: typeof routes['dashboard.show']
  }
  notifications: {
    index: typeof routes['notifications.index']
  }
  inbox: {
    index: typeof routes['inbox.index']
    counts: typeof routes['inbox.counts']
    readAll: typeof routes['inbox.read_all']
    seenAll: typeof routes['inbox.seen_all']
    seenItems: typeof routes['inbox.seen_items']
    archiveAll: typeof routes['inbox.archive_all']
    batch: typeof routes['inbox.batch']
    mutes: typeof routes['inbox.mutes']
    unmuteGroup: typeof routes['inbox.unmute_group']
    preferences: typeof routes['inbox.preferences']
    updatePreferences: typeof routes['inbox.update_preferences']
    pause: typeof routes['inbox.pause']
    resume: typeof routes['inbox.resume']
    push: {
      subscribe: typeof routes['inbox.push.subscribe']
      unsubscribe: typeof routes['inbox.push.unsubscribe']
      release: typeof routes['inbox.push.release']
      devices: typeof routes['inbox.push.devices']
      removeDevice: typeof routes['inbox.push.remove_device']
      worker: typeof routes['inbox.push.worker']
    }
    show: typeof routes['inbox.show']
    open: typeof routes['inbox.open']
    read: typeof routes['inbox.read']
    unread: typeof routes['inbox.unread']
    archive: typeof routes['inbox.archive']
    unarchive: typeof routes['inbox.unarchive']
    delete: typeof routes['inbox.delete']
    complete: typeof routes['inbox.complete']
    snooze: typeof routes['inbox.snooze']
    unsnooze: typeof routes['inbox.unsnooze']
    mute: typeof routes['inbox.mute']
    unmute: typeof routes['inbox.unmute']
  }
  eventStream: typeof routes['event_stream']
  subscribe: typeof routes['subscribe']
  unsubscribe: typeof routes['unsubscribe']
  help: {
    index: typeof routes['help.index']
    space: typeof routes['help.space']
    image: typeof routes['help.image']
    show: typeof routes['help.show']
    content: typeof routes['help.content']
  }
}
