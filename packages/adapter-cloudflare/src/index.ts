import type { GrvAdapter, GrvAppInstance } from '@grv/core'

export interface CloudflareAdapterOptions {
  d1?: { binding: string }
  kv?: { binding: string }
  r2?: { binding: string }
  queues?: { binding: string }
}

export function cloudflare(_options: CloudflareAdapterOptions = {}): GrvAdapter {
  return {
    name: 'cloudflare',
    resolveDrivers() {
      return {}
    },
    createEntrypoint(app: GrvAppInstance) {
      return {
        fetch(
          request: Request,
          env: Record<string, unknown>,
          ctx: { waitUntil: (p: Promise<unknown>) => void },
        ) {
          return app.fetch(request, { env, waitUntil: (p) => ctx.waitUntil(p) })
        },
        queue(
          batch: { messages: unknown[] },
          env: Record<string, unknown>,
          ctx: { waitUntil: (p: Promise<unknown>) => void },
        ) {
          return app.handleQueue(batch.messages, { env, waitUntil: (p) => ctx.waitUntil(p) })
        },
        scheduled(
          event: { cron: string },
          env: Record<string, unknown>,
          ctx: { waitUntil: (p: Promise<unknown>) => void },
        ) {
          return app.handleSchedule(event.cron, { env, waitUntil: (p) => ctx.waitUntil(p) })
        },
      }
    },
  }
}
