import { beforeEach, describe, expect, expectTypeOf, it } from 'vitest'
import {
  Action,
  type GrvRequest,
  Handler,
  type InferSchema,
  Middleware,
  type Next,
  Pipeline,
  RequestContext,
  Route,
  Session,
  abort,
  col,
  createApp,
  defineConfig,
  redirect,
  response,
  validateSchema,
} from '../src/index.js'

describe('@grv/core Fase 1', () => {
  beforeEach(() => {
    Route.clear()
  })

  it('isolates RequestContext across 50 concurrent requests', async () => {
    Route.get('/whoami', (req) => {
      const r = req as GrvRequest
      return response.json({
        requestId: RequestContext.get().requestId,
        tag: r.query('tag'),
      })
    })

    const app = createApp(defineConfig({ name: 'concurrency-test' }))

    const results = await Promise.all(
      Array.from({ length: 50 }, async (_, i) => {
        const res = await app.fetch(
          new Request(`http://localhost/whoami?tag=req-${i}`, {
            headers: { 'x-request-id': `id-${i}` },
          }),
        )
        return (await res.json()) as { requestId: string; tag: string }
      }),
    )

    results.forEach((data, i) => {
      expect(data.requestId).toBe(`id-${i}`)
      expect(data.tag).toBe(`req-${i}`)
    })
  })

  it('validates schemas and infers types with col', () => {
    const userSchema = {
      id: col.id(),
      email: col.string().trim().email(),
      role: col.enum(['admin', 'operator']),
      bio: col.string().optional(),
    }

    type UserInput = InferSchema<typeof userSchema>
    expectTypeOf<UserInput>().toEqualTypeOf<{
      id: number
      email: string
      role: 'admin' | 'operator'
      bio: string | undefined
    }>()

    const ok = validateSchema(userSchema, {
      id: '42',
      email: '  ana@ejemplo.com ',
      role: 'admin',
    })
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.data.id).toBe(42)
      expect(ok.data.email).toBe('ana@ejemplo.com')
    }

    const bad = validateSchema(userSchema, {
      id: -1,
      email: 'not-an-email',
      role: 'guest',
    })
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.errors.id).toBeDefined()
      expect(bad.errors.email).toBeDefined()
      expect(bad.errors.role).toBeDefined()
    }
  })

  it('runs Action and Pipeline with short-circuit on abort', async () => {
    class DoubleAction extends Action<number, number> {
      execute(n: number) {
        return n * 2
      }
    }

    class GuardAction extends Action<number, number> {
      execute(n: number) {
        if (n > 10) abort(400, 'Too large')
        return n + 1
      }
    }

    expect(await DoubleAction.run(4)).toBe(8)

    const result = await Pipeline.send(3)
      .through([DoubleAction, GuardAction])
      .then((v) => v * 10)
    expect(result).toBe(70)

    await expect(
      Pipeline.send(6).through([DoubleAction, GuardAction]).thenReturn(),
    ).rejects.toThrow('Too large')
  })

  it('enforces 1 Route = 1 Handler and supports nested groups', () => {
    class ShowOrderHandler extends Handler {
      handle() {
        return response.json({ ok: true })
      }
    }

    Route.prefix('/admin')
      .name('admin.')
      .group(() => {
        Route.get('/orders/:order', ShowOrderHandler).name('orders.show')
      })

    expect(Route.url('admin.orders.show', { order: 99 })).toBe('/admin/orders/99')
    expect(() => Route.get('/duplicate', ShowOrderHandler)).toThrow('1 Route = 1 Handler')
  })

  it('supports parameterized middlewares, Session flash, and CSRF protection', async () => {
    class TenantMiddleware extends Middleware {
      async handle(_req: unknown, next: Next, plan?: string) {
        const res = await next()
        res.headers.set('x-plan', plan ?? 'free')
        return res
      }
    }

    Route.get('/csrf-init', () => response.json({ ok: true })).name('init')
    Route.post('/orders', async (req) => {
      const r = req as GrvRequest
      const data = await r.validate({ total: col.number().min(1) })
      Session.flash('success', 'Orden creada')
      return redirect.to(`/orders/${data.total}`)
    }).middleware('tenant:pro')

    Route.post('/webhooks/stripe', () => response.json({ received: true }))

    const app = createApp(
      defineConfig({
        name: 'web-test',
        csrf: { except: ['/webhooks/*'] },
        middlewares: { aliases: { tenant: TenantMiddleware } },
      }),
    )

    // 1. POST without CSRF fails with 419
    const noCsrf = await app.fetch(new Request('http://localhost/orders', { method: 'POST' }))
    expect(noCsrf.status).toBe(419)

    // 2. Webhook in except list bypasses CSRF
    const webhook = await app.fetch(
      new Request('http://localhost/webhooks/stripe', { method: 'POST' }),
    )
    expect(webhook.status).toBe(200)

    // 3. GET initializes session & XSRF-TOKEN, then POST succeeds with middleware header
    const initRes = await app.fetch(new Request('http://localhost/csrf-init'))
    const cookies = initRes.headers.getSetCookie()
    const sessionCookie = cookies.find((c) => c.startsWith('grv_session='))?.split(';')[0] ?? ''
    const xsrfCookie = cookies.find((c) => c.startsWith('XSRF-TOKEN='))?.split(';')[0] ?? ''
    const xsrfToken = decodeURIComponent(xsrfCookie.split('=')[1] ?? '')

    const okRes = await app.fetch(
      new Request('http://localhost/orders', {
        method: 'POST',
        headers: {
          Cookie: `${sessionCookie}; ${xsrfCookie}`,
          'X-XSRF-TOKEN': xsrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ total: 500 }),
      }),
    )

    expect(okRes.status).toBe(303)
    expect(okRes.headers.get('location')).toBe('/orders/500')
    expect(okRes.headers.get('x-plan')).toBe('pro')
  })
})
