import emitter from '@adonisjs/core/services/emitter'
import { listeners } from '#generated/listeners'

emitter.on('user:registered', [listeners.users.SendWelcomeListener])
emitter.on('user:registered', [listeners.users.NotifyMemberInvitedListener])
