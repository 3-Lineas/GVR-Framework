import { RequestContext } from '../context/request-context.js'
import { Route } from './route.js'
import { Session } from './session.js'

export class RedirectResponseBuilder {
  private readonly targetUrl: string
  private readonly statusCode: number

  constructor(url: string, status = 303) {
    this.targetUrl = url
    this.statusCode = status
  }

  with(key: string, value: unknown): this {
    if (RequestContext.tryGet()) {
      Session.flash(key, value)
    }
    return this
  }

  toResponse(): Response {
    return new Response(null, {
      status: this.statusCode,
      headers: { Location: this.targetUrl },
    })
  }
}

export const response = {
  json(data: unknown, status = 200, headers?: HeadersInit): Response {
    const h = new Headers(headers)
    h.set('Content-Type', 'application/json; charset=utf-8')
    return new Response(JSON.stringify(data), { status, headers: h })
  },

  text(body: string, status = 200, headers?: HeadersInit): Response {
    const h = new Headers(headers)
    h.set('Content-Type', 'text/plain; charset=utf-8')
    return new Response(body, { status, headers: h })
  },

  html(body: string, status = 200, headers?: HeadersInit): Response {
    const h = new Headers(headers)
    h.set('Content-Type', 'text/html; charset=utf-8')
    return new Response(body, { status, headers: h })
  },

  download(
    stream: ReadableStream<Uint8Array> | Uint8Array | string,
    filename: string,
    contentType = 'application/octet-stream',
  ): Response {
    const body = typeof stream === 'string' ? stream : (stream as BodyInit)
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename.replace(/"/g, '')}"`,
      },
    })
  },
}

export const redirect = {
  to(url: string, status = 303): RedirectResponseBuilder {
    return new RedirectResponseBuilder(url, status)
  },

  route(
    name: string,
    params: Record<string, string | number> = {},
    status = 303,
  ): RedirectResponseBuilder {
    return new RedirectResponseBuilder(Route.url(name, params), status)
  },

  back(fallback = '/', status = 303): RedirectResponseBuilder {
    const ctx = RequestContext.tryGet()
    const referer = ctx?.state.get('request.referer') as string | undefined
    return new RedirectResponseBuilder(referer || fallback, status)
  },
}
