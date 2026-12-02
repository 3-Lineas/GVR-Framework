import { type GrvAppInstance, type GrvConfig, MemorySessionDriver, createApp } from '@grv/core'

export const GRV_TESTING_VERSION = '0.0.1'

export class TestResponse {
  readonly raw: Response

  constructor(raw: Response) {
    this.raw = raw
  }

  get status(): number {
    return this.raw.status
  }

  assertStatus(expected: number): this {
    if (this.raw.status !== expected) {
      throw new Error(`Expected HTTP status ${expected}, got ${this.raw.status}`)
    }
    return this
  }

  assertOk(): this {
    return this.assertStatus(200)
  }

  assertRedirect(location?: string): this {
    if (this.raw.status < 300 || this.raw.status >= 400) {
      throw new Error(`Expected redirect status (3xx), got ${this.raw.status}`)
    }
    if (location && this.raw.headers.get('location') !== location) {
      throw new Error(
        `Expected redirect to "${location}", got "${this.raw.headers.get('location')}"`,
      )
    }
    return this
  }

  async json<T = unknown>(): Promise<T> {
    return (await this.raw.json()) as T
  }

  async text(): Promise<string> {
    return await this.raw.text()
  }
}

export class TestApp {
  readonly app: GrvAppInstance
  private readonly cookies = new Map<string, string>()

  constructor(app: GrvAppInstance) {
    this.app = app
  }

  private captureCookies(res: Response): void {
    const setCookies = res.headers.getSetCookie?.() ?? []
    for (const line of setCookies) {
      const first = line.split(';')[0]
      if (!first) continue
      const idx = first.indexOf('=')
      if (idx === -1) continue
      const name = first.slice(0, idx).trim()
      const val = first.slice(idx + 1).trim()
      if (name) this.cookies.set(name, val)
    }
  }

  private cookieHeader(): string {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  async request(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<TestResponse> {
    const headers = new Headers(extraHeaders)
    const cookie = this.cookieHeader()
    if (cookie) headers.set('Cookie', cookie)

    const xsrf = this.cookies.get('XSRF-TOKEN')
    if (
      xsrf &&
      !headers.has('X-XSRF-TOKEN') &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
    ) {
      headers.set('X-XSRF-TOKEN', decodeURIComponent(xsrf))
    }

    let payload: BodyInit | undefined
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json')
      payload = JSON.stringify(body)
    }

    const res = await this.app.fetch(
      new Request(`http://localhost${path}`, { method, headers, body: payload }),
    )
    this.captureCookies(res)
    return new TestResponse(res)
  }

  get(path: string, headers?: Record<string, string>) {
    return this.request('GET', path, undefined, headers)
  }

  post(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('POST', path, body, headers)
  }

  put(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('PUT', path, body, headers)
  }

  delete(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request('DELETE', path, body, headers)
  }
}

export function setupTestApp(config: GrvConfig = { name: 'test-app', env: 'test' }): TestApp {
  const sessionDriver = new MemorySessionDriver()
  const app = createApp(config, {
    drivers: {
      session: sessionDriver,
    },
  })
  return new TestApp(app)
}
