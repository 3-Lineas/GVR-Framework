# 03 — Hoja de Ruta de GRV Framework

Esta hoja de ruta desglosa la construcción completa de **GRV Framework** en **8 fases incrementales (Fase 0 a Fase 7)** con arquitectura **agnóstica de plataforma** y adaptadores seleccionables desde el CLI (`@grv/adapter-node` por defecto y `@grv/adapter-cloudflare` estilo `vinext`).

---

## 1. Visión General de Fases e Hitos

```mermaid
flowchart LR
    F0["Fase 0<br/>Fundaciones"] --> F1["Fase 1<br/>Core Agnóstico<br/>+ GrvAdapter"]
    F1 --> F2["Fase 2<br/>ORM Eloquent<br/>Multi-Driver"]
    F1 --> F3["Fase 3<br/>React 19 SSR<br/>+ Inertia"]
    F2 --> F3
    F1 --> F4["Fase 4<br/>Auth + RBAC"]
    F2 --> F4
    F3 --> F4
    F1 --> F5["Fase 5<br/>Baterías Core<br/>+ Drivers Platform"]
    F2 --> F5
    F4 --> F5
    F3 --> F6["Fase 6<br/>Realtime + Live"]
    F4 --> F6
    F5 --> F6
    F2 --> F7["Fase 7<br/>CLI --platform<br/>+ Testing + Release"]
    F3 --> F7
    F5 --> F7
    F6 --> F7
```

### Alineación con los Hitos del MVP

| Corte de Lanzamiento | Fases incluidas | Qué puede hacer un desarrollador al finalizar |
| :--- | :--- | :--- |
| **Milestone 1 — Core Agnóstico + Adapters Base** | Fase 0 + Fase 1 | Crear rutas, middlewares, handlers atómicos, actions, pipelines, validación con `col`, sesiones y CSRF, ejecutando la **misma app** en Vitest, Node.js (`@grv/adapter-node`) y Cloudflare Workers (`@grv/adapter-cloudflare`). |
| **Milestone 2 — Data Layer Multi-Driver** | Fase 2 | Definir modelos Eloquent tipados, relaciones con eager loading seguro y migraciones corriendo sobre `SqliteMemoryDriver` (tests), SQLite/Postgres (Node) y D1 (Cloudflare). |
| **Milestone 3 — Full-Stack SSR Agnóstico** | Fase 3 | Renderizar páginas React 19 en streaming vía Vite en Node o Cloudflare Workers, navegar vía protocolo Inertia, compartir props globales, usar rutas tipadas sin codegen e invocar `ServerAction`. |
| **Milestone 4 — MVP Completo estilo `vinext`** | Fase 4 + Fase 5 (Bloque 5A: Cache, Storage, Queue, Schedule, Mail en Node y Cloudflare) + Fase 7 (CLI `grv`, `create-grv --platform=node\|cloudflare`, `grv adapter add cloudflare`, `.grv/manifest.json`) | Ejecutar `pnpm create grv mi-app --platform=node` o `--platform=cloudflare` (o migrar después con `grv adapter add cloudflare`), desarrollar una app SaaS completa "Laravel Way" asistida por IA y desplegarla en su plataforma objetivo. |
| **Release v1.0 — Ecosistema Completo** | Fase 5 (Bloque 5B: Notifications, Events, Http, RateLimiter, Image, Search, Str/Collections) + Fase 6 (Broadcasting/Echo + LiveAction) + Fase 7 (pulido, docs y publicación npm) | Framework completo con todas las baterías incluidas, tiempo real reactivo, paridad verificada entre adaptadores y publicación en npm. |

---

## 2. Detalle de Cada Fase

### Fase 0 — Fundaciones y Monorepo
- **Objetivo:** dejar listo el monorepo (`pnpm` + `Turborepo`) con los paquetes núcleo y los dos adaptadores iniciales (`@grv/adapter-node` y `@grv/adapter-cloudflare`), Vitest multi-entorno (Node, typecheck y Miniflare/Workers) y dos apps de verificación (`examples/starter-node` y `examples/starter-cloudflare`).
- **Criterio de salida:** `pnpm build`, `pnpm typecheck`, `pnpm test` y `pnpm lint` pasan en verde y ambos starters responden en local.
- **Tareas:** [fase-0-fundaciones.md](./tasks/fase-0-fundaciones.md)

### Fase 1 — `@grv/core` Agnóstico + Contrato `GrvAdapter`
- **Objetivo:** construir el motor Web-Standard (`RequestContext`, `createApp()`, adaptador Hono, `Route`, Middlewares, `Handler` 1-a-1, `Action`, `Pipeline`, `col`, `FormRequest`, `Session`, CSRF, Error Handling, `Log`), definir el contrato `GrvAdapter` e implementar los entrypoints HTTP base en `@grv/adapter-node` y `@grv/adapter-cloudflare`.
- **Criterio de salida:** la misma app de prueba pasa tests de concurrencia en Vitest y corre sin cambios tanto con `@grv/adapter-node` como con `@grv/adapter-cloudflare`.
- **Tareas:** [fase-1-core-y-http.md](./tasks/fase-1-core-y-http.md)

### Fase 2 — `@grv/orm`: ORM Eloquent Tipado Multi-Driver y Migraciones
- **Objetivo:** implementar el ORM propio en 3 capas (`DatabaseDriver`, `QueryBuilder<T>`, `Model`), relaciones con eager loading anti-N+1, timestamps/softDeletes, transacciones compatibles con `batch()`, Route Model Binding, migraciones y drivers para cada target (`SqliteMemoryDriver` en testing, `SqliteFileDriver`/`PostgresDriver` en Node y `D1Driver`/`HyperdriveDriver` en Cloudflare).
- **Criterio de salida:** CRUD completo con relaciones, paginación y migraciones pasa la *DatabaseDriver Contract Suite* sobre Memoria, SQLite Node y Cloudflare D1 local.
- **Tareas:** [fase-2-orm-eloquent.md](./tasks/fase-2-orm-eloquent.md)

### Fase 3 — `@grv/react`: React 19 SSR Agnóstico, Inertia y Server Actions
- **Objetivo:** construir el renderer React 19 SSR streaming (`renderToReadableStream`) y plugin Vite agnóstico (`@grv/react/vite`), delegando la capa específica de servidor al adaptador (Vite SSR estándar en `@grv/adapter-node` y `@cloudflare/vite-plugin` en `@grv/adapter-cloudflare`). Completar protocolo Inertia, `SharePropsMiddleware`, `useForm`, `defer()`, rutas tipadas sin codegen y `ServerAction` + `useAction()`.
- **Criterio de salida:** app full-stack renderizando SSR streaming, navegando vía Inertia y ejecutando `ServerAction` en ambos adaptadores, con test de seguridad verificando cero código servidor en el bundle cliente.
- **Tareas:** [fase-3-react-ssr-inertia.md](./tasks/fase-3-react-ssr-inertia.md)

### Fase 4 — Autenticación, Sesiones Avanzadas y RBAC/Policies
- **Objetivo:** implementar `Crypt` (Web Crypto AES-256-GCM), `Hash` (Web Crypto PBKDF2 + timing-safe), `Auth` (`web` y `api` JWT/PAT), `definePermissions()`, cache de permisos sobre `CacheDriver` (KV en Cloudflare, Memory/Redis en Node), `Policy` + `Gate`, `.can()`/`.role()` en rutas y `<Can>` en React.
- **Criterio de salida:** flujo completo de autenticación y autorización por roles, permisos y Policies funcionando idénticamente en Node y Cloudflare Workers.
- **Tareas:** [fase-4-auth-y-rbac.md](./tasks/fase-4-auth-y-rbac.md)

### Fase 5 — Baterías Incluidas (Contratos Core + Drivers Node & Cloudflare)
- **Objetivo:** implementar las Facades sobre contratos agnósticos en `@grv/core`, sus fakes en `@grv/testing`, drivers self-hosted en `@grv/adapter-node` y drivers nativos en `@grv/adapter-cloudflare`:
  - **Bloque 5A (Núcleo MVP):** `Cache`, `Storage`, `Queue`/`Job`, `Schedule`, `Mail`.
  - **Bloque 5B (Stdlib v1.0):** `Notification`, `Event`, `Http` Client, `RateLimiter`, `Image`, `Search`, `Str`, `Collection` y helpers.
- **Criterio de salida:** cada Facade pasa su suite de contrato en memoria, en `@grv/adapter-node` y en `@grv/adapter-cloudflare`.
- **Tareas:** [fase-5-baterias-edge.md](./tasks/fase-5-baterias-edge.md)

### Fase 6 — Realtime, Broadcasting y Live Actions
- **Objetivo:** construir `Broadcast` (protocolo Pusher/Reverb/Ably sobre `fetch` + Web Crypto HMAC), autorización de canales en `routes/channels.ts`, `useEcho` y `usePresence` en React, y `LiveAction` + `useLiveAction` disparados por mutaciones del ORM. (100% agnóstico de plataforma).
- **Criterio de salida:** mutar un modelo actualiza automáticamente los clientes React suscritos vía `useLiveAction` tanto corriendo en Node como en Cloudflare Workers.
- **Tareas:** [fase-6-realtime-y-live.md](./tasks/fase-6-realtime-y-live.md)

### Fase 7 — Testing Suite, CLI `grv` con Selector `--platform`, AI-Native y Release
- **Objetivo:** consolidar `@grv/testing`, `@grv/cli` (`dev`, `build`, `deploy`, `migrate`, `make:*`, `route:list`, `inspect`, **`grv adapter add <platform>`**), `.grv/manifest.json`, `templates/default` agnóstico y `create-grv` con selector interactivo y flag `--platform=node|cloudflare` (estilo `vinext`), más documentación y publicación npm.
- **Criterio de salida:** tanto `pnpm create grv app-node --platform=node` como `pnpm create grv app-cf --platform=cloudflare` (y convertir `app-node` con `grv adapter add cloudflare`) pasan pruebas E2E completas sin intervención manual.
- **Tareas:** [fase-7-cli-testing-release.md](./tasks/fase-7-cli-testing-release.md)

---

## 3. Regla de Trabajo Transversal

- **Paridad multi-plataforma desde el día 1:** cada fase verifica que los paquetes núcleo no introduzcan imports exclusivos de Node ni de Cloudflare.
- **Testing y CLI incrementales:** `setupTestApp()` arranca en Fase 1 y el ejecutor de migraciones en Fase 2; Fase 7 consolida la DX pública final.
- **Criterio de calidad por tarea:** ninguna tarea se cierra sin pruebas en Vitest y `tsc --noEmit` limpio.
