import { expect } from "vitest";
import { personStep, step } from "../runner.ts";
import {
  claimName,
  createEvent,
  fetchResult,
  list,
  numbered,
  ORGANIZER,
  world,
} from "../scenario.ts";

/** Reads the browser fingerprint the web app itself computes, from the request it sends. */
export const browserFingerprint = async (person: string): Promise<string> => {
  const { page } = await world().device(person);
  const request = page.waitForRequest((r) => r.url().endsWith("/api/recovery"));
  await page.goto("/");
  const sent = JSON.parse((await request).postData() ?? "{}") as { fingerprint?: string };
  if (!sent.fingerprint) throw new Error("The home page did not send a fingerprint");
  return sent.fingerprint;
};

export const registerSetupSteps = (): void => {
  // --- Events created through the API ---------------------------------------------

  step("an event with participants {string}", async (names: string) => {
    await createEvent(ORGANIZER, { name: "Navidad 2026", participants: list(names) });
  });
  step("an event with {int} participants", async (count: number) => {
    await createEvent(ORGANIZER, { name: "Navidad 2026", participants: numbered(count) });
  });
  step(
    "an event with participants {string} created on the organizer's device",
    async (names: string) => {
      await createEvent(ORGANIZER, { name: "Navidad 2026", participants: list(names) });
    },
  );
  step(
    "an event {string} with participants {string} created on the organizer's device",
    async (name: string, names: string) => {
      await createEvent(ORGANIZER, { name, participants: list(names) });
    },
  );
  step(
    "an event {string} created on the organizer's device with the password {string}",
    async (name: string, password: string) => {
      const fingerprint = await browserFingerprint(ORGANIZER);
      await createEvent(ORGANIZER, {
        name,
        participants: ["Ana", "Beto", "Carla"],
        password,
        fingerprint,
      });
    },
  );
  personStep("the event {string} was created on {dev}", async (name: string, person: string) => {
    await createEvent(person, { name, participants: ["Ana", "Beto", "Carla"] });
  });
  step(
    "the event {string} has {opt} as exchange date and {opt} as budget",
    async (name: string, date: string | undefined, budget: string | undefined) => {
      await createEvent(ORGANIZER, { name, participants: ["Ana", "Beto", "Carla"], date, budget });
    },
  );
  step("an event created {int} days ago", async (days: number) => {
    const { ageEvent } = await import("../db.ts");
    const event = await createEvent(ORGANIZER, {
      name: "Navidad 2026",
      participants: ["Ana", "Beto", "Carla"],
    });
    ageEvent(event.id, days);
  });

  // --- Claims and results through the API -----------------------------------------

  personStep("{who} has claimed the name {string}", async (person: string, name: string) => {
    expect((await claimName(person, name)).status).toBe(200);
  });
  personStep(
    "{who} has claimed the name {string} from {dev}",
    async (person: string, name: string, device: string) => {
      expect(person).toBe(device);
      expect((await claimName(person, name)).status).toBe(200);
    },
  );
  personStep(
    "{who} has claimed the name {string} by mistake from {dev}",
    async (person: string, name: string) => {
      expect((await claimName(person, name)).status).toBe(200);
    },
  );
  personStep("{dev} has claimed the name {string}", async (person: string, name: string) => {
    expect((await claimName(person, name)).status).toBe(200);
  });
  personStep(
    "{who} has claimed the name {string} in the event {string}",
    async (person: string, name: string, eventName: string) => {
      const w = world();
      if (!w.events.has(eventName))
        await createEvent("Beto", { name: eventName, participants: ["Ana", "Beto", "Carla"] });
      expect((await claimName(person, name, eventName)).status).toBe(200);
    },
  );
  personStep("{who} has fetched the secret friend", async (person: string) => {
    const reply = await fetchResult(person);
    expect(reply.status).toBe(200);
    world().notes.set(`receiver:${person}`, (reply.body as { receiver: string }).receiver);
  });
  personStep("{who} claims the name {string} from {dev}", async (person: string, name: string) => {
    await claimName(person, name);
  });
  personStep("{who} requests the result from {dev}", async (person: string) => {
    await fetchResult(person);
  });
  step(
    "{word} and {word} claim the name {string} at the same time from their own devices",
    async (first: string, second: string, name: string) => {
      const replies = await Promise.all([first, second].map((person) => claimName(person, name)));
      world().notes.set("race", replies);
    },
  );

  step("the claim is rejected as {string}", (code: string) => {
    expect(world().reply.status).toBeGreaterThanOrEqual(400);
    expect((world().reply.body as { error?: string }).error).toBe(code);
  });
  step("the claim succeeds", () => {
    expect(world().reply.status).toBe(200);
  });
  step("exactly one claim succeeds", () => {
    const replies = world().notes.get("race") as { status: number }[];
    expect(replies.filter((r) => r.status === 200)).toHaveLength(1);
  });
  step("the other claim is rejected as {string}", (code: string) => {
    const replies = world().notes.get("race") as { status: number; body: { error?: string } }[];
    const failed = replies.filter((r) => r.status !== 200);
    expect(failed).toHaveLength(1);
    expect(failed[0]?.body.error).toBe(code);
  });

  step("the request is rejected as {string}", (code: string) => {
    expect(world().reply.status).toBeGreaterThanOrEqual(400);
    expect((world().reply.body as { error?: string }).error).toBe(code);
  });
  step("the request is rejected as {string} on {string}", (code: string, field: string) => {
    const body = world().reply.body as { error?: string; issues?: { path: string }[] };
    expect(world().reply.status).toBe(400);
    expect(body.error).toBe(code);
    expect(body.issues?.some((issue) => issue.path.startsWith(field))).toBe(true);
  });
  step("the request succeeds", () => {
    expect(world().reply.status).toBeLessThan(300);
  });
  step("the login succeeds", () => {
    expect(world().reply.status).toBe(200);
  });
};
