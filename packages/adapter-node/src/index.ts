import type { GrvAdapter, GrvAppInstance } from '@grv/core'

export interface NodeAdapterOptions {
  port?: number
}

export function node(options: NodeAdapterOptions = {}): GrvAdapter {
  return {
    name: 'node',
    resolveDrivers() {
      return {}
    },
    createEntrypoint(app: GrvAppInstance) {
      return {
        port: options.port ?? 3000,
        fetch: (request: Request) =>
          app.fetch(request, { env: process.env as Record<string, unknown> }),
      }
    },
  }
}
