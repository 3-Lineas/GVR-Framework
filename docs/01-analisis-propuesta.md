# 01 — Análisis Técnico de la Propuesta

Este documento analiza [propuesta_framework_edge_laravel.md](../propuesta_framework_edge_laravel.md) para identificar sus fortalezas, detectar inconsistencias o brechas antes de iniciar el desarrollo, incorporar el requisito de **arquitectura agnóstica de plataforma con instalación de Cloudflare vía CLI (estilo `vinext`)**, evaluar riesgos técnicos y fijar las Decisiones de Arquitectura iniciales (ADRs).

---

## 1. Fortalezas de la Propuesta

1. **Propuesta de valor bien diferenciada:** combina una DX probada (Laravel: Active Record, Facades, Pipelines, FormRequests, Policies, Artisan) con un diseño moderno basado en **Web Standards**, **Hono** y **React 19 SSR**.
2. **Decisión acertada de evitar RSC en v1:** React 19 SSR (`renderToReadableStream`) + protocolo estilo Inertia reduce drásticamente la complejidad de bundling y estado respecto a Next.js/RSC, manteniendo SSR real + navegación SPA.
3. **Alineación real con flujos AI-Native:** la regla `1 Route = 1 Handler` + `Actions` atómicas + `.grv/manifest.json` minimiza ambigüedad, evita archivos gigantes y facilita que humanos y agentes razonen sobre el sistema completo.
4. **Testing sin fricción desde el diseño:** al abstraer `RequestContext` y los drivers (`SqliteMemoryDriver`, `MemoryCache`, `MemoryStorage`, `FakeQueue`, `MemoryMail`), los tests corren en Vitest en milisegundos sin levantar Wrangler, Redis ni Docker.
5. **Portabilidad natural por diseño:** como casi todas las primitivas (Hono, `Request`/`Response`, `fetch`, Web Crypto API, `renderToReadableStream`, `AsyncLocalStorage`, interfaces de drivers) ya se basan en Web Standards, **desacoplar Cloudflare a un adaptador seleccionable en el CLI** hace al framework agnóstico sin sacrificar la integración nativa con Cloudflare Workers.

---

## 2. Inconsistencias y Brechas Detectadas en la Propuesta

Durante el análisis se identificaron puntos de nomenclatura y acoplamiento que se resuelven desde el diseño inicial:

| # | Hallazgo en la propuesta | Impacto si no se corrige | Resolución adoptada |
| :--- | :--- | :--- | :--- |
| 1 | **Acoplamiento duro a Cloudflare Workers en todo el core y CLI** (wrangler.toml obligatorio, bindings CF directos en core, `@cloudflare/vite-plugin` embebido en `@grv/react`). | Impide correr GRV en Node.js, Docker, Bun o cambiar de proveedor sin reescribir el framework. | **Arquitectura Agnóstica + Adaptadores estilo `vinext` (ADR-07):** `@grv/core`, `@grv/orm` y `@grv/react` son 100% agnósticos; el soporte de Cloudflare vive en `@grv/adapter-cloudflare` y se elige en el CLI (`pnpm create grv app --platform=cloudflare` o `grv adapter add cloudflare`). |
| 2 | **Nombres residuales `fw` / `.framework` / `framework.config.ts`** (Secciones 4, 13, 15 y 16) mezclados con `grv` / `.grv` / `grv.config.ts`. | Confusión en CLI, rutas de archivos generados y nombres de paquetes npm. | Estandarizar globalmente a **`grv`**, **`create-grv`**, **`.grv/manifest.json`** y **`grv.config.ts`** (ADR-01). |
| 3 | **Paquete `@grv/auth` mencionado en Sección 7**, pero omitido en la cabecera y en Sección 15 (donde Auth/RBAC vive en `@grv/core`). | Imports rotos y límites difusos entre módulos. | Mantener Auth/RBAC dentro de `@grv/core` (expuesto también como `@grv/core/auth`) y reservar paquetes adicionales para adaptadores `@grv/adapter-*` (ADR-02). |
| 4 | **DSL de esquemas `col` importado tanto de `@grv/orm` (Sec. 4) como de `@grv/core` (Sec. 5 y 11).** | Riesgo alto de dependencias circulares entre `@grv/core` y `@grv/orm`. | Centralizar `col` en `@grv/core` (módulo `schema` sin dependencias de runtime) y re-exportarlo en `@grv/orm` (ADR-03). |
| 5 | **Enrutamiento estático vs objeto tipado `webRoutes` (Sec. 6):** los ejemplos registran rutas con side-effects (`Route.get(...)`), pero React importa `webRoutes` con inferencia sin codegen. | Side-effects puros no permiten inferir el árbol tipado `webRoutes.orders.show.url({ order: 42 })` en TS puro. | Soportar una API declarativa/retornable (`export const webRoutes = ...`) con stripping en Vite para el bundle cliente (ADR-04). |
| 6 | **Estructura de proyecto usuario incompleta en Sección 13:** faltan directorios referenciados en otras secciones (`app/middlewares/`, `app/auth/`, `app/console/`, `app/exceptions/`, `app/mail/`, `app/notifications/`, `routes/channels.ts`). | El CLI (`make:*`) y el manifiesto tendrían destinos inconsistentes. | Documentar el árbol canónico completo en [02-arquitectura-y-paquetes.md](./02-arquitectura-y-paquetes.md). |
| 7 | **Hashing con `Scrypt` vía Web Crypto API (Sec. 8 y 12):** Web Crypto API soporta nativamente `PBKDF2`, `AES-GCM` y `HMAC`, pero **no** expone `scrypt` estándar en Workers. | Error en tiempo de ejecución en Cloudflare Workers. | Usar **PBKDF2-SHA256** sobre `crypto.subtle` como driver universal (funciona idéntico en Node LTS `v26.14.0`+, Bun, Deno y Workers), con interfaz `HashDriver` extensible. |
| 8 | **Alcance del MVP vs funcionalidades totales:** las secciones 5–12 abarcan ~25 subsistemas completos, mientras la Sección 16 resume un MVP en 4 fases. | Sobrecarga de alcance en las primeras iteraciones. | Dividir la hoja de ruta en **MVP funcional** (núcleo agnóstico + adaptadores Node y Cloudflare) y **v1.0 completa** (stdlib extendida y realtime). |

---

## 3. Riesgos Técnicos Clave y Mitigaciones

### R1. Divergencia de comportamiento entre Adaptadores (Node vs Cloudflare Workers)
- **Riesgo:** que una app funcione en `@grv/adapter-node` pero falle al cambiar a `@grv/adapter-cloudflare` (ej. por APIs de Node no soportadas en Workers, diferencias entre transacciones SQLite vs D1 `batch()`, o `waitUntil`).
- **Mitigación:**
  - Mantener `@grv/core`, `@grv/orm` y `@grv/react` estrictamente sobre **Web Standards** (cero imports de `fs`, `path`, `http` de Node en paquetes runtime).
  - Ejecutar una **Adapter Contract Test Suite** compartida en CI que corra las mismas pruebas de integración sobre `@grv/adapter-node` y `@grv/adapter-cloudflare` (Miniflare).

### R2. Aislamiento de contexto en concurrencia (`AsyncLocalStorage`)
- **Riesgo:** fugas de contexto entre requests concurrentes en V8 Isolates o Node async pools, o pérdida de contexto en streams SSR y `waitUntil`.
- **Mitigación:**
  - Usar `AsyncLocalStorage` (nativo en Node/Bun/Deno y habilitado con `nodejs_compat` por `@grv/adapter-cloudflare`).
  - Envolver todos los entrypoints (`fetch`, `queue`, `schedule`) dentro de `RequestContext.run(...)` en `createApp()`.
  - Tests obligatorios de concurrencia paralela (`Promise.all` con 50 requests simultáneos).

### R3. Limitaciones específicas de Cloudflare D1 y KV
- **Riesgo:** D1 no soporta transacciones interactivas largas (usa `batch()`) y tiene límite de parámetros bind por query; KV es eventualmente consistente a nivel global.
- **Mitigación:**
  - Diseñar `DB.transaction([...])` con semántica de lote compatible con `batch()` en D1 y `BEGIN/COMMIT` en SQLite/Postgres.
  - Chunking automático en cláusulas `IN (...)` del eager loading (`with()`).
  - Documentar consistencia de KV en sesiones/RBAC y soportar invalidación explícita.

### R4. Seguridad del Bundle Cliente (Vite Tree-Shaking / Stripping)
- **Riesgo:** filtración de código de `ServerAction`, `LiveAction`, `Handlers` o `Models` hacia el navegador al importar `routes/web.ts` o `actions/*` desde React.
- **Mitigación:**
  - Plugin Vite dedicado (`@grv/react/vite`) independiente de la plataforma que reemplace `ServerAction`/`LiveAction` y stripee imports de handlers en `routes/*` durante el build cliente.
  - Test automatizado en CI que inspecciona el bundle cliente final y falla si detecta código de servidor o `@grv/orm`.

### R5. Tipado estricto en Active Record y Relaciones Eloquent en TypeScript
- **Riesgo:** pérdida de inferencia o lentitud de `tsc` al tipar métodos estáticos heredados y `.with('orders')`.
- **Mitigación:**
  - Validar el patrón de tipos con un prototipo dedicado (`vitest --typecheck` / `expectTypeOf`) al inicio de la Fase 2 antes de escalar el QueryBuilder.

### R6. Cold starts y peso del bundle en Edge
- **Riesgo:** dependencias pesadas penalizan Workers y funciones serverless.
- **Mitigación:**
  - `@grv/core` y `@grv/orm` con cero dependencias pesadas y `"sideEffects": false`.
  - Drivers específicos de plataforma aislados exclusivamente dentro de cada `@grv/adapter-*`.

---

## 4. Decisiones de Arquitectura Iniciales (ADRs)

### ADR-01: Nomenclatura Única del Ecosistema
- **Decisión:** usar exclusivamente el prefijo **`grv`**: CLI `grv`, creador `create-grv`, configuración `grv.config.ts`, carpeta autogenerada `.grv/` (`.grv/manifest.json`), endpoints internos `/_grv/*` y paquetes `@grv/*`.

### ADR-02: Estructura de Paquetes (Núcleo + Adaptadores)
- **Decisión:** organizar el ecosistema en dos grupos limpios:
  - **Núcleo agnóstico (6 paquetes):** `@grv/core` (incluye módulo `auth` exportado también vía `@grv/core/auth`), `@grv/orm`, `@grv/react`, `@grv/testing`, `@grv/cli`, `create-grv`.
  - **Adaptadores de plataforma:** `@grv/adapter-node` (estándar Node.js / Docker) y `@grv/adapter-cloudflare` (Cloudflare Workers + bindings nativos), dejando abierto el patrón para `@grv/adapter-bun`, `@grv/adapter-deno` o `@grv/adapter-vercel`.

### ADR-03: Fuente Única de Verdad para `col` (Esquemas y Validación)
- **Decisión:** el DSL `col` vive en `@grv/core` (módulo `schema`, sin dependencias de HTTP ni DB) y se re-exporta desde `@grv/orm`, evitando dependencias circulares y garantizando un único lenguaje para modelos, `FormRequest`, `req.validate()`, `ServerAction` y `LiveAction`.

### ADR-04: Rutas Tipadas sin Codegen
- **Decisión:** `routes/web.ts` exporta un árbol declarativo tipado (`webRoutes`) que compila a Hono en servidor y se transforma en el build cliente vía `@grv/react/vite` para conservar solo `{ url(params), method }` con inferencia TypeScript nativa.

### ADR-05: Drivers de Base de Datos Agnósticos y Testing en Memoria
- **Decisión:** `@grv/orm` define el contrato `DatabaseDriver` y el generador SQL multi-dialecto (`sqlite`, `postgres`).
  - `SqliteMemoryDriver` vive en `@grv/testing` (y `@grv/orm/testing`) usando `node:sqlite` nativo de Node LTS `v26.14.0` (sin `node-gyp` ni compilación C++) para tests instantáneos en Vitest sin entrar jamás a bundles de producción.
  - `SqliteFileDriver` (sobre `node:sqlite` nativo) y `PostgresDriver` están disponibles para `@grv/adapter-node`.
  - `D1Driver` y `HyperdrivePostgresDriver` viven en `@grv/adapter-cloudflare`.

### ADR-06: Entrypoint Universal `createApp()` + Adaptación por Plataforma
- **Decisión:** `@grv/core` expone `createApp(config)` con una interfaz puramente Web-Standard (`fetch(request, runtimeCtx)`, `handleQueue(batch, runtimeCtx)`, `handleSchedule(cron, runtimeCtx)`), envolviendo cada ejecución en `RequestContext.run(...)`.
- Cada adaptador transforma `createApp()` en el entrypoint nativo de su plataforma:
  - `@grv/adapter-node`: servidor HTTP Node (`@hono/node-server`) + worker de colas/cron en proceso o externo.
  - `@grv/adapter-cloudflare`: export estándar de Worker `{ fetch, queue, scheduled }` conectado a bindings `env`.

### ADR-07: Arquitectura Agnóstica e Instalación de Plataforma vía CLI (estilo `vinext`)
- **Decisión:** el framework es **100% agnóstico de plataforma por defecto**. El usuario elige su plataforma destino a través del CLI sin cambiar su código de negocio:
  1. **Al crear la aplicación:**
     - Interactivo: `pnpm create grv my-app` pregunta la plataforma (`Node.js / Docker` o `Cloudflare Workers`).
     - No interactivo: `pnpm create grv my-app --platform=cloudflare` o `--platform=node`.
  2. **En una aplicación existente (migración o adopción posterior, estilo `vinext init --platform=cloudflare`):**
     - `grv adapter add cloudflare` instala `@grv/adapter-cloudflare`, configura `adapter: cloudflare(...)` en `grv.config.ts`, conecta el plugin en `vite.config.ts`, genera `wrangler.toml` y habilita `grv deploy` hacia Cloudflare Workers.
     - `grv adapter add node` (o cambiar de adaptador) permite mover la misma app entre Node/Docker y Cloudflare tocando únicamente la configuración del adaptador.
- **Consecuencia clave:** `wrangler`, `@cloudflare/vite-plugin` y `wrangler.toml` **no existen** en un proyecto GRV a menos que el usuario haya elegido/instalado `@grv/adapter-cloudflare`.
