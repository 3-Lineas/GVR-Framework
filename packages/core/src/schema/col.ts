export type ColumnKind =
  | 'id'
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'json'
  | 'enum'
  | 'array'
  | 'object'

export interface ColumnMeta {
  kind: ColumnKind
  optional: boolean
  nullable: boolean
  hasDefault: boolean
  defaultValue?: unknown
  enumValues?: readonly string[]
  min?: number
  max?: number
  email?: boolean
  url?: boolean
  uuid?: boolean
  regex?: RegExp
  trim?: boolean
  itemType?: BaseType<unknown>
  shape?: Record<string, BaseType<unknown>>
}

export abstract class BaseType<TOutput> {
  declare readonly _output: TOutput
  readonly meta: ColumnMeta

  constructor(meta: ColumnMeta) {
    this.meta = meta
  }

  protected clone(patch: Partial<ColumnMeta>): this {
    const Ctor = this.constructor as new (meta: ColumnMeta) => this
    return new Ctor({ ...this.meta, ...patch })
  }

  optional(): BaseType<TOutput | undefined> {
    return this.clone({ optional: true }) as unknown as BaseType<TOutput | undefined>
  }

  nullable(): BaseType<TOutput | null> {
    return this.clone({ nullable: true }) as unknown as BaseType<TOutput | null>
  }

  default(value: TOutput): BaseType<TOutput> {
    return this.clone({ hasDefault: true, defaultValue: value, optional: true })
  }

  abstract parseValue(
    value: unknown,
    field: string,
  ): { ok: true; value: TOutput } | { ok: false; error: string }

  parse(
    value: unknown,
    field = 'value',
  ): { ok: true; value: TOutput } | { ok: false; error: string } {
    if (value === undefined) {
      if (this.meta.hasDefault) {
        return { ok: true, value: this.meta.defaultValue as TOutput }
      }
      if (this.meta.optional) {
        return { ok: true, value: undefined as TOutput }
      }
      return { ok: false, error: `El campo ${field} es obligatorio.` }
    }

    if (value === null) {
      if (this.meta.nullable) {
        return { ok: true, value: null as TOutput }
      }
      return { ok: false, error: `El campo ${field} no puede ser nulo.` }
    }

    return this.parseValue(value, field)
  }
}

export class IdType extends BaseType<number> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'id', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  parseValue(value: unknown, field: string) {
    const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    if (typeof num !== 'number' || !Number.isInteger(num) || num <= 0) {
      return { ok: false as const, error: `El campo ${field} debe ser un ID entero positivo.` }
    }
    return { ok: true as const, value: num }
  }
}

export class StringType extends BaseType<string> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'string', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  trim(): this {
    return this.clone({ trim: true })
  }
  email(): this {
    return this.clone({ email: true })
  }
  url(): this {
    return this.clone({ url: true })
  }
  uuid(): this {
    return this.clone({ uuid: true })
  }
  min(length: number): this {
    return this.clone({ min: length })
  }
  max(length: number): this {
    return this.clone({ max: length })
  }
  regex(pattern: RegExp): this {
    return this.clone({ regex: pattern })
  }

  parseValue(value: unknown, field: string) {
    if (typeof value !== 'string') {
      return { ok: false as const, error: `El campo ${field} debe ser texto.` }
    }
    const str = this.meta.trim ? value.trim() : value

    if (this.meta.min !== undefined && str.length < this.meta.min) {
      return {
        ok: false as const,
        error: `El campo ${field} debe tener al menos ${this.meta.min} caracteres.`,
      }
    }
    if (this.meta.max !== undefined && str.length > this.meta.max) {
      return {
        ok: false as const,
        error: `El campo ${field} no debe exceder ${this.meta.max} caracteres.`,
      }
    }
    if (this.meta.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
      return {
        ok: false as const,
        error: `El campo ${field} debe ser un correo electrónico válido.`,
      }
    }
    if (this.meta.url) {
      try {
        new URL(str)
      } catch {
        return { ok: false as const, error: `El campo ${field} debe ser una URL válida.` }
      }
    }
    if (
      this.meta.uuid &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str)
    ) {
      return { ok: false as const, error: `El campo ${field} debe ser un UUID válido.` }
    }
    if (this.meta.regex && !this.meta.regex.test(str)) {
      return { ok: false as const, error: `El campo ${field} no cumple con el formato requerido.` }
    }

    return { ok: true as const, value: str }
  }
}

export class NumberType extends BaseType<number> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'number', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  min(value: number): this {
    return this.clone({ min: value })
  }
  max(value: number): this {
    return this.clone({ max: value })
  }

  parseValue(value: unknown, field: string) {
    const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    if (typeof num !== 'number' || Number.isNaN(num)) {
      return { ok: false as const, error: `El campo ${field} debe ser numérico.` }
    }
    if (this.meta.min !== undefined && num < this.meta.min) {
      return {
        ok: false as const,
        error: `El campo ${field} debe ser mayor o igual a ${this.meta.min}.`,
      }
    }
    if (this.meta.max !== undefined && num > this.meta.max) {
      return {
        ok: false as const,
        error: `El campo ${field} debe ser menor o igual a ${this.meta.max}.`,
      }
    }
    return { ok: true as const, value: num }
  }
}

export class BooleanType extends BaseType<boolean> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'boolean', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  parseValue(value: unknown, field: string) {
    if (typeof value === 'boolean') return { ok: true as const, value }
    if (value === 'true' || value === '1' || value === 1) return { ok: true as const, value: true }
    if (value === 'false' || value === '0' || value === 0)
      return { ok: true as const, value: false }
    return { ok: false as const, error: `El campo ${field} debe ser booleano.` }
  }
}

export class DateType extends BaseType<Date> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'date', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  parseValue(value: unknown, field: string) {
    const date = value instanceof Date ? value : new Date(String(value))
    if (Number.isNaN(date.getTime())) {
      return { ok: false as const, error: `El campo ${field} debe ser una fecha válida.` }
    }
    return { ok: true as const, value: date }
  }
}

export class JsonType<T = unknown> extends BaseType<T> {
  constructor(meta?: Partial<ColumnMeta>) {
    super({ kind: 'json', optional: false, nullable: false, hasDefault: false, ...meta })
  }

  parseValue(value: unknown, field: string) {
    if (typeof value === 'string') {
      try {
        return { ok: true as const, value: JSON.parse(value) as T }
      } catch {
        return { ok: false as const, error: `El campo ${field} debe ser JSON válido.` }
      }
    }
    return { ok: true as const, value: value as T }
  }
}

export class EnumType<const TValues extends readonly string[]> extends BaseType<TValues[number]> {
  constructor(values: TValues, meta?: Partial<ColumnMeta>) {
    super({
      kind: 'enum',
      optional: false,
      nullable: false,
      hasDefault: false,
      enumValues: values,
      ...meta,
    })
  }

  parseValue(value: unknown, field: string) {
    const allowed = this.meta.enumValues ?? []
    if (typeof value !== 'string' || !allowed.includes(value)) {
      return {
        ok: false as const,
        error: `El campo ${field} debe ser uno de: ${allowed.join(', ')}.`,
      }
    }
    return { ok: true as const, value: value as TValues[number] }
  }
}

export class ArrayType<TItem> extends BaseType<TItem[]> {
  constructor(itemType: BaseType<TItem>, meta?: Partial<ColumnMeta>) {
    super({
      kind: 'array',
      optional: false,
      nullable: false,
      hasDefault: false,
      itemType: itemType as BaseType<unknown>,
      ...meta,
    })
  }

  parseValue(value: unknown, field: string) {
    if (!Array.isArray(value)) {
      return { ok: false as const, error: `El campo ${field} debe ser un arreglo.` }
    }
    const itemType = this.meta.itemType
    const out: TItem[] = []
    for (let i = 0; i < value.length; i++) {
      const res = itemType?.parse(value[i], `${field}[${i}]`)
      if (res && !res.ok) {
        return { ok: false as const, error: res.error }
      }
      out.push((res ? res.value : value[i]) as TItem)
    }
    return { ok: true as const, value: out }
  }
}

export type SchemaShape = Record<string, BaseType<unknown>>

export type InferSchema<S extends SchemaShape> = {
  [K in keyof S]: S[K]['_output']
}

export class ObjectType<S extends SchemaShape> extends BaseType<InferSchema<S>> {
  constructor(shape: S, meta?: Partial<ColumnMeta>) {
    super({ kind: 'object', optional: false, nullable: false, hasDefault: false, shape, ...meta })
  }

  parseValue(value: unknown, field: string) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { ok: false as const, error: `El campo ${field} debe ser un objeto.` }
    }
    const shape = (this.meta.shape ?? {}) as S
    const record = value as Record<string, unknown>
    const result: Record<string, unknown> = {}

    for (const [key, validator] of Object.entries(shape)) {
      const res = validator.parse(record[key], `${field}.${key}`)
      if (!res.ok) {
        return { ok: false as const, error: res.error }
      }
      if (res.value !== undefined) {
        result[key] = res.value
      }
    }

    return { ok: true as const, value: result as InferSchema<S> }
  }
}

export const col = {
  id: () => new IdType(),
  string: () => new StringType(),
  number: () => new NumberType(),
  boolean: () => new BooleanType(),
  date: () => new DateType(),
  json: <T = unknown>() => new JsonType<T>(),
  enum: <const TValues extends readonly string[]>(values: TValues) => new EnumType(values),
  array: <TItem>(item: BaseType<TItem>) => new ArrayType(item),
  object: <S extends SchemaShape>(shape: S) => new ObjectType(shape),
}

export function validateSchema<S extends SchemaShape>(
  schema: S,
  input: Record<string, unknown>,
): { ok: true; data: InferSchema<S> } | { ok: false; errors: Record<string, string[]> } {
  const data: Record<string, unknown> = {}
  const errors: Record<string, string[]> = {}

  for (const [key, validator] of Object.entries(schema)) {
    const res = validator.parse(input[key], key)
    if (!res.ok) {
      errors[key] = [res.error]
    } else if (res.value !== undefined) {
      data[key] = res.value
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  return { ok: true, data: data as InferSchema<S> }
}
