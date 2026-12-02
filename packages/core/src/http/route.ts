import type { Hono } from 'hono'
import {
  Handler,
  type HandlerConstructor,
  type ModelBinderContract,
  type RouteAction,
} from './handler.js'
import type { MiddlewareReference } from './middleware.js'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS'

export interface RouteDefinition {
  method: HttpMethod
  path: string
  name?: string
  domain?: string
  group: 'web' | 'api'
  middlewares: MiddlewareReference[]
  action: RouteAction
  bindings: Record<string, ModelBinderContract>
}

interface GroupScope {
  prefix: string
  namePrefix: string
  domain?: string
  group: 'web' | 'api'
  middlewares: MiddlewareReference[]
}

const registeredRoutes: RouteDefinition[] = []
const usedHandlers = new Set<HandlerConstructor>()
const modelBinders = new Map<string, ModelBinderContract>()

const scopeStack: GroupScope[] = [{ prefix: '', namePrefix: '', group: 'web', middlewares: [] }]

function currentScope(): GroupScope {
  const scope = scopeStack[scopeStack.length - 1]
  if (!scope) {
    throw new Error('Route scope stack is empty.')
  }
  return scope
}

function joinPaths(prefix: string, path: string): string {
  const cleanPrefix = prefix.replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  const combined = `${cleanPrefix}${cleanPath}`
  return combined.length > 1 ? combined.replace(/\/+$/, '') : combined
}

function isHandlerClass(action: RouteAction): action is HandlerConstructor {
  return (
    typeof action === 'function' && 'prototype' in action && action.prototype instanceof Handler
  )
}

export class RouteBuilder {
  private readonly def: RouteDefinition

  constructor(def: RouteDefinition) {
    this.def = def
  }

  name(name: string): this {
    const scope = currentScope()
    this.def.name = `${scope.namePrefix}${name}`
    return this
  }

  middleware(mw: MiddlewareReference | MiddlewareReference[]): this {
    const list = Array.isArray(mw) ? mw : [mw]
    this.def.middlewares.push(...list)
    return this
  }

  bind(param: string, binder: ModelBinderContract): this {
    this.def.bindings[param] = binder
    return this
  }

  definition(): RouteDefinition {
    return this.def
  }
}

export class RouteGroupBuilder {
  private readonly pending: Partial<GroupScope> = {}

  prefix(prefix: string): this {
    this.pending.prefix = prefix
    return this
  }

  name(namePrefix: string): this {
    this.pending.namePrefix = namePrefix
    return this
  }

  domain(domain: string): this {
    this.pending.domain = domain
    return this
  }

  groupType(group: 'web' | 'api'): this {
    this.pending.group = group
    return this
  }

  middleware(mw: MiddlewareReference | MiddlewareReference[]): this {
    const list = Array.isArray(mw) ? mw : [mw]
    this.pending.middlewares = [...(this.pending.middlewares ?? []), ...list]
    return this
  }

  group(callback: () => void): void {
    const parent = currentScope()
    scopeStack.push({
      prefix: joinPaths(parent.prefix, this.pending.prefix ?? ''),
      namePrefix: `${parent.namePrefix}${this.pending.namePrefix ?? ''}`,
      domain: this.pending.domain ?? parent.domain,
      group: this.pending.group ?? parent.group,
      middlewares: [...parent.middlewares, ...(this.pending.middlewares ?? [])],
    })
    try {
      callback()
    } finally {
      scopeStack.pop()
    }
  }
}

function register(method: HttpMethod, path: string, action: RouteAction): RouteBuilder {
  if (isHandlerClass(action)) {
    if (usedHandlers.has(action)) {
      throw new Error(
        `Handler "${action.name}" ya está asignado a otra ruta. Regla estricta: 1 Route = 1 Handler.`,
      )
    }
    usedHandlers.add(action)
  }

  const scope = currentScope()
  const def: RouteDefinition = {
    method,
    path: joinPaths(scope.prefix, path),
    domain: scope.domain,
    group: scope.group,
    middlewares: [...scope.middlewares],
    action,
    bindings: {},
  }
  registeredRoutes.push(def)
  return new RouteBuilder(def)
}

export const Route = {
  get: (path: string, action: RouteAction) => register('GET', path, action),
  post: (path: string, action: RouteAction) => register('POST', path, action),
  put: (path: string, action: RouteAction) => register('PUT', path, action),
  patch: (path: string, action: RouteAction) => register('PATCH', path, action),
  delete: (path: string, action: RouteAction) => register('DELETE', path, action),
  options: (path: string, action: RouteAction) => register('OPTIONS', path, action),

  prefix: (prefix: string) => new RouteGroupBuilder().prefix(prefix),
  name: (namePrefix: string) => new RouteGroupBuilder().name(namePrefix),
  domain: (domain: string) => new RouteGroupBuilder().domain(domain),
  middleware: (mw: MiddlewareReference | MiddlewareReference[]) =>
    new RouteGroupBuilder().middleware(mw),
  api: () => new RouteGroupBuilder().groupType('api').prefix('/api').name('api.'),
  web: () => new RouteGroupBuilder().groupType('web'),

  model(param: string, binder: ModelBinderContract): void {
    modelBinders.set(param, binder)
  },

  getModelBinder(param: string): ModelBinderContract | undefined {
    return modelBinders.get(param)
  },

  all(): readonly RouteDefinition[] {
    return registeredRoutes
  },

  clear(): void {
    registeredRoutes.length = 0
    usedHandlers.clear()
    modelBinders.clear()
  },

  url(name: string, params: Record<string, string | number> = {}): string {
    const found = registeredRoutes.find((r) => r.name === name)
    if (!found) {
      throw new Error(`Ruta con nombre "${name}" no encontrada.`)
    }
    return found.path.replace(/:([a-zA-Z0-9_]+)/g, (_, key: string) => {
      const val = params[key]
      if (val === undefined) {
        throw new Error(`Falta el parámetro ":${key}" para la ruta "${name}".`)
      }
      return encodeURIComponent(String(val))
    })
  },

  compileToHono(
    hono: Hono,
    executor: (def: RouteDefinition, honoCtx: unknown) => Promise<Response>,
  ): void {
    for (const def of registeredRoutes) {
      const method = def.method.toLowerCase() as
        | 'get'
        | 'post'
        | 'put'
        | 'patch'
        | 'delete'
        | 'options'
      hono[method](def.path, (c) => executor(def, c))
    }
  },
}
