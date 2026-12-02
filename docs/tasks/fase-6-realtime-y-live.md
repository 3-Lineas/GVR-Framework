# Fase 6 — Realtime, Broadcasting y Live Actions

**Objetivo:** implementar la capa de **Broadcasting** en backend (compatible con protocolo Pusher, Reverb, Ably o servidor WebSocket propio del ecosistema *Groove*), autorización de canales privados/presencia (`routes/channels.ts`), hooks `useEcho` y `usePresence` en React, y consultas reactivas `LiveAction` + `useLiveAction`. Esta fase es **100% agnóstica de plataforma** (solo usa `fetch`, Web Crypto HMAC y WebSocket estándar).

> **Recordatorio de alcance:** el servidor WebSocket tipo Pusher en Cloudflare Durable Objects es un proyecto independiente del ecosistema *Groove*. GRV provee únicamente la capa cliente/servidor de Broadcasting y Live Actions.

**Criterio de salida:** mutar un modelo ORM (`create`, `save`, `delete`) dispara una señal ligera de invalidación por `Broadcast` y actualiza automáticamente los componentes React suscritos vía `useLiveAction`, funcionando idénticamente en Node y Cloudflare Workers.

---

## Tareas

### - [ ] `F6-01` Implementar contrato `BroadcastDriver` y Facade `Broadcast`
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/testing`
- **Dependencias:** `F1-01`, `F4-01`
- **Descripción:**
  - Facade `Broadcast.to(channelOrChannels).emit(eventName, payload)`.
  - `PusherProtocolDriver` sobre `fetch` + firma HMAC-SHA256 con Web Crypto API (compatible con Pusher, Laravel Reverb, Soketi y servidores propios compatibles con el protocolo Pusher).
  - Interfaz extensible para `AblyDriver` y `FakeBroadcastDriver` (`Broadcast.assertEmitted`).
- **Criterios de aceptación:**
  - Publica eventos HTTP al broker sin dependencias nativas de Node.

### - [ ] `F6-02` Implementar autorización de canales privados y de presencia (`routes/channels.ts`)
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-05`, `F4-03`, `F6-01`
- **Descripción:**
  - `Broadcast.channel('orders.:orderId', async (user, { orderId }) => boolean)`
  - `Broadcast.presence('room.:roomId', async (user, { roomId }) => memberInfo | false)`
  - Endpoint automático `POST /_grv/broadcasting/auth` protegido por autenticación y CSRF devolviendo `{ auth, channel_data? }` firmado o `403`.
- **Criterios de aceptación:**
  - Usuario no autorizado recibe `403` al intentar suscribirse a un canal privado.

### - [ ] `F6-03` Implementar cliente WebSocket Echo y hooks `useEcho` / `usePresence` en `@grv/react`
- **Prioridad:** `P2`
- **Paquetes:** `@grv/react`
- **Dependencias:** `F3-04`, `F6-02`
- **Descripción:** cliente WebSocket ligero (protocolo Pusher) con reconexión automática, heartbeat, auth contra `/_grv/broadcasting/auth` y hooks SSR-safe (`useEcho(channel).listen(...)`, `usePresence(channel)`).
- **Criterios de aceptación:**
  - SSR nunca abre WebSockets en servidor; desmontar componentes libera suscripciones sin fugas.

### - [ ] `F6-04` Implementar hooks de mutación de modelos ORM hacia Broadcast
- **Prioridad:** `P2`
- **Paquetes:** `@grv/orm`, `@grv/core`
- **Dependencias:** `F2-06`, `F6-01`
- **Descripción:** emitir señales ligeras de invalidación tras `create()`, `save()` y `delete()` en modelos configurados, usando `RequestContext.waitUntil(...)` para no añadir latencia al response HTTP (en Cloudflare usa `ctx.waitUntil`; en Node corre en background controlado).
- **Criterios de aceptación:**
  - Las señales no bloquean la respuesta HTTP ni filtran datos sensibles en el canal.

### - [ ] `F6-05` Implementar `LiveAction` en backend y `useLiveAction()` en React
- **Prioridad:** `P2`
- **Paquetes:** `@grv/core`, `@grv/react`
- **Dependencias:** `F3-09`, `F3-10`, `F6-02`, `F6-03`, `F6-04`
- **Descripción:**
  - Clase base `LiveAction` (extiende `ServerAction`) con `channels(input): string[]`, `middleware`, `can` y `schema`.
  - Stripping Vite idéntico al de `ServerAction` en el bundle cliente.
  - Hook `useLiveAction(WatchPendingOrders, { branchId })`: carga inicial, suscripción automática vía Echo, debounce de invalidaciones y re-fetch transparente con `{ data, loading, error, refetch }`.
- **Criterios de aceptación:**
  - Crear/editar una `Order` actualiza automáticamente la vista React suscrita con `useLiveAction` tanto en Node como en Cloudflare Workers.
