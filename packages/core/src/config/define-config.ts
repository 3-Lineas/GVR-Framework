import type { DriverMap } from '../context/request-context.js'

export interface RuntimeContext {
  env?: Record<string, unknown>
  waitUntil?: (promise: Promise<unknown>) => void
}

export interface GrvAppInstance {
  readonly config: GrvConfig
  fetch(request: Request, runtimeCtx?: RuntimeContext): Promise<Response>
  handleQueue(messages: unknown[], runtimeCtx?: RuntimeContext): Promise<void>
  handleSchedule(cron: string, runtimeCtx?: RuntimeContext): Promise<void>
}

export interface GrvAdapter {
  readonly name: string
  resolveDrivers?(runtimeEnv: Record<string, unknown>): DriverMap
  createEntrypoint?(app: GrvAppInstance): unknown
}

export interface GrvConfig {
  name: string
  env?: 'development' | 'production' | 'test'
  appKey?: string
  adapter?: GrvAdapter
  csrf?: {
    except?: string[]
  }
  middlewares?: {
    web?: unknown[]
    api?: unknown[]
    aliases?: Record<string, unknown>
  }
}

export function defineConfig(config: GrvConfig): GrvConfig {
  return config
}
