export type Next = () => Promise<Response>

export abstract class Middleware {
  abstract handle(req: unknown, next: Next, ...args: string[]): Promise<Response> | Response
}

export type MiddlewareConstructor = new () => Middleware
export type MiddlewareReference = string | MiddlewareConstructor
