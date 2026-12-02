import { RequestContext } from '../context/request-context.js'

export interface SessionData {
  id: string
  data: Record<string, unknown>
  flash: Record<string, unknown>
  newFlash: Record<string, unknown>
  dirty: boolean
}

export interface SessionDriver {
  read(sessionId: string): Promise<Record<string, unknown> | null>
  write(sessionId: string, payload: Record<string, unknown>, ttlSeconds: number): Promise<void>
  destroy(sessionId: string): Promise<void>
}

export class MemorySessionDriver implements SessionDriver {
  private readonly store = new Map<
    string,
    { payload: Record<string, unknown>; expiresAt: number }
  >()

  async read(sessionId: string): Promise<Record<string, unknown> | null> {
    const entry = this.store.get(sessionId)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.store.delete(sessionId)
      return null
    }
    return structuredClone(entry.payload)
  }

  async write(
    sessionId: string,
    payload: Record<string, unknown>,
    ttlSeconds: number,
  ): Promise<void> {
    this.store.set(sessionId, {
      payload: structuredClone(payload),
      expiresAt: Date.now() + ttlSeconds * 1000,
    })
  }

  async destroy(sessionId: string): Promise<void> {
    this.store.delete(sessionId)
  }
}

const SESSION_STATE_KEY = 'grv.session'

function getSessionState(): SessionData {
  let state = RequestContext.getState<SessionData>(SESSION_STATE_KEY)
  if (!state) {
    state = {
      id: crypto.randomUUID(),
      data: {},
      flash: {},
      newFlash: {},
      dirty: false,
    }
    RequestContext.setState(SESSION_STATE_KEY, state)
  }
  return state
}

export const Session = {
  init(session: SessionData): void {
    RequestContext.setState(SESSION_STATE_KEY, session)
  },

  state(): SessionData {
    return getSessionState()
  },

  id(): string {
    return getSessionState().id
  },

  get<T = unknown>(key: string, defaultValue?: T): T | undefined {
    const s = getSessionState()
    if (key in s.flash) return s.flash[key] as T
    if (key in s.data) return s.data[key] as T
    return defaultValue
  },

  put(key: string, value: unknown): void {
    const s = getSessionState()
    s.data[key] = value
    s.dirty = true
  },

  has(key: string): boolean {
    const s = getSessionState()
    return key in s.flash || key in s.data
  },

  forget(key: string): void {
    const s = getSessionState()
    delete s.data[key]
    delete s.flash[key]
    s.dirty = true
  },

  flush(): void {
    const s = getSessionState()
    s.data = {}
    s.flash = {}
    s.newFlash = {}
    s.dirty = true
  },

  flash(key: string, value: unknown): void {
    const s = getSessionState()
    s.newFlash[key] = value
    s.dirty = true
  },

  regenerate(): string {
    const s = getSessionState()
    s.id = crypto.randomUUID()
    s.dirty = true
    return s.id
  },
}
