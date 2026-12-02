import { AsyncLocalStorage } from 'node:async_hooks'

export interface DriverMap {
  [key: string]: unknown
}

export interface RequestContextStore {
  readonly requestId: string
  readonly env: Record<string, unknown>
  readonly drivers: DriverMap
  readonly waitUntil: (promise: Promise<unknown>) => void
  readonly state: Map<string, unknown>
  route?: {
    name?: string
    pattern: string
    method: string
    group: 'web' | 'api'
  }
}

const storage = new AsyncLocalStorage<RequestContextStore>()

export const RequestContext = {
  run<T>(
    options: {
      requestId?: string
      env?: Record<string, unknown>
      drivers?: DriverMap
      waitUntil?: (promise: Promise<unknown>) => void
    },
    fn: () => T,
  ): T {
    const store: RequestContextStore = {
      requestId: options.requestId ?? crypto.randomUUID(),
      env: options.env ?? {},
      drivers: options.drivers ?? {},
      waitUntil: options.waitUntil ?? ((p) => void p.catch(() => {})),
      state: new Map<string, unknown>(),
    }
    return storage.run(store, fn)
  },

  get(): RequestContextStore {
    const store = storage.getStore()
    if (!store) {
      throw new Error(
        'RequestContext is not active. Ensure code is running inside createApp() or RequestContext.run().',
      )
    }
    return store
  },

  tryGet(): RequestContextStore | undefined {
    return storage.getStore()
  },

  getDriver<T>(name: string): T | undefined {
    return storage.getStore()?.drivers[name] as T | undefined
  },

  setState<T>(key: string, value: T): void {
    RequestContext.get().state.set(key, value)
  },

  getState<T>(key: string): T | undefined {
    return RequestContext.get().state.get(key) as T | undefined
  },
}
