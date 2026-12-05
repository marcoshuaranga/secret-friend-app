# Despliegue en Cloudflare

El despliegue es **manual**: se lanza desde GitHub Actions y publica el Worker (API + web estática) en `https://secret-friend.<tu-subdominio>.workers.dev`. Todo cabe en el plan gratuito.

## Qué configuras tú (una sola vez)

Todo lo demás lo hace el código. Solo necesitas **dos secrets** en GitHub y nada más: ninguna variable, ninguna base creada a mano.

| Secret (GitHub → *Settings → Secrets and variables → Actions → New repository secret*) | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Token de API de Cloudflare (ver abajo) |
| `CLOUDFLARE_ACCOUNT_ID` | ID de tu cuenta: *Workers & Pages* → barra lateral, *Account ID* |

**Cómo crear el token**: Cloudflare → *My Profile → API Tokens → Create Token → Create Custom Token*, con exactamente estos permisos de **cuenta** (*Account*), limitados a tu cuenta en *Account Resources*:

| Permiso | Nivel | Para qué |
|---|---|---|
| *Workers Scripts* | Edit | Publicar el Worker, los archivos estáticos y el Cron Trigger |
| *D1* | Edit | Crear la base si falta y aplicar migraciones |

Notas:
- Si la cuenta es nueva y nunca abriste *Workers & Pages*, entra una vez para que Cloudflare asigne el subdominio `*.workers.dev`; sin él no hay URL pública y el workflow lo indica con un error claro.
- El entorno `production` de GitHub se crea solo en la primera ejecución. Si quieres exigir tu aprobación antes de cada despliegue, actívalo en *Settings → Environments → production*.
- El repositorio no guarda ningún identificador de la cuenta: los secrets solo existen en GitHub.

## Desplegar

*Actions → Deploy → Run workflow* (rama `main`). El workflow (`.github/workflows/deploy.yml`) hace todo, en este orden, y se detiene en el primer fallo:

1. **Comprueba los secrets**: si falta alguno, falla diciendo cuál.
2. **`pnpm verify`**: Biome, tipos, pruebas BDD y build.
3. **`wrangler whoami`**: confirma que el token es válido.
4. **`apps/api/scripts/ensure-d1.sh`**: busca la base D1 `secret-friend`; si no existe la crea, y escribe su ID en `wrangler.jsonc` (solo dentro de la ejecución, nunca en el repositorio). Es idempotente.
5. **Migraciones**: `wrangler d1 migrations apply DB --remote` aplica las pendientes de `apps/api/migrations`.
6. **`wrangler deploy`**: sube el Worker, los archivos de `apps/web/dist` y el Cron Trigger diario de limpieza. La URL publicada queda enlazada en la ejecución.
7. **`apps/api/scripts/smoke.sh`**: comprueba el sitio publicado: `/`, `/nuevo`, `/e` y `/admin` se sirven como archivos estáticos (sin el encabezado `X-Secret-Friend` que pone la API) y `/api/health` lo responde el Worker con `Cache-Control: no-store`.

Volver a ejecutarlo es seguro: no duplica la base ni repite migraciones.

## Después del primer despliegue

- Abrir la URL y crear un evento de prueba.
- Si una solicitud supera el límite de CPU del plan gratuito (10 ms), aparecerá en *Workers & Pages → secret-friend → Logs*; la más costosa es crear el evento o entrar con contraseña (PBKDF2). En ese caso, bajar `PASSWORD_ITERATIONS` en `apps/api/src/deps.ts`.

## Desarrollo local

```bash
pnpm build                                        # web + validación del Worker
pnpm --filter @secret-friend/api db:migrate:local # D1 local
pnpm --filter @secret-friend/api dev              # http://localhost:8787
```

Para trabajar la interfaz con recarga en caliente: `pnpm --filter @secret-friend/web dev` (redirige `/api` a `wrangler dev` en el puerto 8787).
