import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'durable_dashboard.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.assets': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'durable_dashboard.runs.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.values': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.fans': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'group': ParamValue} }
    'durable_dashboard.runs.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.retry_with_input': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.redispatch': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.republish_lifecycle': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.cancel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.workflows.lifecycle': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'durable_dashboard.runs.continue': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.signal': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.runs.task_complete': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.runs.task_fail': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.runs.event': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'key': ParamValue} }
    'durable_dashboard.webhooks.deliver': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'durable_dashboard.metrics': { paramsTuple?: []; params?: {} }
    'durable_dashboard.schedules.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.openapi': { paramsTuple?: []; params?: {} }
    'durable_dashboard.schedules.action': { paramsTuple: [ParamValue,ParamValue]; params: {'key': ParamValue,'action': ParamValue} }
    'durable_dashboard.bulk': { paramsTuple: [ParamValue]; params: {'action': ParamValue} }
    'durable_dashboard.apps': { paramsTuple?: []; params?: {} }
    'durable_dashboard.tenants': { paramsTuple?: []; params?: {} }
    'durable_dashboard.tenants.select': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.consoles': { paramsTuple?: []; params?: {} }
    'durable_dashboard.consoles.search': { paramsTuple?: []; params?: {} }
    'durable_dashboard.health': { paramsTuple?: []; params?: {} }
    'durable_dashboard.workers': { paramsTuple?: []; params?: {} }
    'durable_dashboard.topology': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.stream': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.compat': { paramsTuple?: []; params?: {} }
    'health.live': { paramsTuple?: []; params?: {} }
    'health.ready': { paramsTuple?: []; params?: {} }
    'more': { paramsTuple?: []; params?: {} }
    'marketing.show': { paramsTuple?: []; params?: {} }
    'auth.sign_in.show': { paramsTuple?: []; params?: {} }
    'auth.sign_in.handle': { paramsTuple?: []; params?: {} }
    'auth.sign_out.handle': { paramsTuple?: []; params?: {} }
    'auth.sign_up.show': { paramsTuple?: []; params?: {} }
    'auth.sign_up.handle': { paramsTuple?: []; params?: {} }
    'auth.forgot_password.show': { paramsTuple?: []; params?: {} }
    'auth.forgot_password.handle': { paramsTuple?: []; params?: {} }
    'auth.reset_password.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'auth.reset_password.handle': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'social.create': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.link.show': { paramsTuple?: []; params?: {} }
    'social.link.handle': { paramsTuple?: []; params?: {} }
    'social.link.mail.handle': { paramsTuple?: []; params?: {} }
    'social.link.mail.show': { paramsTuple: [ParamValue]; params: {'nonce': ParamValue} }
    'locale.switch': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'roles.index': { paramsTuple?: []; params?: {} }
    'roles.create': { paramsTuple?: []; params?: {} }
    'roles.store': { paramsTuple?: []; params?: {} }
    'roles.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'roles.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.invite.show': { paramsTuple?: []; params?: {} }
    'users.invite.handle': { paramsTuple?: []; params?: {} }
    'users.impersonate.handle': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.impersonate.stop': { paramsTuple?: []; params?: {} }
    'users.activity': { paramsTuple?: []; params?: {} }
    'users.index': { paramsTuple?: []; params?: {} }
    'users.create': { paramsTuple?: []; params?: {} }
    'users.store': { paramsTuple?: []; params?: {} }
    'users.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'profile.update': { paramsTuple?: []; params?: {} }
    'password.update': { paramsTuple?: []; params?: {} }
    'identities.store': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'identities.destroy': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tokens.store': { paramsTuple?: []; params?: {} }
    'dashboard.show': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'inbox.index': { paramsTuple?: []; params?: {} }
    'inbox.counts': { paramsTuple?: []; params?: {} }
    'inbox.read_all': { paramsTuple?: []; params?: {} }
    'inbox.seen_all': { paramsTuple?: []; params?: {} }
    'inbox.seen_items': { paramsTuple?: []; params?: {} }
    'inbox.archive_all': { paramsTuple?: []; params?: {} }
    'inbox.batch': { paramsTuple?: []; params?: {} }
    'inbox.mutes': { paramsTuple?: []; params?: {} }
    'inbox.unmute_group': { paramsTuple?: []; params?: {} }
    'inbox.preferences': { paramsTuple?: []; params?: {} }
    'inbox.update_preferences': { paramsTuple?: []; params?: {} }
    'inbox.pause': { paramsTuple?: []; params?: {} }
    'inbox.resume': { paramsTuple?: []; params?: {} }
    'inbox.push.subscribe': { paramsTuple?: []; params?: {} }
    'inbox.push.unsubscribe': { paramsTuple?: []; params?: {} }
    'inbox.push.release': { paramsTuple?: []; params?: {} }
    'inbox.push.devices': { paramsTuple?: []; params?: {} }
    'inbox.push.remove_device': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.open': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.read': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unread': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.archive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unarchive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.delete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.complete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.snooze': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unsnooze': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.mute': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unmute': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.push.worker': { paramsTuple?: []; params?: {} }
    'event_stream': { paramsTuple?: []; params?: {} }
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'help.index': { paramsTuple?: []; params?: {} }
    'help.space': { paramsTuple: [ParamValue]; params: {'space': ParamValue} }
    'help.image': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'file': ParamValue} }
    'help.show': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
    'help.content': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
  }
  GET: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'durable_dashboard.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.assets': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'durable_dashboard.runs.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.values': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.fans': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'group': ParamValue} }
    'durable_dashboard.workflows.lifecycle': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'durable_dashboard.runs.event': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'key': ParamValue} }
    'durable_dashboard.metrics': { paramsTuple?: []; params?: {} }
    'durable_dashboard.schedules.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.openapi': { paramsTuple?: []; params?: {} }
    'durable_dashboard.apps': { paramsTuple?: []; params?: {} }
    'durable_dashboard.tenants': { paramsTuple?: []; params?: {} }
    'durable_dashboard.consoles': { paramsTuple?: []; params?: {} }
    'durable_dashboard.consoles.search': { paramsTuple?: []; params?: {} }
    'durable_dashboard.health': { paramsTuple?: []; params?: {} }
    'durable_dashboard.workers': { paramsTuple?: []; params?: {} }
    'durable_dashboard.topology': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.stream': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.compat': { paramsTuple?: []; params?: {} }
    'health.live': { paramsTuple?: []; params?: {} }
    'health.ready': { paramsTuple?: []; params?: {} }
    'more': { paramsTuple?: []; params?: {} }
    'marketing.show': { paramsTuple?: []; params?: {} }
    'auth.sign_in.show': { paramsTuple?: []; params?: {} }
    'auth.sign_up.show': { paramsTuple?: []; params?: {} }
    'auth.forgot_password.show': { paramsTuple?: []; params?: {} }
    'auth.reset_password.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'social.create': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.link.show': { paramsTuple?: []; params?: {} }
    'social.link.mail.show': { paramsTuple: [ParamValue]; params: {'nonce': ParamValue} }
    'roles.index': { paramsTuple?: []; params?: {} }
    'roles.create': { paramsTuple?: []; params?: {} }
    'users.invite.show': { paramsTuple?: []; params?: {} }
    'users.activity': { paramsTuple?: []; params?: {} }
    'users.index': { paramsTuple?: []; params?: {} }
    'users.create': { paramsTuple?: []; params?: {} }
    'users.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'dashboard.show': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'inbox.index': { paramsTuple?: []; params?: {} }
    'inbox.counts': { paramsTuple?: []; params?: {} }
    'inbox.mutes': { paramsTuple?: []; params?: {} }
    'inbox.preferences': { paramsTuple?: []; params?: {} }
    'inbox.push.devices': { paramsTuple?: []; params?: {} }
    'inbox.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.open': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.push.worker': { paramsTuple?: []; params?: {} }
    'event_stream': { paramsTuple?: []; params?: {} }
    'help.index': { paramsTuple?: []; params?: {} }
    'help.space': { paramsTuple: [ParamValue]; params: {'space': ParamValue} }
    'help.image': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'file': ParamValue} }
    'help.show': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
    'help.content': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
  }
  HEAD: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'durable_dashboard.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.assets': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'durable_dashboard.runs.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.values': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.fans': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'group': ParamValue} }
    'durable_dashboard.workflows.lifecycle': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'durable_dashboard.runs.event': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'key': ParamValue} }
    'durable_dashboard.metrics': { paramsTuple?: []; params?: {} }
    'durable_dashboard.schedules.index': { paramsTuple?: []; params?: {} }
    'durable_dashboard.openapi': { paramsTuple?: []; params?: {} }
    'durable_dashboard.apps': { paramsTuple?: []; params?: {} }
    'durable_dashboard.tenants': { paramsTuple?: []; params?: {} }
    'durable_dashboard.consoles': { paramsTuple?: []; params?: {} }
    'durable_dashboard.consoles.search': { paramsTuple?: []; params?: {} }
    'durable_dashboard.health': { paramsTuple?: []; params?: {} }
    'durable_dashboard.workers': { paramsTuple?: []; params?: {} }
    'durable_dashboard.topology': { paramsTuple?: []; params?: {} }
    'durable_dashboard.runs.stream': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.compat': { paramsTuple?: []; params?: {} }
    'health.live': { paramsTuple?: []; params?: {} }
    'health.ready': { paramsTuple?: []; params?: {} }
    'more': { paramsTuple?: []; params?: {} }
    'marketing.show': { paramsTuple?: []; params?: {} }
    'auth.sign_in.show': { paramsTuple?: []; params?: {} }
    'auth.sign_up.show': { paramsTuple?: []; params?: {} }
    'auth.forgot_password.show': { paramsTuple?: []; params?: {} }
    'auth.reset_password.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'social.create': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social.link.show': { paramsTuple?: []; params?: {} }
    'social.link.mail.show': { paramsTuple: [ParamValue]; params: {'nonce': ParamValue} }
    'roles.index': { paramsTuple?: []; params?: {} }
    'roles.create': { paramsTuple?: []; params?: {} }
    'users.invite.show': { paramsTuple?: []; params?: {} }
    'users.activity': { paramsTuple?: []; params?: {} }
    'users.index': { paramsTuple?: []; params?: {} }
    'users.create': { paramsTuple?: []; params?: {} }
    'users.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'dashboard.show': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'inbox.index': { paramsTuple?: []; params?: {} }
    'inbox.counts': { paramsTuple?: []; params?: {} }
    'inbox.mutes': { paramsTuple?: []; params?: {} }
    'inbox.preferences': { paramsTuple?: []; params?: {} }
    'inbox.push.devices': { paramsTuple?: []; params?: {} }
    'inbox.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.open': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.push.worker': { paramsTuple?: []; params?: {} }
    'event_stream': { paramsTuple?: []; params?: {} }
    'help.index': { paramsTuple?: []; params?: {} }
    'help.space': { paramsTuple: [ParamValue]; params: {'space': ParamValue} }
    'help.image': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'file': ParamValue} }
    'help.show': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
    'help.content': { paramsTuple: [ParamValue,ParamValue]; params: {'space': ParamValue,'article': ParamValue} }
  }
  POST: {
    'durable_dashboard.runs.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.retry_with_input': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.redispatch': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.republish_lifecycle': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.cancel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.continue': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.signal': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'durable_dashboard.runs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.runs.task_complete': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.runs.task_fail': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'name': ParamValue} }
    'durable_dashboard.webhooks.deliver': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'durable_dashboard.schedules.action': { paramsTuple: [ParamValue,ParamValue]; params: {'key': ParamValue,'action': ParamValue} }
    'durable_dashboard.bulk': { paramsTuple: [ParamValue]; params: {'action': ParamValue} }
    'durable_dashboard.tenants.select': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'auth.sign_in.handle': { paramsTuple?: []; params?: {} }
    'auth.sign_out.handle': { paramsTuple?: []; params?: {} }
    'auth.sign_up.handle': { paramsTuple?: []; params?: {} }
    'auth.forgot_password.handle': { paramsTuple?: []; params?: {} }
    'auth.reset_password.handle': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'social.link.handle': { paramsTuple?: []; params?: {} }
    'social.link.mail.handle': { paramsTuple?: []; params?: {} }
    'locale.switch': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'roles.store': { paramsTuple?: []; params?: {} }
    'users.invite.handle': { paramsTuple?: []; params?: {} }
    'users.impersonate.handle': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.store': { paramsTuple?: []; params?: {} }
    'identities.store': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'tokens.store': { paramsTuple?: []; params?: {} }
    'inbox.read_all': { paramsTuple?: []; params?: {} }
    'inbox.seen_all': { paramsTuple?: []; params?: {} }
    'inbox.seen_items': { paramsTuple?: []; params?: {} }
    'inbox.archive_all': { paramsTuple?: []; params?: {} }
    'inbox.batch': { paramsTuple?: []; params?: {} }
    'inbox.update_preferences': { paramsTuple?: []; params?: {} }
    'inbox.pause': { paramsTuple?: []; params?: {} }
    'inbox.resume': { paramsTuple?: []; params?: {} }
    'inbox.push.subscribe': { paramsTuple?: []; params?: {} }
    'inbox.push.unsubscribe': { paramsTuple?: []; params?: {} }
    'inbox.push.release': { paramsTuple?: []; params?: {} }
    'inbox.read': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unread': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.archive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unarchive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.delete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.complete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.snooze': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unsnooze': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.mute': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unmute': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
  }
  PUT: {
    'roles.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'profile.update': { paramsTuple?: []; params?: {} }
    'password.update': { paramsTuple?: []; params?: {} }
  }
  PATCH: {
    'roles.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'roles.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'users.impersonate.stop': { paramsTuple?: []; params?: {} }
    'users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'identities.destroy': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inbox.unmute_group': { paramsTuple?: []; params?: {} }
    'inbox.push.remove_device': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}