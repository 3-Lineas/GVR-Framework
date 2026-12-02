export class HttpException extends Error {
  readonly status: number
  readonly details?: unknown

  constructor(status: number, message = 'HTTP Error', details?: unknown) {
    super(message)
    this.name = 'HttpException'
    this.status = status
    this.details = details
  }
}

export class ValidationException extends HttpException {
  readonly errors: Record<string, string[]>

  constructor(
    errors: Record<string, string[]>,
    message = 'Los datos proporcionados no son válidos.',
  ) {
    super(422, message, errors)
    this.name = 'ValidationException'
    this.errors = errors
  }
}

export class AuthenticationException extends HttpException {
  constructor(message = 'No autenticado.') {
    super(401, message)
    this.name = 'AuthenticationException'
  }
}

export class AuthorizationException extends HttpException {
  constructor(message = 'No autorizado.') {
    super(403, message)
    this.name = 'AuthorizationException'
  }
}

export class ModelNotFoundException extends HttpException {
  constructor(modelName = 'Resource') {
    super(404, `${modelName} no encontrado.`)
    this.name = 'ModelNotFoundException'
  }
}

export function abort(status: number, message?: string, details?: unknown): never {
  throw new HttpException(status, message, details)
}

export function abortIf(
  condition: boolean,
  status: number,
  message?: string,
  details?: unknown,
): void {
  if (condition) {
    abort(status, message, details)
  }
}
