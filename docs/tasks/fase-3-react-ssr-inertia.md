# Fase 3 — `@grv/react`: React 19 SSR Agnóstico, Protocolo Inertia y Server Actions

**Objetivo:** implementar el motor de React 19 SSR streaming (`renderToReadableStream`), protocolo Inertia, `SharePropsMiddleware`, `useForm`, `defer()`, rutas tipadas sin codegen y `ServerAction` + `useAction()` de forma **100% agnóstica de plataforma** sobre Vite, conectando la integración de bundling específica en `@grv/adapter-node` (Vite SSR estándar) y `@grv/adapter-cloudflare` (`@cloudflare/vite-plugin`).

**Criterio de salida:** la misma aplicación full-stack renderiza React 19 en streaming, navega vía Inertia, usa `webRoutes` tipados y ejecuta `ServerAction` tanto en `@grv/adapter-node` como en `@grv/adapter-cloudflare`, sin filtrar código servidor al bundle del navegador.

---

## Tareas

### - [ ] `F3-01` Implementar plugin Vite agnóstico base `grv()` en `@grv/react/vite`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F1-02`
- **Descripción:** crear el plugin `grv()` en `@grv/react/vite` que:
  - Lee `grv.config.ts`, carga `@vitejs/plugin-react` e inyecta automáticamente los `vitePlugins()` del `GrvAdapter` activo (Node o Cloudflare).
  - Resuelve páginas automáticamente desde `app/pages/**/*.tsx`.
  - Genera manifiesto de assets cliente (JS/CSS hashed) consumible por el SSR renderer en cualquier plataforma.
- **Criterios de aceptación:**
  - `vite.config.ts` en el proyecto usuario es idéntico independientemente de la plataforma (`plugins: [grv()]`).

### - [ ] `F3-02` Conectar plugins Vite de plataforma en `@grv/adapter-node` y `@grv/adapter-cloudflare`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F1-03`, `F3-01`
- **Descripción:**
  - `@grv/adapter-node`: configurar Vite SSR dev middleware + build de servidor Node (`dist/server/`) + servicio de assets estáticos (`dist/client/`).
  - `@grv/adapter-cloudflare`: integrar `@cloudflare/vite-plugin` + Cloudflare Workers Static Assets dentro de `cloudflare().vitePlugins()`, manteniendo `@grv/react` libre de dependencias de Cloudflare.
- **Criterios de aceptación:**
  - `examples/starter-node` y `examples/starter-cloudflare` compilan y corren HMR con `vite.config.ts` mínimo.

### - [ ] `F3-03` Implementar motor React 19 SSR Streaming (`renderToReadableStream`) agnóstico
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`, `@grv/core`
- **Dependencias:** `F3-01`
- **Descripción:** implementar `ViewRenderer` usando la API Web Standard `renderToReadableStream` (`react-dom/server.edge` en `workerd` y `react-dom/server` web stream en Node LTS `v26.14.0`+), shell HTML configurable (`app/pages/root.tsx` o default), serialización segura anti-XSS del estado inicial y manejo de errores en stream.
- **Criterios de aceptación:**
  - La primera carga devuelve HTML completo en streaming e hidrata en React 19 sin *hydration warnings* en ambos adaptadores.

### - [ ] `F3-04` Implementar protocolo estilo Inertia (Servidor + Cliente)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F3-03`
- **Descripción:** implementar protocolo completo:
  - Header `X-Inertia: true` devolviendo JSON `{ component, props, url, version }`.
  - Versionado (`X-Inertia-Version` + `409 Conflict` con `X-Inertia-Location`).
  - Recargas parciales (`X-Inertia-Partial-Data`, `X-Inertia-Partial-Component`).
  - Router cliente con History API (`pushState`, `popstate`), preservación de scroll/estado, barra de progreso y `<Link>`.
- **Criterios de aceptación:**
  - Navegación con `<Link>` transfiere solo JSON sin recargar la página; redirects `303` funcionan tras mutaciones.

### - [ ] `F3-05` Implementar `SharePropsMiddleware` y hook `usePage()` con tipado global
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/react`
- **Dependencias:** `F1-06`, `F1-10`, `F3-04`
- **Descripción:** clase base `ShareProps` (valores eager y funciones lazy), fusión con props de página y errores de validación, y module augmentation `GrvSharedProps` para autocompletado total en `usePage().props`.
- **Criterios de aceptación:**
  - `const { auth, flash } = usePage().props` ofrece tipado estricto sin cast manual.

### - [ ] `F3-06` Implementar hook `useForm()` integrado con validación y CSRF
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F1-11`, `F3-04`, `F3-05`
- **Descripción:** crear `useForm(initialValues)` con `data`, `setData`, `errors`, `processing`, `isDirty`, `wasSuccessful`, `reset`, `clearErrors`, envío automático de `X-XSRF-TOKEN`, soporte `multipart/form-data` para archivos e integración con `form.submit(webRoutes.orders.store())`.
- **Criterios de aceptación:**
  - Errores de `FormRequest` pueblan `form.errors` automáticamente preservando los inputs del usuario.

### - [ ] `F3-07` Implementar props diferidas (`defer()`) y carga asíncrona no bloqueante
- **Prioridad:** `P1`
- **Paquetes:** `@grv/core`, `@grv/react`
- **Dependencias:** `F3-04`
- **Descripción:** helper `defer(() => slowQuery(), { group? })` y componente `<Deferred data="stats" fallback={<Skeleton />}>` disparando recarga parcial automática tras el primer render.
- **Criterios de aceptación:**
  - Props lentas no retrasan el TTFB inicial y se hidratan al resolverse.

### - [ ] `F3-08` Implementar transformación Vite de stripping para Rutas Tipadas sin Codegen
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F1-05`, `F3-01`
- **Descripción:** en el build cliente, transformar `routes/web.ts` y `routes/api.ts` eliminando imports de `Handlers`, `Middlewares`, `Models` y `Actions`, conservando solo los descriptores `{ url(params), method }`.
- **Criterios de aceptación:**
  - `<Link href={webRoutes.orders.show.url({ order: 42 })}>` compila con tipos estrictos.
  - Inspección automatizada del bundle cliente confirma 0 bytes de código de `Handlers` o `@grv/orm`.

### - [ ] `F3-09` Implementar `ServerAction` en backend y endpoint RPC `/_grv/actions/<id>`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-04`, `F1-06`, `F1-08`, `F1-11`
- **Descripción:** clase base `ServerAction` (`static middleware`, `static can`, `static schema`) con endpoint automático `POST /_grv/actions/<actionId>` protegido por CSRF, middlewares, autorización y validación `col`.
- **Criterios de aceptación:**
  - Rechaza requests sin CSRF (`419`), sin autenticación (`401`), sin permiso (`403`) o con payload inválido (`422`).

### - [ ] `F3-10` Implementar transformación Vite de `ServerAction` y hook `useAction()` en React
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F3-01`, `F3-09`
- **Descripción:** en el build cliente, reemplazar clases que extienden `ServerAction` por stubs RPC ligeros `{ __actionId }` eliminando `execute()` e imports de servidor; implementar `useAction(ToggleFavorite)` con inferencia exacta de entrada y retorno.
- **Criterios de aceptación:**
  - Test de seguridad sobre el bundle cliente verifica cero filtración de lógica servidor en ambos adaptadores (Node y Cloudflare).

### - [ ] `F3-11` Integrar páginas de error React (`Errors/404`, `Errors/403`, `Errors/500`)
- **Prioridad:** `P1`
- **Paquetes:** `@grv/react`, `@grv/core`
- **Dependencias:** `F1-12`, `F3-03`
- **Descripción:** conectar `ExceptionHandler` con `ViewRenderer` para renderizar páginas React de error en rutas `web` preservando el status HTTP correcto y con fallback incorporado.
- **Criterios de aceptación:**
  - Rutas inexistentes devuelven `404` renderizando `Errors/404.tsx` tanto en SSR como en navegación SPA.
