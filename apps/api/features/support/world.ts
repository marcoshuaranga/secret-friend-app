import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { seededRandomInt } from "@secret-friend/core";
import { getPlatformProxy } from "wrangler";
import { createApp } from "../../src/app.ts";
import type { Deps } from "../../src/deps.ts";
import type { Bindings } from "../../src/env.ts";
import { randomToken } from "../../src/lib/crypto.ts";

type Proxy = Awaited<ReturnType<typeof getPlatformProxy<Bindings>>>;

let proxy: Proxy | undefined;

const migrationsDir = new URL("../../migrations/", import.meta.url);
const TABLES = ["assignments", "participants", "event_admins", "events", "devices"] as const;

/** A local D1 (in memory) with the real migrations applied. */
export const startDb = async (): Promise<void> => {
  proxy = await getPlatformProxy<Bindings>({ persist: false });
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, migrationsDir), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) {
      if (statement.trim()) await proxy.env.DB.prepare(statement).run();
    }
  }
};

export const stopDb = async (): Promise<void> => {
  await proxy?.dispose();
};

const cleanDb = async (): Promise<void> => {
  const db = proxy?.env.DB;
  if (!db) throw new Error("local D1 is not available");
  await db.batch(TABLES.map((table) => db.prepare(`DELETE FROM ${table}`)));
};

export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Headers;
}

/** A "device" is a named cookie jar, like a different browser. */
export class ApiWorld {
  now = Date.UTC(2026, 11, 1, 12);
  readonly cookies = new Map<string, string>();
  readonly tokens = new Map<string, string>();
  readonly eventIds = new Map<string, string>();
  last: ApiResponse = { status: 0, body: undefined, headers: new Headers() };
  firstReceiver: string | undefined;
  results: Map<string, string> | undefined;

  private readonly deps: Deps = {
    now: () => this.now,
    randomInt: seededRandomInt(2026),
    randomToken,
    passwordIterations: 1_000,
    secureCookies: false,
  };
  private readonly app = createApp(this.deps);

  /** Stable fingerprint derived from a label ("Ana's iPhone"). */
  fingerprintOf(label: string): string {
    return createHash("sha256").update(label).digest("hex");
  }

  /** Calls the API and keeps the response as `last`. */
  async call(device: string, method: string, path: string, body?: unknown): Promise<ApiResponse> {
    this.last = await this.peek(device, method, path, body);
    return this.last;
  }

  /** Calls the API without touching `last` (for helper queries inside steps). */
  async peek(device: string, method: string, path: string, body?: unknown): Promise<ApiResponse> {
    const env = proxy?.env;
    if (!env) throw new Error("local D1 is not available");
    const headers = new Headers();
    const cookie = this.cookies.get(device);
    if (cookie) headers.set("cookie", cookie);
    if (body !== undefined) headers.set("content-type", "application/json");
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const response = await this.app.request(`http://localhost${path}`, init, env);
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) this.cookies.set(device, setCookie.split(";")[0] ?? "");
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
      headers: response.headers,
    };
  }

  tokenOf(event: string): string {
    const token = this.tokens.get(event);
    if (!token) throw new Error(`unknown event: ${event}`);
    return token;
  }
}

let current = new ApiWorld();

export const world = (): ApiWorld => current;

/** Runs after every scenario: a fresh world and an empty database. */
export const resetScenario = async (): Promise<void> => {
  current = new ApiWorld();
  await cleanDb();
};
