import { randomBytes } from "node:crypto";
import { expect } from "vitest";
import { ageLoginWindow } from "../db.ts";
import { personStep, step, type Table } from "../runner.ts";
import {
  claimName,
  createEvent,
  fetchResult,
  numbered,
  ORGANIZER,
  publicEvent,
  world,
} from "../scenario.ts";
import { browserFingerprint } from "./setup.ts";
import {
  openEvent,
  openPanel,
  organizerPhone,
  phone,
  receiverShown,
  STATUS,
  spinAndWait,
} from "./ui.ts";

const asBody = <T>(): T => world().reply.body as T;

const claimedNames = async (name: string): Promise<boolean> =>
  (await publicEvent("observer")).participants.find((p) => p.name === name)?.taken ?? false;

export const registerRestSteps = (): void => {
  // --- Panel ----------------------------------------------------------------------

  step("the organizer sees these statuses:", async (table: Table) => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#panel").waitFor();
    for (const row of table) {
      const label = STATUS[row.status ?? ""];
      if (!label) throw new Error(`Unknown status: ${row.status}`);
      await page
        .locator("#people li", { hasText: row.participant ?? "" })
        .getByText(label)
        .waitFor();
    }
  });
  step(
    "the organizer sees that {int} of {int} participants have seen their secret friend",
    async (seen: number, total: number) => {
      const { page } = await phone(ORGANIZER);
      await expect
        .poll(() => page.textContent("#progress-text"))
        .toContain(`${seen} de ${total} ya vieron su amigo secreto`);
    },
  );
  step("the panel shows no secret friend of any participant", async () => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#panel").waitFor();
    const text = (await page.locator("#panel").textContent()) ?? "";
    expect(text).not.toMatch(/Le regalas|le toca|amigo secreto de/i);
    const receiver = world().notes.get("receiver:Ana") as string | undefined;
    if (receiver) {
      const rows = await page.locator("#people li").allTextContents();
      expect(rows.filter((row) => row.includes("Ana") && row.includes(receiver))).toHaveLength(0);
    }
  });
  personStep("{who} requests the panel data from {dev}", async (person: string) => {
    const w = world();
    await w.call(person, "GET", `/api/events/${w.event().token}/admin`);
  });
  step("the response includes the status of every participant", () => {
    const body = asBody<{
      participants: { name: string; claimed: boolean; revealed: boolean }[];
    }>();
    expect(world().reply.status).toBe(200);
    expect(body.participants.length).toBeGreaterThan(0);
    for (const p of body.participants) {
      expect(typeof p.claimed).toBe("boolean");
      expect(typeof p.revealed).toBe("boolean");
    }
  });
  step("the response includes no assignment", () => {
    expect(JSON.stringify(world().reply.body)).not.toMatch(/receiver|giver|assignment/i);
  });

  // --- Release a name -------------------------------------------------------------

  const askRelease = async (name: string): Promise<void> => {
    await openPanel(ORGANIZER);
    const { page } = await phone(ORGANIZER);
    await page.getByRole("button", { name: `Liberar el nombre de ${name}` }).click();
  };
  personStep("{who} releases {string} from the organizer panel", (_: string, name: string) =>
    askRelease(name),
  );
  personStep(
    "{who} has asked to release {string} from the organizer panel",
    (_: string, name: string) => askRelease(name),
  );
  step("the organizer is asked to confirm releasing {string}", async (name: string) => {
    const { page } = await phone(ORGANIZER);
    await expect.poll(() => page.locator("#release-title").textContent()).toContain(name);
    expect(
      await page.locator("#confirm-release").evaluate((d) => (d as HTMLDialogElement).open),
    ).toBe(true);
  });
  step("the organizer confirms the release", async () => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#confirm-release").getByRole("button", { name: "Liberar" }).click();
  });
  step("{string} is available again", async (name: string) => {
    await expect.poll(() => claimedNames(name), { timeout: 10_000 }).toBe(false);
  });
  personStep("{who} can claim the name {string}", async (person: string, name: string) => {
    expect((await claimName(person, name)).status).toBe(200);
  });
  personStep("{who} releases {string} from {dev}", async (person: string, name: string) => {
    const w = world();
    const target = (await publicEvent("observer")).participants.find((p) => p.name === name);
    await w.call(
      person,
      "DELETE",
      `/api/events/${w.event().token}/participants/${target?.id}/claim`,
    );
  });
  personStep("{who} has released {string}", async (person: string, name: string) => {
    const w = world();
    const target = (await publicEvent("observer")).participants.find((p) => p.name === name);
    const reply = await w.call(
      person,
      "DELETE",
      `/api/events/${w.event().token}/participants/${target?.id}/claim`,
    );
    expect(reply.status).toBeLessThan(300);
  });
  personStep("{dev} no longer gets a result for {string}", async (person: string) => {
    const reply = await fetchResult(person);
    expect(reply.status).toBeGreaterThanOrEqual(400);
    expect((reply.body as { error: string }).error).toBe("NOT_CLAIMED");
  });
  personStep("{dev} can claim another name", async (person: string) => {
    expect((await claimName(person, "Beto")).status).toBe(200);
  });
  step("the secret friend assigned to {string} is known", async (name: string) => {
    const holder = "Beto";
    const reply = await fetchResult(holder);
    expect(reply.status).toBe(200);
    world().notes.set(`known:${name}`, (reply.body as { receiver: string }).receiver);
  });
  personStep("{who} gets the same secret friend as before", async (person: string) => {
    const reply = await fetchResult(person);
    expect((reply.body as { receiver: string }).receiver).toBe(world().notes.get("known:Ana"));
  });

  // --- Edit and delete ------------------------------------------------------------

  step("the organizer changes the event to:", async (table: Table) => {
    await openPanel(ORGANIZER);
    const { page } = await phone(ORGANIZER);
    const row = table[0] ?? {};
    await page.locator("#panel").waitFor();
    await page.fill("#edit-name", row.name ?? "");
    await page.fill("#edit-date", row.date ?? "");
    await page.fill("#edit-budget", row.budget ?? "");
    await page.locator("#edit").getByRole("button").click();
    await expect.poll(() => page.textContent("#edit-status")).toContain("Cambios guardados");
  });
  step(
    "anyone opening the event link sees the name {string}, the date {string} and the budget {string}",
    async (name: string, date: string, budget: string) => {
      const { page } = await world().device("visitor");
      await page.goto(world().eventLink);
      await expect.poll(() => page.textContent("#event-name")).toBe(name);
      const meta = (await page.textContent("#event-meta")) ?? "";
      const formatted = new Date(`${date}T12:00:00`).toLocaleDateString("es", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      expect(meta).toContain(formatted);
      expect(meta).toContain(`Presupuesto: ${budget}`);
    },
  );
  step("the organizer is not offered to change the participants", async () => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#panel").waitFor();
    expect(await page.locator("#edit input").count()).toBe(3);
    expect(await page.locator("#participant, #add").count()).toBe(0);
  });
  step(
    "the organizer deletes the event confirming with the name {string}",
    async (name: string) => {
      await openPanel(ORGANIZER);
      const { page } = await phone(ORGANIZER);
      await page.locator("#panel").waitFor();
      await page.fill("#delete-confirm", name);
      await page.locator("#delete-button").scrollIntoViewIfNeeded();
      await page.locator("#delete-button").click();
      await page.waitForURL((url) => url.pathname === "/");
    },
  );
  step(
    "the organizer tries to delete the event confirming with the name {string}",
    async (name: string) => {
      await openPanel(ORGANIZER);
      const { page } = await phone(ORGANIZER);
      await page.locator("#panel").waitFor();
      await page.fill("#delete-confirm", name);
      expect(await page.locator("#delete-button").isDisabled()).toBe(true);
    },
  );
  step("the event link shows that the event does not exist", async () => {
    const { page } = await world().device("visitor");
    await page.goto(world().eventLink);
    await page.locator("#error").waitFor();
    expect(await page.textContent("#error-text")).toMatch(/no existe|venció/);
  });
  step("the event is not deleted", async () => {
    expect((await publicEvent("observer")).participants.length).toBeGreaterThan(0);
  });
  personStep(
    "{who} renames the event to {string} from {dev}",
    async (person: string, name: string) => {
      const w = world();
      await w.call(person, "PATCH", `/api/events/${w.event().token}`, { name });
    },
  );
  personStep("{who} deletes the event from {dev}", async (person: string) => {
    const w = world();
    await w.call(person, "DELETE", `/api/events/${w.event().token}`);
  });
  step("the event is unchanged", async () => {
    const event = await publicEvent("observer");
    expect(event.name).toBe(world().event().name);
  });

  // --- My events ------------------------------------------------------------------

  personStep("{who} opens the home page", async (person: string) => {
    const { page } = await phone(person);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });
  personStep("{who} opens the home page on {dev}", async (person: string) => {
    const { page } = await phone(person);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });
  personStep(
    "{who} sees the events {string} and {string}",
    async (person: string, first: string, second: string) => {
      const { page } = await phone(person);
      await page.locator("#my-events-list li").first().waitFor();
      const text = (await page.locator("#my-events-list").textContent()) ?? "";
      expect(text).toContain(first);
      expect(text).toContain(second);
    },
  );
  step("{string} is shown as organized by Ana", async (name: string) => {
    const { page } = await phone("Ana");
    const row = page.locator("#my-events-list li", { hasText: name });
    expect(await row.locator("[data-role]").textContent()).toBe("Organizo");
  });
  personStep("{who} opens {string} from the home page", async (person: string, name: string) => {
    const { page } = await phone(person);
    await page.goto("/");
    await page.locator("#my-events-list li", { hasText: name }).locator("a").click();
  });
  personStep("{who} sees the event {string}", async (person: string, name: string) => {
    const { page } = await phone(person);
    await expect.poll(() => page.textContent("#event-name")).toBe(name);
  });
  personStep("{string} is still claimed by {dev}", async (name: string, person: string) => {
    const event = await publicEvent(person);
    const mine = event.participants.find((p) => p.name === name);
    expect(event.me?.participantId).toBe(mine?.id);
  });
  personStep("{who} sees no events", async (person: string) => {
    const { page } = await phone(person);
    expect(await page.locator("#my-events").isVisible()).toBe(false);
  });
  personStep("{who} is offered to create an event", async (person: string) => {
    const { page } = await phone(person);
    expect(
      await page
        .getByRole("link", { name: /Crear evento/ })
        .first()
        .isVisible(),
    ).toBe(true);
  });

  // --- Organizer recovery ---------------------------------------------------------

  const newDevice = async (person: string): Promise<void> => {
    const phoneName = `${person} (new device)`;
    world().notes.set("organizerPhone", phoneName);
    await world().device(phoneName);
  };
  step("the organizer opens the organizer panel on a new device", async () => {
    await newDevice(ORGANIZER);
    await openPanel(ORGANIZER);
  });
  step("the organizer opens the event link on a new device", async () => {
    await newDevice(ORGANIZER);
    await openEvent(ORGANIZER);
  });
  step("the organizer chooses to enter as the organizer", async () => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#organizer-link").click();
  });
  step("the organizer is asked for the organizer password", async () => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#login").waitFor();
  });
  step("the organizer enters the password {string}", async (password: string) => {
    const { page } = await phone(ORGANIZER);
    await page.fill("#login-password", password);
    await page.locator("#login-form").getByRole("button").click();
  });
  step("the original device is still an organizer", async () => {
    const w = world();
    const reply = await w.call(ORGANIZER, "GET", `/api/events/${w.event().token}/admin`);
    expect(reply.status).toBe(200);
  });
  step("someone logs in to the event with the password {string}", async (password: string) => {
    const w = world();
    await w.call("someone", "POST", "/api/admin/login", { eventId: w.event().id, password });
  });
  step(
    "{int} wrong passwords were entered for the event in the last hour",
    async (count: number) => {
      const w = world();
      for (let i = 0; i < count; i++)
        await w.call("attacker", "POST", "/api/admin/login", {
          eventId: w.event().id,
          password: `wrong-${i}-${randomBytes(3).toString("hex")}`,
        });
    },
  );
  step(
    "{int} wrong passwords were entered for the event more than an hour ago",
    async (count: number) => {
      const w = world();
      for (let i = 0; i < count; i++)
        await w.call("attacker", "POST", "/api/admin/login", {
          eventId: w.event().id,
          password: `wrong-${i}-${randomBytes(3).toString("hex")}`,
        });
      ageLoginWindow(w.event().id, 2);
    },
  );
  step("the organizer cleared the data of the browser", async () => {
    await world().forget(ORGANIZER);
  });
  step("the organizer is asked whether they organize {string}", async (name: string) => {
    const { page } = await phone(ORGANIZER);
    await page.locator("#recovery").waitFor();
    expect(await page.locator("#recovery-list").textContent()).toContain(name);
  });
  step("only the name and date of the event are shown", async () => {
    const { page } = await phone(ORGANIZER);
    const html =
      (await page.locator("#recovery").innerHTML()) +
      (await page.locator("#recovery").textContent());
    expect(html).not.toContain(world().event().token);
    expect(html).not.toContain(world().event().id);
  });
  step("the organizer requests the panel data from the same browser", async () => {
    const w = world();
    await browserFingerprint(ORGANIZER);
    await w.call(ORGANIZER, "GET", `/api/events/${w.event().token}/admin`);
  });

  // --- Unusable links -------------------------------------------------------------

  step("a visitor opens the event link with token {string}", async (token: string) => {
    const { page } = await world().device("visitor");
    await page.goto(`/e?t=${token}`);
  });
  step("a visitor opens the event page without a token", async () => {
    const { page } = await world().device("visitor");
    await page.goto("/e");
  });
  step("a visitor opens the event link", async () => {
    const { page } = await world().device("visitor");
    await page.goto(world().eventLink);
  });
  step("the visitor is told the link is invalid or expired", async () => {
    const { page } = await world().device("visitor");
    await page.locator("#error").waitFor();
    expect(await page.textContent("#error-text")).toMatch(/no existe|venció/);
  });
  step("the visitor sees the participant list", async () => {
    const { page } = await world().device("visitor");
    await page.locator("#names li").first().waitFor();
    expect(await page.locator("#names li").count()).toBeGreaterThan(0);
  });
  step("anyone requests the public event data with an unknown token", async () => {
    await world().call("visitor", "GET", `/api/events/${randomBytes(32).toString("base64url")}`);
  });
  step("anyone requests the public event data", async () => {
    const w = world();
    await w.call("visitor", "GET", `/api/events/${w.event().token}`);
  });

  // --- Privacy and integrity through the API --------------------------------------

  step("the response includes the event name, participants and which names are taken", () => {
    const body = asBody<{ name: string; participants: { name: string; taken: boolean }[] }>();
    expect(body.name).toBeTruthy();
    expect(body.participants.length).toBeGreaterThan(0);
    for (const p of body.participants) expect(typeof p.taken).toBe("boolean");
  });
  step("the result is requested from a device without identity", async () => {
    const w = world();
    await w.call("stranger", "GET", `/api/events/${w.event().token}/result`);
  });
  step("the result is requested from a device with a forged identity", async () => {
    const w = world();
    const { context } = await w.device("forger");
    await context.addCookies([
      {
        name: "sf_device",
        value: randomBytes(32).toString("base64url"),
        url: "http://localhost:8799/api/",
      },
    ]);
    await w.call("forger", "GET", `/api/events/${w.event().token}/result`);
  });
  step("the result is requested from a device that only claimed in another event", async () => {
    const w = world();
    const first = w.event();
    await createEvent("other organizer", {
      name: "Otro evento",
      participants: ["Ana", "Beto", "Carla"],
    });
    await claimName("outsider", "Ana", "Otro evento");
    w.current = first;
    await w.call("outsider", "GET", `/api/events/${first.token}/result`);
  });
  step("the response contains only the secret friend of {string}", (name: string) => {
    const body = asBody<{ receiver: string; others: string[]; alreadyRevealed: boolean }>();
    expect(world().reply.status).toBe(200);
    expect(Object.keys(body).toSorted()).toEqual(["alreadyRevealed", "others", "receiver"]);
    expect(body.receiver).not.toBe(name);
    expect(body.others).not.toContain(name);
  });

  step(
    "every participant claims their name from their own device and fetches their secret friend",
    async () => {
      const w = world();
      const names = w.event().participants;
      const results = new Map<string, string>();
      for (const name of names) {
        expect((await claimName(name, name)).status).toBe(200);
        const reply = await fetchResult(name);
        expect(reply.status).toBe(200);
        results.set(name, (reply.body as { receiver: string }).receiver);
      }
      w.notes.set("results", results);
    },
  );
  step("no participant drew their own name", () => {
    const results = world().notes.get("results") as Map<string, string>;
    for (const [giver, receiver] of results) expect(receiver).not.toBe(giver);
  });
  step("every participant is the secret friend of exactly one other participant", () => {
    const results = world().notes.get("results") as Map<string, string>;
    expect([...results.values()].toSorted()).toEqual([...results.keys()].toSorted());
  });
  personStep("{who} fetches the secret friend again", async (person: string) => {
    await fetchResult(person);
  });
  personStep("{who} gets the same secret friend", (person: string) => {
    const first = world().notes.get(`receiver:${person}`);
    expect((world().reply.body as { receiver: string }).receiver).toBe(first);
  });

  // --- Create event through the API -----------------------------------------------

  step("an event with {int} participants is created through the API", async (count: number) => {
    const w = world();
    await w.call("creator", "POST", "/api/events", {
      name: "Navidad 2026",
      participants: numbered(count),
      password: "secreto123",
    });
  });
  step(
    "two events named {string} with participants {string} are created",
    async (name: string, names: string) => {
      const w = world();
      const participants = names.split(",").map((n) => n.trim());
      const tokens: string[] = [];
      for (const owner of ["first", "second"]) {
        const event = await createEvent(owner, { name, participants });
        tokens.push(event.token);
      }
      w.notes.set("tokens", tokens);
    },
  );
  step("each event has a different link", () => {
    const tokens = world().notes.get("tokens") as string[];
    expect(new Set(tokens).size).toBe(tokens.length);
  });
  step("an event is created", async () => {
    await createEvent("creator", { name: "Navidad 2026", participants: ["Ana", "Beto", "Carla"] });
  });
  step("the event link token carries at least 256 bits of randomness", () => {
    const token = world().event().token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43,}$/);
  });
  void receiverShown;
  void spinAndWait;
  void organizerPhone;
};
