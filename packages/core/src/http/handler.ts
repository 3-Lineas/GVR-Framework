export interface ModelBinderContract<T = unknown> {
  findOrFail(id: string | number): Promise<T>
}

export abstract class Handler {
  abstract handle(req: unknown, ...boundModels: unknown[]): Promise<Response> | Response
}

export type HandlerConstructor = new () => Handler
export type RouteAction =
  | HandlerConstructor
  | ((req: unknown, ...boundModels: unknown[]) => Promise<Response> | Response)
