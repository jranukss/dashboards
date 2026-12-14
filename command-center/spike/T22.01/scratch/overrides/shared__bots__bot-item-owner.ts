// T22.01 spike: bots are left out, so no message comes from a bot item and none has an owner.
import { z } from 'zod'

export const botItemOwnerSchema = z.never()
export const isBotItemMailSource = (): boolean => false
export const botItemMailOwner = (): null => null
export const normalizeBotItemOwner = (): undefined => undefined
export const readBotItemOwner = (): undefined => undefined
