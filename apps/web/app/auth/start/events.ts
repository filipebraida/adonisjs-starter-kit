import emitter from '@adonisjs/core/services/emitter'
import { listeners } from '#generated/listeners'

emitter.on('auth:forgot_password', [listeners.auth.SendPasswordResetListener])
