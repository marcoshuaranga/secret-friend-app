import { defineSteps } from "@amiceli/vitest-cucumber";
import type {
  AdminView,
  ApiError,
  CreatedEvent,
  DrawResult,
  MyEvents,
  PublicEvent,
  RecoveryCandidate,
} from "@secret-friend/contract";
import { expect } from "vitest";
import { WORKER_HEADER } from "../../src/app.ts";
import { type ApiWorld, world } from "./world.ts";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DEFAULT_PASSWORD = "secreto123";
const EVERYONE = ["Ana", "Beto", "Carla", "Dani"];

const list = (names: string): string[] =>
  names
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);

const bodyAs = <T>(w: ApiWorld): T => w.last.body as T;

const createEvent = async (
  w: ApiWorld,
  device: string,
  name: string,
  participants: string,
  extra: Record<string, unknown> = {},
) => {
  const response = await w.call(device, "POST", "/api/events", {
    name,
    participants: list(participants),
    password: DEFAULT_PASSWORD,
    ...extra,
  });
  if (response.status === 201) {
    const created = response.body as CreatedEvent;
    w.tokens.set(name, created.token);
    w.eventIds.set(name, created.id);
  }
  return response;
};

const publicEvent = async (w: ApiWorld, device: string, event: string) =>
  (await w.peek(device, "GET", `/api/events/${w.tokenOf(event)}`)).body as PublicEvent;

const participantId = async (w: ApiWorld, event: string, name: string): Promise<string> => {
  const found = (await publicEvent(w, "observer", event)).participants.find((p) => p.name === name);
  expect(found, `no participant named ${name}`).toBeDefined();
  return found?.id ?? "";
};

const claim = async (w: ApiWorld, device: string, name: string, event: string) =>
  w.call(device, "POST", `/api/events/${w.tokenOf(event)}/claim`, {
    participantId: await participantId(w, event, name),
  });

const result = (w: ApiWorld, device: string, event: string) =>
  w.call(device, "GET", `/api/events/${w.tokenOf(event)}/result`);

const login = (w: ApiWorld, device: string, event: string, password: string) =>
  w.call(device, "POST", "/api/admin/login", { eventId: w.eventIds.get(event), password });

const participantOf = (name: string) =>
  bodyAs<AdminView>(world()).participants.find((x) => x.name === name);

type Keyword = "Given" | "When" | "Then" | "And" | "But";
type Register = (text: string, fn: (ctx: unknown, ...params: never[]) => unknown) => void;

defineSteps((keywords) => {
  const step = <P extends unknown[]>(text: string, fn: (...params: P) => unknown): void => {
    for (const keyword of ["Given", "When", "Then", "And", "But"] satisfies Keyword[])
      (keywords[keyword] as Register)(text, (_ctx, ...params) => fn(...(params as unknown as P)));
  };

  // --- Create and open -----------------------------------------------------------

  step(
    "{string} creates the event {string} with participants {string}",
    async (device: string, name: string, participants: string) => {
      await createEvent(world(), device, name, participants);
    },
  );
  step(
    "{string} has created the event {string} with participants {string}",
    async (device: string, name: string, participants: string) => {
      expect((await createEvent(world(), device, name, participants)).status).toBe(201);
    },
  );
  step(
    "{string} has created the event {string} from {string} with the password {string}",
    async (device: string, name: string, phone: string, password: string) => {
      const w = world();
      const response = await createEvent(w, device, name, "Ana, Beto, Carla", {
        password,
        fingerprint: w.fingerprintOf(phone),
      });
      expect(response.status).toBe(201);
    },
  );
  step(
    "{string} creates an event with {int} participants",
    async (device: string, count: number) => {
      const names = Array.from({ length: count }, (_, i) => `Persona ${i + 1}`).join(",");
      await createEvent(world(), device, "Grupo grande", names);
    },
  );
  step(
    "{string} tries to create the event {string} with participants {string}",
    async (device: string, name: string, participants: string) => {
      await createEvent(world(), device, name, participants);
    },
  );
  step(
    "{string} tries to create the event {string} without a password",
    async (device: string, name: string) => {
      await world().call(device, "POST", "/api/events", { name, participants: ["A", "B", "C"] });
    },
  );
  step("{string} opens the event {string}", async (device: string, event: string) => {
    const w = world();
    await w.call(device, "GET", `/api/events/${w.tokenOf(event)}`);
  });
  step("{string} opens an event with a made-up link", async (device: string) => {
    await world().call(device, "GET", "/api/events/estoNoEsUnTokenRealDeNingunEvento");
  });
  step("{string} requests the API status", async (device: string) => {
    await world().call(device, "GET", "/api/health");
  });

  // --- Pick a name and see the result --------------------------------------------

  step(
    "{string} picks the name {string} in {string}",
    async (device: string, name: string, event: string) => {
      await claim(world(), device, name, event);
    },
  );
  step(
    "{string} has picked the name {string} in {string}",
    async (device: string, name: string, event: string) => {
      expect((await claim(world(), device, name, event)).status).toBe(200);
    },
  );
  step(
    "{string} can pick the name {string} in {string}",
    async (device: string, name: string, event: string) => {
      expect((await claim(world(), device, name, event)).status).toBe(200);
    },
  );
  step("{string} requests the result in {string}", async (device: string, event: string) => {
    await result(world(), device, event);
  });
  step(
    "{string} has already seen the result in {string}",
    async (device: string, event: string) => {
      const w = world();
      const response = await result(w, device, event);
      expect(response.status).toBe(200);
      w.firstReceiver = (response.body as DrawResult).receiver;
    },
  );
  step(
    "every participant has picked their name in {string} from their own device",
    async (event: string) => {
      const w = world();
      for (const p of (await publicEvent(w, "observer", event)).participants)
        expect((await claim(w, `phone-${p.name}`, p.name, event)).status).toBe(200);
    },
  );
  step("every participant requests their result in {string}", async (event: string) => {
    const w = world();
    const names = (await publicEvent(w, "observer", event)).participants.map((p) => p.name);
    w.results = new Map();
    for (const name of names) {
      const response = await w.peek(
        `phone-${name}`,
        "GET",
        `/api/events/${w.tokenOf(event)}/result`,
      );
      expect(response.status).toBe(200);
      w.results.set(name, (response.body as DrawResult).receiver);
    }
  });

  // --- My events, panel and recovery ---------------------------------------------

  step("{string} views their events", async (device: string) => {
    await world().call(device, "GET", "/api/me/events");
  });
  step("{string} opens the panel of {string}", async (device: string, event: string) => {
    const w = world();
    await w.call(device, "GET", `/api/events/${w.tokenOf(event)}/admin`);
  });
  step(
    "{string} releases the name {string} in {string}",
    async (device: string, name: string, event: string) => {
      const w = world();
      const id = await participantId(w, event, name);
      await w.call(device, "DELETE", `/api/events/${w.tokenOf(event)}/participants/${id}/claim`);
    },
  );
  step(
    "{string} changes the name of {string} to {string} with budget {string}",
    async (device: string, event: string, name: string, budget: string) => {
      const w = world();
      await w.call(device, "PATCH", `/api/events/${w.tokenOf(event)}`, { name, budget });
    },
  );
  step("{string} deletes {string}", async (device: string, event: string) => {
    const w = world();
    await w.call(device, "DELETE", `/api/events/${w.tokenOf(event)}`);
  });
  step(
    "{string} asks for recovery with the fingerprint of {string}",
    async (device: string, phone: string) => {
      const w = world();
      await w.call(device, "POST", "/api/recovery", { fingerprint: w.fingerprintOf(phone) });
    },
  );
  step(
    "{string} logs in to {string} with the password {string}",
    async (device: string, event: string, password: string) => {
      await login(world(), device, event, password);
    },
  );
  step(
    "{string} has failed the password of {string} {int} times",
    async (device: string, event: string, times: number) => {
      const w = world();
      for (let i = 0; i < times; i++) {
        w.now += 60_000;
        expect((await login(w, device, event, `wrong-${i}-password`)).status).toBe(401);
      }
    },
  );
  step("an hour has passed", () => {
    world().now += HOUR;
  });
  step("{int} days have passed", (days: number) => {
    world().now += days * DAY;
  });

  // --- Checks --------------------------------------------------------------------

  step("the response is {int}", (status: number) => {
    const { last } = world();
    expect(last.status, JSON.stringify(last.body)).toBe(status);
  });
  step("the response is {int} with the error {string}", (status: number, error: string) => {
    const w = world();
    expect(w.last.status, JSON.stringify(w.last.body)).toBe(status);
    expect(bodyAs<ApiError>(w).error).toBe(error);
  });
  step("the response came from the Worker without cache", () => {
    const { headers } = world().last;
    expect(headers.get(WORKER_HEADER)).toBe("api");
    expect(headers.get("cache-control")).toBe("no-store");
  });
  step("the response contains no assignments", () => {
    const text = JSON.stringify(world().last.body);
    expect(text).not.toMatch(/receiver|giver|assignment/i);
  });
  step("the event link is long and unguessable", () => {
    expect(bodyAs<CreatedEvent>(world()).token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  step("{string} is an administrator of {string}", async (device: string, event: string) => {
    const w = world();
    expect((await w.peek(device, "GET", `/api/events/${w.tokenOf(event)}/admin`)).status).toBe(200);
    expect((await publicEvent(w, device, event)).isAdmin).toBe(true);
  });
  step("{string} cannot open the panel of {string}", async (device: string, event: string) => {
    const w = world();
    expect((await w.peek(device, "GET", `/api/events/${w.tokenOf(event)}/admin`)).status).toBe(401);
  });
  step("the participants {string} are shown as available", (names: string) => {
    const event = bodyAs<PublicEvent>(world());
    expect(event.participants.map((p) => p.name)).toEqual(list(names));
    expect(event.participants.every((p) => !p.taken)).toBe(true);
  });
  step(
    "{string} is recognized as {string} in {string}",
    async (device: string, name: string, event: string) => {
      const w = world();
      expect((await publicEvent(w, device, event)).me?.participantId).toBe(
        await participantId(w, event, name),
      );
    },
  );
  step("the name {string} is shown as taken in {string}", async (name: string, event: string) => {
    const view = await publicEvent(world(), "observer", event);
    expect(view.participants.find((p) => p.name === name)?.taken).toBe(true);
  });
  step(
    "{string} is marked as having seen the result in {string}",
    async (device: string, event: string) => {
      expect((await publicEvent(world(), device, event)).me?.revealed).toBe(true);
    },
  );
  step("the secret friend is another participant, not {string}", (name: string) => {
    const { receiver } = bodyAs<DrawResult>(world());
    expect(receiver).not.toBe(name);
    expect(EVERYONE).toContain(receiver);
  });
  step("the other participants do not include {string}", (name: string) => {
    expect(bodyAs<DrawResult>(world()).others).not.toContain(name);
  });
  step("the result is new", () => {
    expect(bodyAs<DrawResult>(world()).alreadyRevealed).toBe(false);
  });
  step("the result had already been seen", () => {
    expect(bodyAs<DrawResult>(world()).alreadyRevealed).toBe(true);
  });
  step("the secret friend is the same as the first time", () => {
    const w = world();
    expect(bodyAs<DrawResult>(w).receiver).toBe(w.firstReceiver);
  });
  step("nobody drew themselves and everyone receives from exactly one person", () => {
    const pairs = [...(world().results ?? new Map<string, string>()).entries()];
    for (const [giver, receiver] of pairs) expect(receiver).not.toBe(giver);
    expect(pairs.map(([, r]) => r).sort()).toEqual(pairs.map(([g]) => g).sort());
  });
  step("{string} created the events {string}", (_device: string, names: string) => {
    expect(bodyAs<MyEvents>(world()).created.map((e) => e.name)).toEqual(list(names));
  });
  step(
    "{string} joined the events {string} as {string}",
    (_device: string, names: string, participant: string) => {
      const { joined } = bodyAs<MyEvents>(world());
      expect(joined.map((e) => e.name)).toEqual(list(names));
      expect(joined.every((e) => e.participantName === participant)).toBe(true);
    },
  );
  step("{string} sees no created events", async (device: string) => {
    const mine = (await world().peek(device, "GET", "/api/me/events")).body as MyEvents;
    expect(mine.created).toHaveLength(0);
  });
  step("the panel shows {string} as having picked the name and seen the result", (name: string) => {
    const p = participantOf(name);
    expect([p?.claimed, p?.revealed]).toEqual([true, true]);
  });
  step("the panel shows {string} as available", (name: string) => {
    const p = participantOf(name);
    expect([p?.claimed, p?.revealed]).toEqual([false, false]);
  });
  step("the result of {string} in {string} is new", async (device: string, event: string) => {
    const response = await result(world(), device, event);
    expect((response.body as DrawResult).alreadyRevealed).toBe(false);
  });
  step(
    "on opening {string}, the event is named {string} with budget {string}",
    async (event: string, name: string, budget: string) => {
      const view = await publicEvent(world(), "observer", event);
      expect([view.name, view.budget]).toEqual([name, budget]);
    },
  );
  step("{string} can no longer find {string}", async (device: string, event: string) => {
    const w = world();
    expect((await w.peek(device, "GET", `/api/events/${w.tokenOf(event)}`)).status).toBe(404);
  });
  step("the event {string} is suggested", (name: string) => {
    const w = world();
    const candidates = bodyAs<readonly RecoveryCandidate[]>(w);
    expect(candidates.map((c) => c.name)).toEqual([name]);
    expect(JSON.stringify(candidates)).not.toContain(w.tokenOf(name));
  });
  step("no event is suggested", () => {
    expect(bodyAs<readonly RecoveryCandidate[]>(world())).toEqual([]);
  });
});
