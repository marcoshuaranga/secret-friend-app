export const PORT = 8799;

/**
 * URL of the running app. By default the suite starts `wrangler dev` itself (see
 * `global-setup.ts`); set `E2E_BASE_URL` to test an already running deploy instead.
 */
export const baseUrl = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export const externalServer = process.env.E2E_BASE_URL !== undefined;

/** Locally a preinstalled Chromium can be used; in CI, the one Playwright installs. */
export const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

/** Header the API adds to every response; static files never carry it. */
export const WORKER_HEADER = "x-secret-friend";

/** Directory of the local D1 behind the running Worker (set by `global-setup.ts`). */
export const stateDir = (): string => {
  const dir = process.env.E2E_STATE;
  if (!dir)
    throw new Error("This step needs the suite to start wrangler itself (no E2E_BASE_URL).");
  return dir;
};
