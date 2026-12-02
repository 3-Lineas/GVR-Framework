# Fase 5 — Baterías Incluidas (Contratos Core + Drivers Node & Cloudflare)

**Objetivo:** implementar la librería estándar estilo Laravel sobre contratos agnósticos en `@grv/core`, sus fakes en memoria en `@grv/testing`, sus drivers self-hosted en `@grv/adapter-node` y sus drivers nativos en `@grv/adapter-cloudflare`.

> **Organización de alcance:**
> - **Bloque 5A (`F5-01` a `F5-06`):** Núcleo MVP (`Cache`, `Storage`, `Queue`/`Job`, `Schedule`, `Mail`) con paridad entre Node y Cloudflare.
> - **Bloque 5B (`F5-07` a `F5-13`):** Baterías completas para v1.0 (`Notifications`, `Events`, `Http Client`, `RateLimiter`, `Image`, `Search`, `Str`, `Collections`).

---

## Bloque 5A — Núcleo MVP

### - [ ] `F5-01` Implementar Facade `Cache` + Drivers (Memory, Node/Redis y Cloudflare KV/Cache API)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/adapter-node`, `@grv/adapter-cloudflare`, `@grv/testing`
- **Dependencias:** `F1-01`, `F1-03`
- **Descripción:**
  - `@grv/core`: Facade `Cache` (`get`, `put`, `remember`, `has`, `forget`, `increment`, `decrement`, `store(...)`) + contrato `CacheDriver`.
  - `@grv/testing`: `MemoryCacheDriver` con soporte TTL y reloj virtual.
  - `@grv/adapter-node`: `MemoryCacheDriver` (desarrollo) + `RedisCacheDriver` (opcional vía `ioredis`/URL).
  - `@grv/adapter-cloudflare`: `KvCacheDriver` (Cloudflare KV) y `WorkersCacheApiDriver`.
- **Criterios de aceptación:**
  - Suite de contrato `CacheDriver` pasa sobre Memory, Node y Cloudflare KV.

### - [ ] `F5-02` Implementar Facade `Storage` + Drivers (Memory, Local FS/S3 y Cloudflare R2)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/adapter-node`, `@grv/adapter-cloudflare`, `@grv/testing`
- **Dependencias:** `F1-01`, `F1-03`, `F1-09`
- **Descripción:**
  - `@grv/core`: Facade `Storage` (`put`, `get`, `stream`, `exists`, `delete`, `list`, `url`, `disk(...)`) + contrato `StorageDriver` basado en Web Streams (`ReadableStream`).
  - `@grv/testing`: `MemoryStorageDriver` con `Storage.assertExists()` / `assertMissing()`.
  - `@grv/adapter-node`: `LocalFsStorageDriver` (directorio local) + soporte opcional S3-compatible.
  - `@grv/adapter-cloudflare`: `R2StorageDriver` sobre binding nativo `R2Bucket`.
- **Criterios de aceptación:**
  - `response.download(await Storage.stream('factura.pdf'), 'factura.pdf')` hace streaming sin buffering excesivo en ambos adaptadores.

### - [ ] `F5-03` Implementar `Job` y Facade `Queue` + Drivers (Fake, Node y Cloudflare Queues)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/adapter-node`, `@grv/adapter-cloudflare`, `@grv/testing`
- **Dependencias:** `F1-02`, `F1-03`
- **Descripción:**
  - `@grv/core`: clase `Job<Payload>` (`static tries`, `static backoff`, `static queue`), `Queue.dispatch(Job, payload).delay(s).onQueue(name)` y consumidor `app.handleQueue(...)` dentro de `RequestContext.run(...)`.
  - `@grv/testing`: `FakeQueue` (`Queue.assertDispatched`, `assertNotDispatched`, `assertNothingDispatched`).
  - `@grv/adapter-node`: `InProcessQueueDriver` (desarrollo/single-node con retries/backoff) + interfaz para driver persistente (DB/Redis).
  - `@grv/adapter-cloudflare`: `CloudflareQueueDriver` (producer binding + consumer `queue(batch, env, ctx)` con `ack()`/`retry()`).
- **Criterios de aceptación:**
  - Dentro de `Job.handle()`, Modelos ORM y Facades funcionan idénticamente en Node y Cloudflare Workers.

### - [ ] `F5-04` Implementar `Schedule` (Agnóstico -> Node Cron & Cloudflare Cron Triggers)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F1-02`, `F5-01`, `F5-03`
- **Descripción:**
  - `@grv/core`: `Schedule.job(Job).hourly()`, `.dailyAt('08:00')`, `.everyFiveMinutes()`, `.weekly()`, `.cron(...)`, `.withoutOverlapping(ttl?)` (lock distribuido sobre `CacheDriver`), `Schedule.crons()` y `app.handleSchedule(cron)`.
  - `@grv/adapter-node`: ejecutor cron integrado en el proceso (o flag `--cron` para worker dedicado).
  - `@grv/adapter-cloudflare`: conexión al entrypoint `scheduled(event, env, ctx)` y exportación de expresiones cron para sincronizar `[triggers] crons` en `wrangler.toml`.
- **Criterios de aceptación:**
  - `.withoutOverlapping()` evita ejecuciones concurrentes duplicadas en ambos adaptadores.

### - [ ] `F5-05` Implementar `Mail` (`Mailable` + Templates React + Drivers Web-Standard)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/react`, `@grv/adapter-cloudflare`, `@grv/testing`
- **Dependencias:** `F3-03`, `F5-03`
- **Descripción:**
  - `@grv/core`: clase `Mailable` (`subject`, `view`, `from`, `replyTo`, `attachments`), `Mail.to(...).send()` y `.queue()`, drivers universales sobre `fetch`: `ResendMailDriver`, `PostmarkMailDriver`, `SesMailDriver` (opcional).
  - `@grv/react`: renderizado de templates React (`pages/Emails/*.tsx`) vía `renderToStaticMarkup`.
  - `@grv/adapter-cloudflare`: `CloudflareEmailDriver` (Send Email binding).
  - `@grv/testing`: `MemoryMailDriver` (`Mail.assertSent(OrderConfirmedMail, fn?)`).
- **Criterios de aceptación:**
  - Un `Mailable` renderiza HTML desde React y se envía o encola de forma transparente en cualquier plataforma.

### - [ ] `F5-06` Conectar pruebas de integración multi-adaptador para Bloque 5A
- **Prioridad:** `P1`
- **Paquetes:** `@grv/testing`, `examples/starter-node`, `examples/starter-cloudflare`
- **Dependencias:** `F5-01` a `F5-05`
- **Descripción:** validar un flujo completo (HTTP -> ORM -> Cache -> Storage -> Queue -> Mail) ejecutándose con el mismo código de negocio en Vitest (memoria), `@grv/adapter-node` y `@grv/adapter-cloudflare` (Miniflare).
- **Criterios de aceptación:**
  - Los 3 entornos pasan el mismo test de contrato sin condicionales por plataforma en el código de negocio.

---

## Bloque 5B — Standard Library v1.0

### - [ ] `F5-07` Implementar `Notification` multicanal (`mail`, `database`, `webhook`, `slack`, `whatsapp`)
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/orm`, `@grv/testing`
- **Dependencias:** `F2-06`, `F5-03`, `F5-05`
- **Descripción:** clase `Notification` (`via`, `toMail`, `toDatabase`, `toWebhook`, `toSlack`, `toWhatsapp`), `user.notify(notification)`, migración estándar `notifications` y `FakeNotification`.
- **Criterios de aceptación:**
  - Una notificación con `via: ['mail', 'database']` persiste en base de datos y despacha el correo en una sola llamada.

### - [ ] `F5-08` Implementar `Event` y `Listeners` (síncronos y encolables)
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/testing`
- **Dependencias:** `F5-03`
- **Descripción:** `Event.dispatch(new OrderPaid(order))`, listeners síncronos o con `static shouldQueue = true` (despachados vía `Queue`) y `FakeEvent` (`Event.assertDispatched`).
- **Criterios de aceptación:**
  - Listeners encolables no bloquean el request HTTP.

### - [ ] `F5-09` Implementar `Http` Client fluido sobre `fetch` + `Http.fake()`
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/testing`
- **Dependencias:** `F1-01`
- **Descripción:** `Http.withToken(t).withHeaders(...).retry(3, 200).timeout(5000).get/post/put/patch/delete(url, data)`, helpers `res.ok()`, `res.json<T>()`, `res.throw()` y `Http.fake(...)` / `Http.assertSent(...)`.
- **Criterios de aceptación:**
  - 100% Web Standard (`fetch` + `AbortSignal.timeout`), cero acceso a red real cuando `Http.fake()` está activo.

### - [ ] `F5-10` Implementar `RateLimiter` y middleware `throttle`
- **Prioridad:** `P1`
- **Paquetes:** `@grv/core`, `@grv/adapter-cloudflare`, `@grv/adapter-node`
- **Dependencias:** `F1-06`, `F5-01`
- **Descripción:**
  - `@grv/core`: `RateLimiter.for('api', ...)` + middleware `throttle:60,1` con sliding window sobre `CacheDriver` (universal en Node/KV/Memory) y headers `X-RateLimit-*`, `Retry-After` y status `429`.
  - `@grv/adapter-cloudflare`: soporte opcional para **Cloudflare Rate Limiting Binding** nativo.
- **Criterios de aceptación:**
  - Exceder el límite responde `429 Too Many Requests` con `Retry-After`.

### - [ ] `F5-11` Implementar Facade `Image` con contrato `ImageDriver`
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/adapter-cloudflare`, `@grv/adapter-node`, `@grv/testing`
- **Dependencias:** `F1-01`, `F5-02`
- **Descripción:**
  - `@grv/core`: Facade `Image.from(file).resize(w, h?).format('webp').quality(80).toBuffer()/toResponse()` + contrato `ImageDriver`.
  - `@grv/adapter-cloudflare`: `CloudflareImagesDriver` sobre binding `IMAGES`.
  - `@grv/adapter-node`: driver opcional (`sharp` como `optionalDependency`) o passthrough configurable.
  - `@grv/testing`: `FakeImageDriver`.
- **Criterios de aceptación:**
  - `@grv/core` y `@grv/adapter-cloudflare` mantienen cero dependencias de binarios nativos.

### - [ ] `F5-12` Implementar `Search` (estilo Scout) con FTS5 e interfaces extensibles
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/orm`, `@grv/adapter-cloudflare`
- **Dependencias:** `F2-06`, `F2-11`
- **Descripción:** `static searchable = [...]` y `Product.search('teclado').paginate()` con:
  - Driver SQLite/D1 **FTS5** incluido por defecto (funciona tanto en Node SQLite como en Cloudflare D1).
  - Interfaz `SearchDriver` para Meilisearch, Algolia y `VectorizeSearchDriver` en `@grv/adapter-cloudflare`.
- **Criterios de aceptación:**
  - Mutaciones del modelo sincronizan el índice FTS5 y retornan resultados paginados.

### - [ ] `F5-13` Implementar `Str`, `Collection` (`collect()`) y Helpers puros
- **Prioridad:** `P1`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F0-03`
- **Descripción:** utilidades puras tree-shakeables 100% tipadas: `Str` (`slug`, `uuid`, `ulid`, `camel`, `snake`, `kebab`, `studly`, `mask`, `limit`, `random`), `collect(items)` (`groupBy`, `keyBy`, `pluck`, `unique`, `chunk`, `sortBy`, `sum`, `avg`) y helpers (`tap`, `retry`, `blank`, `filled`, `rescue`).
- **Criterios de aceptación:**
  - 100% cobertura unitaria y pruebas de tipos estrictos (`collect(users).pluck('email')`).
