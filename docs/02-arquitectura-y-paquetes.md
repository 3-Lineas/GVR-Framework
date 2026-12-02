# 02 — Arquitectura del Monorepo, Adaptadores y Paquetes

Este documento define la organización técnica del repositorio interno de **GRV Framework**, el contrato de adaptadores (`GrvAdapter`) que lo hace agnóstico de plataforma (estilo `vinext`), el grafo de dependencias entre paquetes `@grv/*` y la estructura canónica de una aplicación usuario.

---

## 1. Estructura del Repositorio del Framework (Monorepo)

El framework se desarrolla en un monorepo gestionado con **pnpm workspaces** y **Turborepo**:

```text
GRV-Framework/
├── docs/                           # Documentación técnica, hoja de ruta y backlog de tareas
├── packages/
│   ├── core/                       # @grv/core — Runtime Web-Standard (Hono), RequestContext, Router, Handlers, Actions, Pipelines, Schema (col), Auth/RBAC, Contratos de Drivers & GrvAdapter, Facades & Stdlib
│   ├── orm/                        # @grv/orm — Model Active Record, QueryBuilder tipado, Relaciones, Dialectos SQL, Migraciones
│   ├── react/                      # @grv/react — React 19 SSR streaming (agnóstico), Protocolo Inertia, Plugin Vite base (SSR + strip server), Hooks cliente
│   ├── adapter-node/               # @grv/adapter-node — Adaptador estándar Node.js / Docker (HTTP server, Vite SSR, SQLite/Postgres, FS/S3, Redis/Memory, Cron)
│   ├── adapter-cloudflare/         # @grv/adapter-cloudflare — Adaptador Cloudflare Workers (@cloudflare/vite-plugin, wrangler.toml sync, D1, KV, R2, Queues, Cron, CF Images, Rate Limiter, Vectorize)
│   ├── testing/                    # @grv/testing — setupTestApp(), drivers en memoria, HTTP/Inertia test client, actingAs(), fakes y assertions
│   ├── cli/                        # @grv/cli — Binario `grv` (dev, build, deploy, migrate, make:*, route:list, inspect, adapter add)
│   └── create-grv/                 # create-grv — Scaffolder interactivo con selector `--platform=node|cloudflare` (`pnpm create grv my-app`)
├── templates/
│   └── default/                    # Boilerplate base limpio y 100% agnóstico (los adaptadores añaden su config específica)
├── examples/
│   ├── starter-node/               # App de verificación sobre @grv/adapter-node
│   └── starter-cloudflare/         # App de verificación sobre @grv/adapter-cloudflare (Miniflare / Wrangler)
├── package.json                    # Scripts root (build, test, typecheck, lint, dev)
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json
```

---

## 2. Grafo de Dependencias entre Paquetes

El grafo de dependencias es estrictamente acíclico (DAG) y aísla por completo el código específico de cada proveedor cloud en los paquetes `adapter-*`:

```mermaid
flowchart BT
    Core["@grv/core<br/>(100% Agnóstico)"]
    Orm["@grv/orm"]
    React["@grv/react"]
    NodeAdp["@grv/adapter-node"]
    CfAdp["@grv/adapter-cloudflare"]
    Testing["@grv/testing"]
    Cli["@grv/cli"]
    Create["create-grv"]

    Orm --> Core
    React --> Core
    NodeAdp --> Core
    NodeAdp --> Orm
    NodeAdp --> React
    CfAdp --> Core
    CfAdp --> Orm
    CfAdp --> React
    Testing --> Core
    Testing --> Orm
    Cli --> Core
    Cli --> Orm
    Cli --> React
    Create -.->|"instala según --platform"| NodeAdp
    Create -.->|"instala según --platform"| CfAdp
```

### Reglas de frontera entre paquetes

1. **`@grv/core` es 100% agnóstico de plataforma y no importa `@grv/orm`, `@grv/react` ni ningún `adapter-*`:**
   - Solo depende de Web Standards (`Request`, `Response`, `fetch`, `crypto.subtle`, `ReadableStream`, `AsyncLocalStorage`) y Hono.
   - Define todos los contratos de drivers (`DatabaseDriver`, `CacheDriver`, `StorageDriver`, `QueueDriver`, `SessionDriver`, `ScheduleDriver`, `MailDriver`, `BroadcastDriver`, `RateLimiterDriver`, `ImageDriver`, `SearchDriver`) y el contrato **`GrvAdapter`**.
   - Implementa el DSL `col` y el módulo `auth` (`@grv/core/auth`).
2. **`@grv/orm` depende únicamente de `@grv/core`:**
   - Opera contra el contrato `DatabaseDriver` leído desde `RequestContext`.
   - Re-exporta `col` desde `@grv/core`.
   - No importa APIs de Cloudflare D1 ni binarios nativos en su entrypoint principal.
3. **`@grv/react` depende únicamente de `@grv/core` (`react` y `react-dom` como peerDependencies):**
   - Usa `renderToReadableStream` (Web Standard compatible con Node, Bun, Deno y Workers) y **Vite** genérico (no depende directamente de `@cloudflare/vite-plugin`).
   - Entrypoints separados: `@grv/react` (cliente + SSR), `@grv/react/server` (renderer SSR/Inertia), `@grv/react/vite` (plugin Vite agnóstico para páginas, stripping de `routes/*`, `ServerAction` y `LiveAction`).
4. **`@grv/adapter-node` y `@grv/adapter-cloudflare` implementan `GrvAdapter`:**
   - Encapsulan toda la integración con la plataforma (plugins de Vite específicos, drivers de infraestructura, generación de archivos como `wrangler.toml` o `Dockerfile`, y hooks del CLI para `dev`, `build`, `deploy` y `migrate`).
5. **`@grv/cli` delega operaciones de infraestructura al adaptador configurado en `grv.config.ts`:**
   - Comandos agnósticos (`make:*`, `route:list`, `inspect`, `adapter add`) viven en `@grv/cli`.
   - Comandos ligados al target (`dev`, `build`, `deploy`, `migrate --remote`) invocan los hooks del `GrvAdapter` activo.

---

## 3. El Contrato `GrvAdapter` (Patrón estilo `vinext`)

Cada plataforma implementa una única interfaz `GrvAdapter` registrada en `grv.config.ts`:

```ts
// Ejemplo de grv.config.ts — proyecto Node / Docker
import { defineConfig } from '@grv/core'
import { node } from '@grv/adapter-node'

export default defineConfig({
  name: 'mi-app',
  adapter: node({
    port: 3000,
    database: { driver: 'sqlite', path: './database/app.sqlite' }, // o 'postgres'
    storage: { driver: 'local', root: './storage' },               // o 's3'
  }),
})
```

```ts
// Ejemplo de grv.config.ts — proyecto Cloudflare Workers
// Generado automáticamente con `pnpm create grv mi-app --platform=cloudflare`
// o agregado a un proyecto existente con `grv adapter add cloudflare`
import { defineConfig } from '@grv/core'
import { cloudflare } from '@grv/adapter-cloudflare'

export default defineConfig({
  name: 'mi-app',
  adapter: cloudflare({
    d1: { binding: 'DB' },
    kv: { binding: 'CACHE' },
    r2: { binding: 'STORAGE' },
    queues: { binding: 'JOBS' },
  }),
})
```

### Responsabilidades del contrato `GrvAdapter`

| Capacidad | Qué hace `@grv/adapter-node` | Qué hace `@grv/adapter-cloudflare` |
| :--- | :--- | :--- |
| **`resolveDrivers(runtimeEnv)`** | Conecta SQLite/Postgres, Memory/Redis Cache, Local FS/S3 Storage, In-Process/Redis Queue, Node Cron. | Conecta bindings nativos: D1/Hyperdrive, KV/Cache API, R2, CF Queues, Cron Triggers, CF Images, CF Rate Limiter, Vectorize. |
| **`createEntrypoint(app)`** | Exporta servidor HTTP Node (`@hono/node-server`) + scheduler/worker. | Exporta Worker estándar `{ fetch, queue, scheduled }` envolviendo `app` en `RequestContext`. |
| **`vitePlugins()`** | Vite SSR estándar para Node + assets estáticos. | `@cloudflare/vite-plugin` + Workers Static Assets. |
| **`syncConfig(project)`** | Opcionalmente valida `.env` / genera config de producción (`Dockerfile` opcional). | Genera/sincroniza `wrangler.toml` (`nodejs_compat`, bindings D1/KV/R2/Queues, `[triggers] crons`). |
| **`cli.dev / build / deploy`** | Levanta Vite dev server + Node runtime; compila `dist/server.js` + assets. | Levanta Vite + Wrangler/Workers local con D1/KV/R2 locales; compila y despliega con Wrangler (`grv deploy`). |
| **`cli.migrate(opts)`** | Ejecuta migraciones contra SQLite/Postgres local o `DATABASE_URL`. | Ejecuta migraciones contra D1 local o remoto (`--remote`). |
| **`scaffold(projectDir)`** | Instala `@grv/adapter-node` y configura `grv.config.ts` + `vite.config.ts`. | Instala `@grv/adapter-cloudflare` + `wrangler`, configura `grv.config.ts` + `vite.config.ts` y genera `wrangler.toml` + `.dev.vars`. |

---

## 4. Arquitectura Interna del Runtime

```mermaid
flowchart LR
    subgraph Platform["Adaptador Activo (@grv/adapter-node | @grv/adapter-cloudflare | ...)"]
        Entry["HTTP / Queue / Cron Entrypoint"]
        Drivers["Drivers de Plataforma (DB, Cache, Storage, Queue, Cron...)"]
    end

    Entry --> Core["createApp() + RequestContext.run()"]
    Drivers --> Core
    Core --> Router["Hono Adapter + Route Registry"]
    Router --> MW["Middlewares (Session, CSRF, Auth, RBAC, Throttle, ShareProps)"]
    MW --> Handler["Atomic Handler (1 Route = 1 Handler)"]
    Handler --> Actions["Actions / Pipeline"]
    Actions --> Facades["Facades (@grv/core)"]
    Actions --> Models["Models (@grv/orm)"]
    Handler --> Resp["Response (React 19 SSR/Inertia, Redirect, JSON, Stream)"]
```

---

## 5. Estructura Canónica de un Proyecto Usuario

La estructura de negocio es **idéntica sin importar la plataforma elegida**. Solo cambian el adaptador instalado en `package.json`, el bloque `adapter` en `grv.config.ts` y los archivos propios de la plataforma (ej. `wrangler.toml` únicamente si se usa `@grv/adapter-cloudflare`):

```text
mi-app/
├── app/
│   ├── actions/            # Lógica atómica reutilizable (1 archivo = 1 Action)
│   ├── auth/
│   │   └── permissions.ts  # Definición tipada de roles y permisos (definePermissions)
│   ├── console/
│   │   └── schedule.ts     # Tareas programadas (Cron agnóstico -> Node Cron o CF Cron Triggers)
│   ├── exceptions/
│   │   └── Handler.ts      # Manejo centralizado de errores HTTP / dominio
│   ├── handlers/           # 1 Route = 1 Handler
│   ├── jobs/               # Jobs asíncronos (Queue agnóstica -> In-Process/Redis o CF Queues)
│   ├── mail/               # Clases Mailable + templates React en pages/Emails/
│   ├── middlewares/        # Middlewares custom y SharePropsMiddleware.ts
│   ├── models/             # Modelos Eloquent (extends Model)
│   ├── notifications/      # Notificaciones multicanal (mail, database, webhook...)
│   ├── pages/              # Vistas React (SSR + Inertia) y páginas de error (Errors/404.tsx)
│   ├── policies/           # Policies puras de autorización (OrderPolicy.ts)
│   └── requests/           # FormRequests (autorización + validación)
├── database/
│   ├── migrations/         # Migraciones numeradas (SchemaBuilder / SQL)
│   └── seeders/            # Seeders opcionales
├── routes/
│   ├── web.ts              # Rutas SSR / Inertia (con CSRF + Session + ShareProps)
│   ├── api.ts              # Rutas JSON stateless / JWT / PAT
│   └── channels.ts         # Autorización de canales privados y de presencia (Broadcast)
├── tests/                  # Tests con Vitest + @grv/testing
├── .grv/
│   └── manifest.json       # Manifiesto autogenerado para IA (rutas, modelos, acciones, tablas, plataforma)
├── grv.config.ts           # Configuración única (incluye `adapter: node(...)` o `adapter: cloudflare(...)`)
├── vite.config.ts          # Usa plugin `grv()` que carga automáticamente los plugins del adaptador activo
├── wrangler.toml           # SOLO presente cuando se elige/instala `--platform=cloudflare`
├── tsconfig.json
└── package.json            # Depende de @grv/core, @grv/orm, @grv/react, @grv/cli + el @grv/adapter-* elegido
```

---

## 6. Estrategia de Exportaciones y Compatibilidad Multi-Runtime

Todos los paquetes núcleo (`@grv/core`, `@grv/orm`, `@grv/react`) deben cumplir:
- **ESM puro** (`"type": "module"`) con declaraciones `.d.ts` y `"sideEffects": false`.
- **Condiciones de exportación explícitas** (`"workerd"`, `"browser"`, `"node"`, `"default"`).
- **Cero dependencias de APIs exclusivas de Node o Cloudflare** en los entrypoints runtime núcleo (solo Web Standards + `node:async_hooks` soportado universalmente en Node LTS `v26.14.0`+, Bun, Deno y Workers con `nodejs_compat`).
