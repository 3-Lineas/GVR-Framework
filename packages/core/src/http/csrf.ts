import { HttpException } from '../exceptions/http-exceptions.js'
import { Session } from './session.js'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function matchGlob(pattern: string, path: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  return new RegExp(`^${escaped}$`).test(path)
}

export function getOrCreateCsrfToken(): string {
  let token = Session.get<string>('_token')
  if (!token) {
    token = crypto.randomUUID()
    Session.put('_token', token)
  }
  return token
}

export async function verifyCsrf(
  request: Request,
  bodyToken?: string,
  except: string[] = [],
): Promise<void> {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return
  }

  const pathname = new URL(request.url).pathname
  if (except.some((pattern) => matchGlob(pattern, pathname))) {
    return
  }

  const sessionToken = Session.get<string>('_token')
  const headerToken =
    request.headers.get('x-xsrf-token') ?? request.headers.get('x-csrf-token') ?? bodyToken

  if (!sessionToken || !headerToken || sessionToken !== headerToken) {
    throw new HttpException(419, 'CSRF token mismatch.')
  }
}
