# Fase 4 — Autenticación, Sesiones Avanzadas y RBAC/Policies

**Objetivo:** implementar toda la capa de criptografía Web-Standard (`Crypt`, `Hash`), autenticación (`Auth` con drivers `web` y `api`), sistema tipado de roles y permisos (`definePermissions` con cache sobre el `CacheDriver` activo), `Policy` y `Gate` (ABAC/ownership), autorización declarativa en rutas (`.can()`, `.role()`) y control de UI en React (`<Can>`). Toda esta fase es **100% agnóstica de plataforma**.

**Criterio de salida:** flujo completo de autenticación y autorización por roles, permisos y Policies funcionando idénticamente en Vitest, `@grv/adapter-node` y `@grv/adapter-cloudflare`.

---

## Tareas

### - [ ] `F4-01` Implementar Facade `Crypt` (Web Crypto AES-256-GCM)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:** implementar `Crypt.encrypt(value)` / `Crypt.decrypt(payload)` y `Crypt.encryptString()` / `Crypt.decryptString()` usando `crypto.subtle` (`AES-256-GCM`) con IV aleatorio de 96 bits y clave `APP_KEY` (con rotación vía `APP_PREVIOUS_KEYS`).
- **Criterios de aceptación:**
  - Corre idénticamente en Node LTS `v26.14.0`+, Bun, Deno y Cloudflare Workers sin dependencias nativas.
  - Un payload manipulado lanza `DecryptException`.

### - [ ] `F4-02` Implementar Facade `Hash` (Web Crypto PBKDF2 + Timing-Safe Compare)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:** implementar `Hash.make(password)`, `Hash.check(password, hash)` y `Hash.needsRehash(hash)` sobre `crypto.subtle` (`PBKDF2-SHA256` con salt aleatorio de 16 bytes, iteraciones configurables y comparación *timing-safe*), con interfaz `HashDriver` extensible.
- **Criterios de aceptación:**
  - Cero dependencias C++ de Node (`bcrypt` prohibido); idéntico comportamiento en Node y Workers.

### - [ ] `F4-03` Implementar Facade `Auth` y Guards (`web` y `api`)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/orm`
- **Dependencias:** `F1-10`, `F2-06`, `F4-02`
- **Descripción:** implementar `Auth.attempt(credentials)`, `Auth.login(user)`, `Auth.logout()`, `Auth.check()`, `Auth.guest()`, `Auth.user()`, `Auth.userOrNull()`, `Auth.id()` y `Auth.guard('api')`:
  - **Driver `web`:** respaldado por `Session` con regeneración de ID al hacer login/logout (anti *session fixation*).
  - **Driver `api` (JWT):** firma/verificación Web Crypto (HS256/EdDSA).
  - **Driver `api` (Personal Access Tokens en DB):** tokens con hash SHA-256 en tabla `personal_access_tokens`, scopes y revocación inmediata.
- **Criterios de aceptación:**
  - Middlewares incluidos `'auth'` (redirect a `/login` en `web`, `401` en `api`) y `'guest'`.

### - [ ] `F4-04` Implementar `definePermissions()` y sistema tipado de Roles y Permisos
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/orm`
- **Dependencias:** `F2-06`, `F4-03`
- **Descripción:** registro tipado `app/auth/permissions.ts` (`definePermissions({ roles, permissions, driver })`) soportando:
  - `'static'`: matriz en memoria (cero queries por request).
  - `'database'`: migraciones y modelos base (`roles`, `permissions`, tablas pivote) + métodos en el usuario (`hasRole`, `hasAnyRole`, `can`, `assignRole`, `syncRoles`, `getPermissions`).
- **Criterios de aceptación:**
  - Typos en nombres de roles o permisos fallan en tiempo de compilación TypeScript.

### - [ ] `F4-05` Implementar cache de permisos efectivos sobre `CacheDriver` con invalidación automática
- **Prioridad:** `P1`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F4-04`
- **Descripción:** con `driver: 'database'`, cachear roles y permisos efectivos del usuario en el `CacheDriver` configurado por el adaptador activo (Cloudflare KV en `@grv/adapter-cloudflare`, Redis/Memory en `@grv/adapter-node`, `MemoryCache` en tests), invalidando automáticamente ante cambios de roles/permisos.
- **Criterios de aceptación:**
  - Requests consecutivos resuelven `user.can(...)` con **0 queries a base de datos**.
  - Revocar un rol invalida inmediatamente la entrada cacheada del usuario.

### - [ ] `F4-06` Implementar `Policy` y Facade `Gate` (ABAC / Ownership)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F4-03`, `F4-04`
- **Descripción:** clase base `Policy` con hook `before(user)` (ej. bypass de super-admin), resolución automática por modelo (`Order` -> `OrderPolicy`) y `Gate.allows()`, `Gate.denies()`, `Gate.authorize()` (lanza `403`).
- **Criterios de aceptación:**
  - `before()` retornando `true`/`false` cortocircuita; `undefined` delega al método específico (`update`, `delete`).

### - [ ] `F4-07` Integrar `.can()` y `.role()` en `Route`, `ServerAction` y `LiveAction`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`
- **Dependencias:** `F1-05`, `F2-10`, `F3-09`, `F4-04`, `F4-06`
- **Descripción:**
  - En `Route`: `.can('orders.view')`, `.can('update', 'order')` (Route Model Binding + Policy) y `.role(['admin', 'supervisor'])` en rutas o grupos.
  - En `ServerAction` / `LiveAction`: evaluar `static can` automáticamente antes de `execute()`.
  - Exponer roles/permisos en `Route.all()` para `grv route:list` y `.grv/manifest.json`.
- **Criterios de aceptación:**
  - Usuario sin permiso o que falla la Policy recibe `403 Forbidden` antes de ejecutar el `Handler`.

### - [ ] `F4-08` Implementar componente `<Can>` y sincronización automática con React/Inertia
- **Prioridad:** `P0`
- **Paquetes:** `@grv/react`, `@grv/core`
- **Dependencias:** `F3-05`, `F4-04`
- **Descripción:** preset de `SharePropsMiddleware` para exponer `auth.user`, `auth.roles`, `auth.permissions`, más componente `<Can do="orders.create" fallback={...}>` y hooks `useCan()` / `useRole()` tipados.
- **Criterios de aceptación:**
  - `<Can>` renderiza consistentemente en SSR y navegación SPA sin *hydration mismatch*.

### - [ ] `F4-09` Añadir `actingAs()` y assertions de Auth/RBAC en `@grv/testing`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/testing`
- **Dependencias:** `F1-13`, `F4-03`, `F4-06`
- **Descripción:** implementar `app.actingAs(user, guard?)`, `app.actingAsGuest()`, `assertAuthenticated()`, `assertGuest()`, `assertForbidden()`, `assertUnauthorized()`.
- **Criterios de aceptación:**
  - Permite probar flujos RBAC/Policies completos en 2 líneas de test sin simular login manual.
