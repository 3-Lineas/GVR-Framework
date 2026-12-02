export const GRV_CORE_VERSION = '0.0.1'

export {
  RequestContext,
  type DriverMap,
  type RequestContextStore,
} from './context/request-context.js'
export {
  defineConfig,
  type GrvAdapter,
  type GrvAppInstance,
  type GrvConfig,
  type RuntimeContext,
} from './config/define-config.js'
export { createApp, type CreateAppOptions } from './app/create-app.js'

export {
  col,
  validateSchema,
  BaseType,
  IdType,
  StringType,
  NumberType,
  BooleanType,
  DateType,
  JsonType,
  EnumType,
  ArrayType,
  ObjectType,
  type ColumnKind,
  type ColumnMeta,
  type SchemaShape,
  type InferSchema,
} from './schema/col.js'

export { Action, type ActionConstructor } from './actions/action.js'
export { Pipeline, type PipelineStep } from './actions/pipeline.js'

export {
  Middleware,
  type MiddlewareConstructor,
  type MiddlewareReference,
  type Next,
} from './http/middleware.js'
export {
  Handler,
  type HandlerConstructor,
  type ModelBinderContract,
  type RouteAction,
} from './http/handler.js'
export {
  Route,
  RouteBuilder,
  RouteGroupBuilder,
  type HttpMethod,
  type RouteDefinition,
} from './http/route.js'
export { GrvRequest, FormRequest } from './http/request.js'
export { response, redirect, RedirectResponseBuilder } from './http/response.js'
export {
  Session,
  MemorySessionDriver,
  type SessionDriver,
  type SessionData,
} from './http/session.js'
export { verifyCsrf, getOrCreateCsrfToken } from './http/csrf.js'

export {
  HttpException,
  ValidationException,
  AuthenticationException,
  AuthorizationException,
  ModelNotFoundException,
  abort,
  abortIf,
} from './exceptions/http-exceptions.js'

export { Log, type LogLevel } from './logging/log.js'
