import emitter from '@adonisjs/core/services/emitter'
import { listeners } from '#generated/listeners'

emitter.on('user:access_changed', [listeners.auth.SendSecurityNoticeListener])
