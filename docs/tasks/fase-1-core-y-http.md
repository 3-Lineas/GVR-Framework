# Fase 1 — `@grv/core` Agnóstico, HTTP y Contrato `GrvAdapter`

**Objetivo:** implementar el núcleo 100% agnóstico de plataforma (`RequestContext`, `createApp()`, contrato `GrvAdapter`, adaptador Hono, `Route`, Middlewares, `Handler` 1-a-1, `Action`, `Pipeline`, DSL `col`, `FormRequest`, `Session`, CSRF, Error Handling, `Log`) y conectar los entrypoints HTTP base en `@grv/adapter-node` y `@grv/adapter-cloudflare`.

**Criterio de salida:** la misma app de prueba construida con `@grv/core` pasa tests de concurrencia en Vitest y se ejecuta sin modificar código de negocio tanto en `@grv/adapter-node` como en `@grv/adapter-cloudflare`.

---

## Tareas

### - [ ] `F1-01` Implementar `RequestContext` sobre `AsyncLocalStorage` (Multi-Runtime)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F0-04`
- **Descripción:** implementar `RequestContext` (`node:async_hooks`) almacenando `env`, `waitUntil`, `requestId`, `route`, drivers activos, estado de `session` y `auth` por request. Proveer `RequestContext.run()`, `RequestContext.get()` y `RequestContext.tryGet()`.
- **Criterios de aceptación:**
  - Test de concurrencia con 50 requests simultáneos demuestra cero cruce de estado tanto en Node como en Cloudflare Workers (`nodejs_compat`).

### - [ ] `F1-02` Definir contrato `GrvAdapter`, `defineConfig()` y entrypoint universal `createApp()`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:**
  - Definir interfaz `GrvAdapter` (`name`, `resolveDrivers(runtimeEnv)`, `createEntrypoint(app)`, `vitePlugins()`, `syncConfig()`, `cli` hooks y `scaffold()`).
  - Definir `defineConfig()` tipado para `grv.config.ts` recibiendo `adapter: GrvAdapter`, middlewares globales/alias y excepciones CSRF.
  - Implementar `createApp(config)` con métodos puramente Web-Standard: `fetch(request, runtimeCtx?)`, `handleQueue(messages, runtimeCtx?)`, `handleSchedule(cron, runtimeCtx?)`, todos envueltos automáticamente en `RequestContext.run(...)`.
- **Criterios de aceptación:**
  - `createApp()` no contiene referencias a Cloudflare ni a `node:http`; cualquier adaptador o `setupTestApp()` puede ejecutarlo directamente.

### - [ ] `F1-03` Implementar entrypoints HTTP base en `@grv/adapter-node` y `@grv/adapter-cloudflare`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F1-02`, `F0-06`
- **Descripción:**
  - `@grv/adapter-node`: `node(options)` implementando `createEntrypoint(app)` sobre `@hono/node-server` (con soporte `waitUntil` en memoria, lectura de `process.env` y graceful shutdown).
  - `@grv/adapter-cloudflare`: `cloudflare(options)` implementando `createEntrypoint(app)` devolviendo el objeto Worker `{ fetch, queue, scheduled }` pasando `env` y `ctx.waitUntil`.
- **Criterios de aceptación:**
  - La misma instancia `createApp()` responde idénticamente al correr con `node()` y con `cloudflare()` (validado con la *Adapter Contract Test Suite*).

### - [ ] `F1-04` Implementar el DSL único de esquemas y validación `col`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F0-03`
- **Descripción:** construir el DSL `col` (ADR-03):
  - Tipos base: `col.id()`, `col.string()`, `col.number()`, `col.boolean()`, `col.date()`, `col.json()`, `col.enum([...])`, `col.array(...)`, `col.object(...)`.
  - Modificadores: `.optional()`, `.nullable()`, `.default(...)`, `.email()`, `.url()`, `.uuid()`, `.min()`, `.max()`, `.regex()`, `.trim()`.
  - Mensajes de error claros en español y tipo utilitario `InferSchema<S>`.
- **Criterios de aceptación:**
  - `InferSchema<typeof schema>` infiere exactamente tipos requeridos, opcionales, nullables y enums.
  - Expone metadatos reutilizables por `@grv/orm`.

### - [ ] `F1-05` Implementar `Route` Registry y compilador a Hono
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`, `F1-02`
- **Descripción:** implementar el enrutamiento fluido estilo Laravel compilado a Hono:
  - Métodos HTTP (`get`, `post`, `put`, `patch`, `delete`, `options`) y grupos anidables (`prefix`, `middleware`, `name`, `domain`, `.group(...)`).
  - Árbol exportable tipado (`webRoutes` / `apiRoutes`) con inferencia de parámetros sin codegen (ADR-04).
  - Separación de grupos `web` y `api` + introspección `Route.all()`.
- **Criterios de aceptación:**
  - Soporta 3+ niveles de anidación conservando orden de middlewares y prefijos.
  - Genera URLs tipadas y falla en compilación TS si falta un parámetro requerido.

### - [ ] `F1-06` Implementar sistema de Middlewares (clases, alias y parámetros)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-05`
- **Descripción:** crear clase base `Middleware` con `handle(req, next, ...args)` soportando lógica *before* y *after*, uso por clase directa o por alias parametrizado (`'tenant:pro'`, `'throttle:60,1'`).
- **Criterios de aceptación:**
  - Los parámetros tras `:` separados por `,` llegan correctamente a `handle()`.

### - [ ] `F1-07` Implementar `Handler` atómico (`1 Route = 1 Handler`) y contrato de Route Model Binding
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-05`, `F1-06`
- **Descripción:**
  - Validar al construir la app que un mismo `Handler` no esté registrado en más de una ruta.
  - Definir contrato `ModelBinderContract` para resolver parámetros `:order` automáticamente devolviendo `404` si no existe.
- **Criterios de aceptación:**
  - Reutilizar un `Handler` en dos rutas lanza error explícito en el arranque.

### - [ ] `F1-08` Implementar `Action` y `Pipeline` (*Laravel Pipeline Pattern*)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:** implementar `Action` (`MyAction.run(input)` / `execute(input)`) y `Pipeline.send(payload).through([...]).then(fn)` / `.thenReturn()` con cortocircuito limpio ante excepciones o `abort()`.
- **Criterios de aceptación:**
  - Toda `Action` funciona tanto directa como dentro de `Pipeline.through([...])`.

### - [ ] `F1-09` Implementar `Request`, `FormRequest` y `Response` helpers
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-04`, `F1-07`
- **Descripción:**
  - `Request`: `validate`, `input`, `only`, `except`, `query`, `param`, `header`, `file`, `ip` (JSON, multipart, form-urlencoded).
  - `FormRequest`: `authorize()`, `rules()`, `messages()`, `validated()` tipado.
  - `Response`: `response.json`, `response.text`, `response.download(stream, filename)`, `redirect.to`, `redirect.route(...).with(...)`, `redirect.back()`.
- **Criterios de aceptación:**
  - Validación fallida devuelve `422` JSON en `api` y redirect `back()` con errores flash en `web`.

### - [ ] `F1-10` Implementar `Session` agnóstica (Cookie AES-GCM, Store sobre `CacheDriver` y Memoria)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:** implementar Facade `Session` (`get`, `put`, `has`, `forget`, `flush`, `flash`, `regenerate`, `id`) con tres drivers:
  - `CookieSessionDriver` (Web Crypto AES-256-GCM, funciona en cualquier plataforma sin almacenamiento externo).
  - `CacheSessionDriver` (respaldado por el `CacheDriver` del adaptador activo: KV en Cloudflare, Redis/Memory en Node).
  - `MemorySessionDriver` (tests).
- **Criterios de aceptación:**
  - `Session.flash()` sobrevive exactamente 1 request; cookies alteradas son rechazadas.

### - [ ] `F1-11` Implementar protección CSRF automática para rutas `web`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-06`, `F1-10`
- **Descripción:** middleware `VerifyCsrfToken` para `POST`/`PUT`/`PATCH`/`DELETE` en rutas `web`, validando `X-XSRF-TOKEN` / `X-CSRF-TOKEN` / `_token`, sincronizando cookie `XSRF-TOKEN` y respetando `except: ['/webhooks/*']`.
- **Criterios de aceptación:**
  - `POST` sin token válido responde `419` (o `403` configurable); rutas en `except` quedan exentas.

### - [ ] `F1-12` Implementar Error Handling (`abort`, `abortIf`, `ExceptionHandler`)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-05`, `F1-09`
- **Descripción:** implementar excepciones core (`HttpException`, `ValidationException`, `AuthenticationException`, `AuthorizationException`, `ModelNotFoundException`), `abort`/`abortIf` y `ExceptionHandler` extensible (JSON en `api`, delegación a `ViewRenderer` en `web`, sin stack traces en producción).
- **Criterios de aceptación:**
  - Excepciones no controladas jamás filtran stack traces cuando `APP_ENV=production`.

### - [ ] `F1-13` Implementar `Log` estructurado y harness inicial de `@grv/testing`
- **Prioridad:** `P1`
- **Paquetes:** `@grv/core`, `@grv/testing`
- **Dependencias:** `F1-01`, `F1-02`, `F1-10`
- **Descripción:**
  - Facade `Log` (`debug`, `info`, `warning`, `error`) emitiendo JSON estructurado enriquecido con `requestId`, `userId`, `route` y `platform` (compatible con Cloudflare Logs, Docker stdout y colectores JSON).
  - Versión inicial de `setupTestApp()` en `@grv/testing` ejecutando `createApp()` en memoria con cliente HTTP y manejo de cookies/CSRF.
- **Criterios de aceptación:**
  - La suite completa de Fase 1 corre en Vitest en < 1 segundo sin levantar servidores ni Wrangler.
