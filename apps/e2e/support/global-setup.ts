import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { baseUrl, externalServer, PORT } from "./env.ts";

/**
 * Starts the real Worker (`wrangler dev`) with the built web and a fresh local D1.
 * Needs `pnpm build` first (the root `pnpm test:e2e` does it).
 */
const apiDir = new URL("../../api/", import.meta.url).pathname;

let server: ChildProcess | undefined;
let state: string | undefined;

const wrangler = (args: readonly string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn("pnpm", ["exec", "wrangler", ...args], { cwd: apiDir, stdio: "ignore" });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`wrangler ${args[0]} exited with ${code}`)),
    );
  });

const waitForHealth = async (): Promise<void> => {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(`${baseUrl}/api/health`)).ok) return;
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The app did not answer at ${baseUrl}/api/health`);
};

export const setup = async (): Promise<void> => {
  if (externalServer) return waitForHealth();
  state = await mkdtemp(join(tmpdir(), "sf-e2e-"));
  process.env.E2E_STATE = state;
  await wrangler(["d1", "migrations", "apply", "DB", "--local", "--persist-to", state]);
  server = spawn(
    "pnpm",
    ["exec", "wrangler", "dev", "--port", String(PORT), "--ip", "127.0.0.1", "--persist-to", state],
    { cwd: apiDir, stdio: "ignore", detached: true },
  );
  await waitForHealth();
};

export const teardown = async (): Promise<void> => {
  if (server?.pid) process.kill(-server.pid);
  if (state) await rm(state, { recursive: true, force: true });
};
