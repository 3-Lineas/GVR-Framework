import { type Context, Hono } from 'hono'
import type { GrvAppInstance, GrvConfig, RuntimeContext } from '../config/define-config.js'
import { type DriverMap, RequestContext } from '../context/request-context.js'
import { HttpException, ValidationException } from '../exceptions/http-exceptions.js'
import { getOrCreateCsrfToken, verifyCsrf } from '../http/csrf.js'
import { Handler, type HandlerConstructor } from '../http/handler.js'
import type { Middleware, MiddlewareConstructor, MiddlewareReference } from '../http/middleware.js'
import { GrvRequest } from '../http/request.js'
import { RedirectResponseBuilder, redirect, response } from '../http/response.js'
import { Route, type RouteDefinition } from '../http/route.js'
import { MemorySessionDriver, Session, type SessionDriver } from '../http/session.js'

export interface CreateAppOptions {
  drivers?: DriverMap
}

function parseCookies(header: string | null): Record<string, string> {
  if (!header) return {}
  const out: Record<string, string> = {}
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

function resolveMiddleware(
  ref: MiddlewareReference,
  aliases: Record<string, unknown>,
): { instance: Middleware; args: string[] } {
  if (typeof ref === 'string') {
    const [alias, rawArgs] = ref.split(':')
    const Ctor = aliases[alias ?? ''] as MiddlewareConstructor | undefined
    if (!Ctor) {
      throw new Error(`Middleware alias "${alias}" no está registrado en grv.config.ts.`)
    }
    return {
      instance: new Ctor(),
      args: rawArgs ? rawArgs.split(',').map((s) => s.trim()) : [],
    }
  }
  return { instance: new ref(), args: [] }
}

export function createApp(config: GrvConfig, options?: CreateAppOptions): GrvAppInstance {
  const hono = new Hono()
  const defaultSessionDriver = new MemorySessionDriver()

  const executeRoute = async (def: RouteDefinition, honoCtx: unknown): Promise<Response> => {
    const c = honoCtx as Context
    const ctx = RequestContext.get()
    ctx.route = { name: def.name, pattern: def.path, method: def.method, group: def.group }

    const req = new GrvRequest(c)
    const referer = req.header('referer')
    if (referer) RequestContext.setState('request.referer', referer)

    const sessionDriver = RequestContext.getDriver<SessionDriver>('session') ?? defaultSessionDriver
    const cookies = parseCookies(c.req.raw.headers.get('cookie'))
    const incomingSessionId = cookies.grv_session
    const stored = incomingSessionId ? await sessionDriver.read(incomingSessionId) : null

    Session.init({
      id: incomingSessionId ?? crypto.randomUUID(),
      data: (stored?.data as Record<string, unknown>) ?? {},
      flash: (stored?.flash as Record<string, unknown>) ?? {},
      newFlash: {},
      dirty: false,
    })

    const csrfToken = getOrCreateCsrfToken()

    const runPipeline = async (): Promise<Response> => {
      if (def.group === 'web') {
        const body = await req.all()
        await verifyCsrf(
          c.req.raw,
          typeof body._token === 'string' ? body._token : undefined,
          config.csrf?.except,
        )
      }

      const aliases = config.middlewares?.aliases ?? {}
      const groupMiddlewares =
        def.group === 'web' ? (config.middlewares?.web ?? []) : (config.middlewares?.api ?? [])
      const allMiddlewares = [...groupMiddlewares, ...def.middlewares] as MiddlewareReference[]

      const boundModels: unknown[] = []
      const paramMatches = [...def.path.matchAll(/:([a-zA-Z0-9_]+)/g)]
      for (const m of paramMatches) {
        const paramName = m[1]
        if (!paramName) continue
        const binder = def.bindings[paramName] ?? Route.getModelBinder(paramName)
        if (binder) {
          const rawVal = req.param(paramName)
          if (rawVal !== undefined) {
            boundModels.push(await binder.findOrFail(rawVal))
          }
        }
      }

      const invokeHandler = async (): Promise<Response> => {
        const action = def.action
        const isHandler =
          typeof action === 'function' &&
          'prototype' in action &&
          action.prototype instanceof Handler
        const res = isHandler
          ? await new (action as HandlerConstructor)().handle(req, ...boundModels)
          : await (action as (r: GrvRequest, ...m: unknown[]) => Promise<Response> | Response)(
              req,
              ...boundModels,
            )
        return res instanceof RedirectResponseBuilder ? res.toResponse() : res
      }

      let dispatch = invokeHandler
      for (let i = allMiddlewares.length - 1; i >= 0; i--) {
        const ref = allMiddlewares[i]
        if (!ref) continue
        const next = dispatch
        dispatch = async () => {
          const { instance, args } = resolveMiddleware(ref, aliases)
          return await instance.handle(req, next, ...args)
        }
      }

      return await dispatch()
    }

    let finalResponse: Response
    try {
      finalResponse = await runPipeline()
    } catch (err) {
      if (err instanceof ValidationException) {
        if (def.group === 'api') {
          finalResponse = response.json({ message: err.message, errors: err.errors }, 422)
        } else {
          Session.flash('errors', err.errors)
          finalResponse = redirect.back().toResponse()
        }
      } else if (err instanceof HttpException) {
        finalResponse = response.json({ message: err.message }, err.status)
      } else {
        const message =
          config.env === 'production'
            ? 'Error interno del servidor.'
            : err instanceof Error
              ? err.message
              : 'Error interno del servidor.'
        finalResponse = response.json({ message }, 500)
      }
    }

    const sessionState = Session.state()
    await sessionDriver.write(
      sessionState.id,
      { data: sessionState.data, flash: sessionState.newFlash },
      60 * 60 * 24,
    )

    const headers = new Headers(finalResponse.headers)
    headers.append(
      'Set-Cookie',
      `grv_session=${encodeURIComponent(sessionState.id)}; Path=/; HttpOnly; SameSite=Lax`,
    )
    headers.append(
      'Set-Cookie',
      `XSRF-TOKEN=${encodeURIComponent(csrfToken)}; Path=/; SameSite=Lax`,
    )

    return new Response(finalResponse.body, {
      status: finalResponse.status,
      statusText: finalResponse.statusText,
      headers,
    })
  }

  Route.compileToHono(hono, executeRoute)

  return {
    config,

    async fetch(request: Request, runtimeCtx?: RuntimeContext): Promise<Response> {
      const env = runtimeCtx?.env ?? {}
      const adapterDrivers = config.adapter?.resolveDrivers?.(env) ?? {}
      const drivers: DriverMap = {
        ...adapterDrivers,
        ...options?.drivers,
      }

      return RequestContext.run(
        {
          requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
          env,
          drivers,
          waitUntil: runtimeCtx?.waitUntil,
        },
        () => hono.fetch(request),
      )
    },

    async handleQueue(_messages: unknown[], runtimeCtx?: RuntimeContext): Promise<void> {
      const env = runtimeCtx?.env ?? {}
      const adapterDrivers = config.adapter?.resolveDrivers?.(env) ?? {}
      await RequestContext.run(
        {
          env,
          drivers: { ...adapterDrivers, ...options?.drivers },
          waitUntil: runtimeCtx?.waitUntil,
        },
        async () => {},
      )
    },

    async handleSchedule(_cron: string, runtimeCtx?: RuntimeContext): Promise<void> {
      const env = runtimeCtx?.env ?? {}
      const adapterDrivers = config.adapter?.resolveDrivers?.(env) ?? {}
      await RequestContext.run(
        {
          env,
          drivers: { ...adapterDrivers, ...options?.drivers },
          waitUntil: runtimeCtx?.waitUntil,
        },
        async () => {},
      )
    },
  }
}
