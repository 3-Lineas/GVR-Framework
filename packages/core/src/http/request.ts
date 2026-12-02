import type { Context } from 'hono'
import { AuthorizationException, ValidationException } from '../exceptions/http-exceptions.js'
import { type InferSchema, type SchemaShape, validateSchema } from '../schema/col.js'

export class GrvRequest {
  readonly raw: Request
  readonly hono: Context
  private parsedBody: Record<string, unknown> | undefined
  private validatedData: Record<string, unknown> | undefined

  constructor(honoCtx: Context) {
    this.hono = honoCtx
    this.raw = honoCtx.req.raw
  }

  method(): string {
    return this.raw.method
  }

  url(): string {
    return this.raw.url
  }

  path(): string {
    return new URL(this.raw.url).pathname
  }

  header(name: string): string | undefined {
    return this.raw.headers.get(name) ?? undefined
  }

  param(key: string): string | undefined {
    return this.hono.req.param(key)
  }

  query(key?: string): string | Record<string, string> | undefined {
    if (key) {
      return this.hono.req.query(key)
    }
    return this.hono.req.query()
  }

  ip(): string {
    return (
      this.header('cf-connecting-ip') ??
      this.header('x-forwarded-for')?.split(',')[0]?.trim() ??
      '127.0.0.1'
    )
  }

  async all(): Promise<Record<string, unknown>> {
    if (this.parsedBody) return this.parsedBody

    const contentType = this.header('content-type') ?? ''
    if (contentType.includes('application/json')) {
      try {
        const json = await this.raw.clone().json()
        this.parsedBody = (typeof json === 'object' && json !== null ? json : {}) as Record<
          string,
          unknown
        >
      } catch {
        this.parsedBody = {}
      }
    } else if (
      contentType.includes('application/x-www-form-urlencoded') ||
      contentType.includes('multipart/form-data')
    ) {
      const formData = await this.raw.clone().formData()
      const obj: Record<string, unknown> = {}
      for (const [k, v] of formData.entries()) {
        obj[k] = v
      }
      this.parsedBody = obj
    } else {
      this.parsedBody = {}
    }

    return this.parsedBody
  }

  async input<T = unknown>(key: string, defaultValue?: T): Promise<T | undefined> {
    const body = await this.all()
    if (key in body) return body[key] as T
    const q = this.query(key)
    return (q !== undefined ? q : defaultValue) as T | undefined
  }

  async only(keys: string[]): Promise<Record<string, unknown>> {
    const body = await this.all()
    const out: Record<string, unknown> = {}
    for (const key of keys) {
      if (key in body) out[key] = body[key]
    }
    return out
  }

  async except(keys: string[]): Promise<Record<string, unknown>> {
    const body = await this.all()
    const excluded = new Set(keys)
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(body)) {
      if (!excluded.has(k)) out[k] = v
    }
    return out
  }

  async file(key: string): Promise<File | undefined> {
    const body = await this.all()
    const val = body[key]
    return val instanceof File ? val : undefined
  }

  async validate<S extends SchemaShape>(schema: S): Promise<InferSchema<S>> {
    const body = await this.all()
    const result = validateSchema(schema, body)
    if (!result.ok) {
      throw new ValidationException(result.errors)
    }
    this.validatedData = result.data as Record<string, unknown>
    return result.data
  }

  setValidated(data: Record<string, unknown>): void {
    this.validatedData = data
  }

  validated<T = Record<string, unknown>>(): T {
    return (this.validatedData ?? {}) as T
  }
}

export abstract class FormRequest<S extends SchemaShape = SchemaShape> {
  authorize(): boolean | Promise<boolean> {
    return true
  }

  abstract rules(): S

  async validateRequest(req: GrvRequest): Promise<InferSchema<S>> {
    const authorized = await this.authorize()
    if (!authorized) {
      throw new AuthorizationException()
    }
    return req.validate(this.rules())
  }
}
