import type { Page } from "playwright";
import { expect } from "vitest";
import { type Device, recorded, swipe } from "../browser.ts";
import { personStep, step, type Table } from "../runner.ts";
import {
  claimName,
  createEvent,
  fetchResult,
  list,
  ORGANIZER,
  publicEvent,
  world,
} from "../scenario.ts";

const STATUS: Readonly<Record<string, string>> = {
  available: "Pendiente",
  "has picked the name": "Eligió su nombre",
  "has seen the result": "Ya vio su amigo secreto",
};

const formatDate = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** The phone the organizer is currently using (it changes when they move to a new device). */
const organizerPhone = (): string => (world().notes.get("organizerPhone") as string) ?? ORGANIZER;

const resolve = (person: string): string =>
  person === ORGANIZER
    ? organizerPhone()
    : ((world().notes.get(`phoneOf:${person}`) as string) ?? person);

const phone = async (person: string): Promise<Device> => world().device(resolve(person));

const onEvent = async (person: string): Promise<Page> => {
  const { page } = await phone(person);
  if (!page.url().includes("/e?")) await page.goto(world().eventLink);
  return page;
};

const openEvent = async (person: string): Promise<void> => {
  const { page } = await phone(person);
  await page.goto(world().eventLink);
};

const openPanel = async (person: string): Promise<void> => {
  const { page } = await phone(person);
  await page.goto(world().eventLink.replace("/e?", "/admin?"));
};

const pick = async (person: string, name: string): Promise<void> => {
  const page = await onEvent(person);
  await page.locator("#names").getByRole("button", { name, exact: true }).click();
};

const confirm = async (person: string): Promise<void> => {
  const { page } = await phone(person);
  await page.locator("#confirm").getByRole("button", { name: "Sí, soy yo" }).click();
  await page.locator("#spin").waitFor();
};

const spinBySwipe = async (person: string): Promise<void> => {
  const page = await onEvent(person);
  await page.locator("[data-window]").waitFor();
  await swipe(page, page.locator("[data-window]"), "down");
};

const waitUntilDone = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => document.querySelector("sf-roulette")?.getAttribute("data-state") === "done",
    undefined,
    { timeout: 20_000 },
  );
};

const spinAndWait = async (person: string): Promise<void> => {
  await spinBySwipe(person);
  const { page } = await phone(person);
  await waitUntilDone(page);
};

const receiverShown = async (person: string): Promise<string> => {
  const { page } = await phone(person);
  await page.locator("#result").waitFor({ timeout: 20_000 });
  return (await page.textContent("#receiver")) ?? "";
};

const nameState = async (name: string): Promise<boolean> =>
  (await publicEvent("observer")).participants.find((p) => p.name === name)?.taken ?? false;

const waitForTaken = async (name: string, taken: boolean): Promise<void> => {
  await expect.poll(() => nameState(name), { timeout: 10_000 }).toBe(taken);
};

const fillCreateForm = async (
  person: string,
  data: {
    name?: string;
    participants?: readonly string[];
    password?: string;
    date?: string;
    budget?: string;
    blank?: boolean;
  },
): Promise<void> => {
  const { page } = await phone(person);
  if (!page.url().endsWith("/nuevo")) await page.goto("/nuevo");
  await page.fill("#name", data.name ?? "");
  for (let i = 0; i < (data.participants?.length ?? 0); i += 4) {
    await page.fill("#participant", (data.participants ?? []).slice(i, i + 4).join(", "));
    await page.click("#add");
  }
  if (data.blank) await page.fill("#participant", "   ");
  if (data.date) await page.fill("#date", data.date);
  if (data.budget) await page.fill("#budget", data.budget);
  await page.fill("#password", data.password ?? "");
  await page.click("#submit");
};

const created = async (person: string): Promise<void> => {
  const { page } = await phone(person);
  await page.locator("#done").waitFor();
  const link = (await page.textContent("#link")) ?? "";
  expect(link).toMatch(/\/e\?t=[\w-]{43}$/);
  const token = link.split("t=")[1] ?? "";
  const w = world();
  const info = {
    id: "",
    token,
    name: "",
    link,
    participants: [] as readonly string[],
  };
  w.current = info;
  w.eventLink = link;
};

const PROBLEMS: Readonly<
  Record<
    string,
    { data: () => Parameters<typeof fillCreateForm>[1]; field: string; message?: RegExp }
  >
> = {
  "no event name": { data: () => ({ participants: ["Ana", "Beto", "Carla"] }), field: "name" },
  "only 2 participants": {
    data: () => ({ participants: ["Ana", "Beto"] }),
    field: "participants",
    message: /al menos 3/,
  },
  "51 participants": {
    data: () => ({ participants: Array.from({ length: 51 }, (_, i) => `Persona ${i + 1}`) }),
    field: "participants",
    message: /50/,
  },
  'the names "Ana, Beto, ana"': {
    data: () => ({ participants: ["Ana", "Beto", "ana"] }),
    field: "participants",
    message: /ya está en la lista/,
  },
  'the names "Ana, Aná, Beto"': {
    data: () => ({ participants: ["Ana", "Aná", "Beto"] }),
    field: "participants",
    message: /ya está en la lista/,
  },
  "a blank participant name": {
    data: () => ({ participants: ["Ana", "Beto", "Carla"], blank: true }),
    field: "participants",
    message: /necesita un nombre/,
  },
  "a password of 7 characters": {
    data: () => ({ participants: ["Ana", "Beto", "Carla"], password: "1234567" }),
    field: "password",
  },
};

const EXPLANATIONS: Readonly<Record<string, string>> = {
  "the event needs a name": "no event name",
  "at least 3 participants are needed": "only 2 participants",
  "at most 50 participants are allowed": "51 participants",
  "every participant needs a name": "a blank participant name",
  "the password needs at least 8 characters": "a password of 7 characters",
};

export const registerUiSteps = (): void => {
  // --- Creating and sharing -------------------------------------------------------

  personStep("{who} is on the create event page", async (person: string) => {
    await (await phone(person)).page.goto("/nuevo");
  });
  personStep(
    "{who} creates the event {string} with participants {string} and a valid password",
    async (person: string, name: string, names: string) => {
      await fillCreateForm(person, { name, participants: list(names), password: "secreto123" });
    },
  );
  personStep(
    "{who} creates the event {string} with:",
    async (person: string, name: string, table: Table) => {
      const row = table[0] ?? {};
      await fillCreateForm(person, {
        name,
        participants: list(row.participants ?? ""),
        password: "secreto123",
        ...(row.date ? { date: row.date } : {}),
        ...(row.budget ? { budget: row.budget } : {}),
      });
    },
  );
  step("the event is created", async () => {
    await created(organizerPhone());
  });
  step("the organizer sees the event link", async () => {
    const { page } = await phone(ORGANIZER);
    expect(await page.textContent("#link")).toMatch(/\/e\?t=/);
  });
  step("the organizer is reminded to keep the organizer password", async () => {
    const { page } = await phone(ORGANIZER);
    await expect
      .poll(() => page.locator("#done").textContent())
      .toMatch(/contraseña de organizador/);
  });
  step(
    "anyone opening the event link sees the date {string} and the budget {string}",
    async (date: string, budget: string) => {
      const { page } = await world().device("visitor");
      await page.goto(world().eventLink);
      await page.locator("#event-meta").waitFor();
      const meta = (await page.textContent("#event-meta")) ?? "";
      expect(meta).toContain(formatDate(date));
      expect(meta).toContain(`Presupuesto: ${budget}`);
    },
  );
  step(
    "the organizer has created the event {string} with participants {string}",
    async (name: string, names: string) => {
      await fillCreateForm(ORGANIZER, { name, participants: list(names), password: "secreto123" });
      await created(ORGANIZER);
    },
  );
  step(
    "the organizer has just created the event {string} with participants {string}",
    async (name: string, names: string) => {
      await fillCreateForm(ORGANIZER, { name, participants: list(names), password: "secreto123" });
      await created(ORGANIZER);
    },
  );
  step("the organizer's device supports native sharing", async () => {
    await world().device(ORGANIZER);
  });
  step("the organizer's device does not support native sharing", async () => {
    await world().device(ORGANIZER, { without: ["share"] });
  });
  step("the organizer copies the event link", async () => {
    await (await phone(ORGANIZER)).page.locator("#copy").click();
  });
  step("the clipboard contains the event link", async () => {
    const { page } = await phone(ORGANIZER);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(world().eventLink);
  });
  step("the organizer is told the link was copied", async () => {
    await (await phone(ORGANIZER)).page.getByRole("button", { name: "¡Copiado!" }).waitFor();
  });
  step("the organizer shares the event link", async () => {
    await (await phone(ORGANIZER)).page.locator("#share").click();
  });
  step("the device share menu opens with the event link", async () => {
    const { page } = await phone(ORGANIZER);
    await expect.poll(async () => (await recorded(page)).shares[0]?.url).toBe(world().eventLink);
  });
  step("the organizer looks at the created event", async () => {
    await (await phone(ORGANIZER)).page.locator("#done").waitFor();
  });
  step("the organizer can copy the event link", async () => {
    expect(await (await phone(ORGANIZER)).page.locator("#copy").isVisible()).toBe(true);
  });
  step("the organizer is not offered the device share menu", async () => {
    expect(await (await phone(ORGANIZER)).page.locator("#share").isVisible()).toBe(false);
  });

  step("the organizer opens the organizer panel on the same device", () => openPanel(ORGANIZER));
  step("the organizer opens the organizer panel", () => openPanel(ORGANIZER));
  step("the organizer sees the organizer panel", async () => {
    await (await phone(ORGANIZER)).page.locator("#panel").waitFor();
  });
  step("the organizer is not asked for the organizer password", async () => {
    expect(await (await phone(ORGANIZER)).page.locator("#login").isVisible()).toBe(false);
  });

  // --- Picking a name -------------------------------------------------------------

  personStep("{who} opens the event link", (person: string) => openEvent(person));
  personStep("{who} has opened the event link", (person: string) => openEvent(person));
  personStep("{who} reopens the event link on the same device", (person: string) =>
    openEvent(person),
  );
  personStep("{who} opens the event link in another browser", (person: string) => {
    world().notes.set(`phoneOf:${person}`, `${person} (another browser)`);
    return openEvent(person);
  });
  personStep("{who} sees the participants {string}", async (person: string, names: string) => {
    const { page } = await phone(person);
    await page.locator("#names li").first().waitFor();
    expect(await page.locator("#names li button > span:first-child").allTextContents()).toEqual(
      list(names),
    );
  });
  step("every participant is shown as available", async () => {
    const { page } = await phone("Ana");
    expect(await page.locator("#names button:disabled").count()).toBe(0);
  });
  personStep("{who} picks {string} from the list", (person: string, name: string) =>
    pick(person, name),
  );
  personStep("{who} has picked {string} from the list", (person: string, name: string) =>
    pick(person, name),
  );
  personStep("{who} is asked to confirm being {string}", async (person: string, name: string) => {
    const { page } = await phone(person);
    await expect.poll(() => page.locator("#confirm-title").textContent()).toBe(`¿Eres ${name}?`);
    expect(await page.locator("#confirm").evaluate((d) => (d as HTMLDialogElement).open)).toBe(
      true,
    );
  });
  step("{string} is still available", async (name: string) => {
    expect(await nameState(name)).toBe(false);
  });
  step("{string} is still taken", async (name: string) => {
    expect(await nameState(name)).toBe(true);
  });
  personStep("{who} confirms being {string}", (person: string) => confirm(person));
  personStep("{who} sees the roulette", async (person: string) => {
    const { page } = await phone(person);
    await page.locator("#spin").waitFor();
    expect(await page.locator("[data-window]").isVisible()).toBe(true);
  });
  step("{string} is shown as taken to everyone else", async (name: string) => {
    const { page } = await world().device("another phone");
    await page.goto(world().eventLink);
    const button = page.locator("#names").getByRole("button", { name: new RegExp(`^${name}`) });
    await button.waitFor();
    expect(await button.isDisabled()).toBe(true);
  });
  personStep("{who} cancels the confirmation", async (person: string) => {
    const { page } = await phone(person);
    await page.locator("#confirm").getByRole("button", { name: "Cancelar" }).click();
  });
  personStep("{who} is back on the participant list", async (person: string) => {
    await (await phone(person)).page.locator("#pick").waitFor();
  });
  personStep("{who} sees {string} marked as taken", async (person: string, name: string) => {
    const { page } = await phone(person);
    const button = page.locator("#names").getByRole("button", { name: new RegExp(`^${name}`) });
    await button.waitFor();
    expect(await button.isDisabled()).toBe(true);
    expect(await button.textContent()).toContain("Tomado");
  });
  personStep("{who} cannot pick {string}", async (person: string, name: string) => {
    const { page } = await phone(person);
    expect(
      await page
        .locator("#names")
        .getByRole("button", { name: new RegExp(`^${name}`) })
        .isDisabled(),
    ).toBe(true);
  });
  personStep("{who} is recognized as {string}", async (person: string, name: string) => {
    const { page } = await phone(person);
    await expect.poll(() => page.locator("#me-name").textContent()).toBe(name);
  });
  personStep("{who} is not asked to pick a name", async (person: string) => {
    expect(await (await phone(person)).page.locator("#pick").isVisible()).toBe(false);
  });
  personStep("{who} sees the participant list", async (person: string) => {
    await (await phone(person)).page.locator("#pick").waitFor();
  });
  personStep(
    "{who} is told that another browser counts as another device and the organizer can release the name",
    async (person: string) => {
      const { page } = await phone(person);
      const hint = (await page.locator("#taken-hint").textContent()) ?? "";
      expect(hint).toMatch(/otro navegador/i);
      expect(hint).toMatch(/organizador/);
    },
  );
  personStep("{who} claims the name {string}", async (person: string, name: string) => {
    await pick(person, name);
    await confirm(person);
  });

  // --- The roulette ---------------------------------------------------------------

  personStep("{who} swipes down on the roulette", (person: string) => spinBySwipe(person));
  personStep("{who} presses the spin button", async (person: string) => {
    const page = await onEvent(person);
    await page.locator("[data-spin]").click();
  });
  personStep("{who} spins the roulette", (person: string) => spinAndWait(person));
  personStep("{who} has spun the roulette", async (person: string) => {
    await spinAndWait(person);
    world().firstReceiver = await receiverShown(person);
  });
  personStep("{who} has spun the roulette as {string}", async (person: string) => {
    await spinAndWait(person);
    world().firstReceiver = await receiverShown(person);
  });
  for (const direction of ["up", "left", "right"] as const) {
    personStep(`{who} swipes ${direction} on the roulette`, async (person: string) => {
      const page = await onEvent(person);
      await page.locator("[data-window]").waitFor();
      await swipe(page, page.locator("[data-window]"), direction);
      await page.waitForTimeout(800);
    });
  }
  step("the roulette spins", async () => {
    const { page } = await phone("Ana");
    await expect
      .poll(async () => (await recorded(page)).rouletteStates, { timeout: 10_000 })
      .toContain("spinning");
  });
  step("the roulette reveals a secret friend", async () => {
    const { page } = await phone("Ana");
    await waitUntilDone(page);
    const announced = (await page.textContent("[data-announce]")) ?? "";
    expect(announced).toBeTruthy();
    expect(announced).not.toBe("Ana");
  });
  step("the roulette does not spin", async () => {
    const { page } = await phone("Ana");
    expect((await recorded(page)).rouletteStates).not.toContain("spinning");
  });
  step("the roulette only shows the names {string}", async (names: string) => {
    const { page } = await phone("Ana");
    const shown = new Set(await page.locator("[data-reel] li").allTextContents());
    for (const name of shown) if (name.trim()) expect(list(names)).toContain(name.trim());
    expect(shown.size).toBeGreaterThan(0);
  });
  step("the roulette stops on the secret friend the server assigned to Ana", async () => {
    const { page } = await phone("Ana");
    const announced = (await page.textContent("[data-announce]")) ?? "";
    const reply = await fetchResult("Ana");
    expect((reply.body as { receiver: string }).receiver).toBe(announced);
  });
  step("the phone does not support vibration", async () => {
    const device = await phone("Ana");
    await onEvent("Ana");
    await (await import("../browser.ts")).removeCapability(device, "vibrate");
  });
  step("the phone supports vibration", async () => {
    await onEvent("Ana");
  });
  step("the secret friend's name is highlighted", async () => {
    const { page } = await phone("Ana");
    await waitUntilDone(page);
    expect(await page.textContent("[data-announce]")).toBeTruthy();
  });
  step("confetti is shown", async () => {
    const { page } = await phone("Ana");
    await expect.poll(() => page.locator("body > canvas").count()).toBeGreaterThan(0);
  });
  step("no confetti is shown", async () => {
    const { page } = await phone("Ana");
    expect(await page.locator("body > canvas").count()).toBe(0);
  });
  step("the phone vibrates briefly", async () => {
    const { page } = await phone("Ana");
    expect((await recorded(page)).vibrations.length).toBeGreaterThan(0);
  });
  step("the phone does not vibrate", async () => {
    const { page } = await phone("Ana");
    expect((await recorded(page)).vibrations).toHaveLength(0);
  });
  step("no sound is played", async () => {
    const { page } = await phone("Ana");
    expect((await recorded(page)).audio).toHaveLength(0);
  });
  personStep("{who} has turned the roulette sound on", async (person: string) => {
    const page = await onEvent(person);
    await page.evaluate(() => customElements.whenDefined("sf-roulette"));
    await page.locator("[data-sound]").scrollIntoViewIfNeeded();
    await page.locator("[data-sound]").click();
    await expect.poll(() => page.locator("[data-sound]").getAttribute("aria-pressed")).toBe("true");
  });
  personStep(
    "{who} opens the roulette of another event on the same device",
    async (person: string) => {
      const w = world();
      await createEvent("someone", { name: "Cumpleaños", participants: ["Ana", "Beto", "Carla"] });
      await claimName(person, "Ana", "Cumpleaños");
      const { page } = await phone(person);
      await page.goto(w.event("Cumpleaños").link);
      await page.locator("[data-sound]").waitFor();
    },
  );
  step("the roulette sound is on", async () => {
    const { page } = await phone("Ana");
    expect(await page.locator("[data-sound]").getAttribute("aria-pressed")).toBe("true");
  });
  personStep("{who} prefers reduced motion", async (person: string) => {
    const { page } = await phone(person);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(world().eventLink);
  });
  step("the secret friend is revealed without a long spin", async () => {
    const { page } = await phone("Ana");
    const started = Date.now();
    await waitUntilDone(page);
    expect(Date.now() - started).toBeLessThan(2000);
  });
  personStep("{who} tries to spin the roulette again by swiping down", async (person: string) => {
    const { page } = await phone(person);
    const window = page.locator("[data-window]");
    if (await window.isVisible()) await swipe(page, window, "down");
    await page.waitForTimeout(500);
  });
  personStep(
    "{who} tries to spin the roulette again by pressing the spin button",
    async (person: string) => {
      const { page } = await phone(person);
      const button = page.locator("[data-spin]");
      if (await button.isVisible()) await button.click();
      await page.waitForTimeout(500);
    },
  );
  step("the roulette does not spin again", async () => {
    const { page } = await phone("Ana");
    expect(await page.locator("#spin").isVisible()).toBe(false);
    expect(await page.locator("#result").isVisible()).toBe(true);
  });
  personStep("{who} still sees the same secret friend", async (person: string) => {
    expect(await receiverShown(person)).toBe(world().firstReceiver);
  });
  personStep("{who} sees the same secret friend", async (person: string) => {
    expect(await receiverShown(person)).toBe(world().firstReceiver);
  });
  personStep("{who} does not see the roulette", async (person: string) => {
    expect(await (await phone(person)).page.locator("[data-window]").isVisible()).toBe(false);
  });
  personStep("{who} sees the roulette ready to spin", async (person: string) => {
    const { page } = await phone(person);
    await page.locator("#spin").waitFor();
    expect(await page.locator("[data-spin]").isEnabled()).toBe(true);
  });

  // --- The result -----------------------------------------------------------------

  personStep("{who} reveals the secret friend", async (person: string) => {
    await spinAndWait(person);
    world().firstReceiver = await receiverShown(person);
  });
  personStep("{who} sees the secret friend's name", async (person: string) => {
    expect(await receiverShown(person)).toBeTruthy();
  });
  personStep("{who} sees the exchange date {opt}", async (person: string, date?: string) => {
    const { page } = await phone(person);
    const meta = (await page.textContent("#event-meta")) ?? "";
    if (date) expect(meta).toContain(formatDate(date));
    else expect(meta).not.toMatch(/\d{4}/);
  });
  personStep("{who} sees the budget {opt}", async (person: string, budget?: string) => {
    const { page } = await phone(person);
    const meta = (await page.textContent("#event-meta")) ?? "";
    if (budget) expect(meta).toContain(`Presupuesto: ${budget}`);
    else expect(meta).not.toContain("Presupuesto");
  });

  // --- Privacy in the browser -----------------------------------------------------

  step(
    "no network response received by Ana's device contains another participant's assignment",
    async () => {
      const bodies = await (await phone("Ana")).responses();
      const text = JSON.stringify(bodies);
      expect(text).not.toMatch(/giver|assignments|receiverId/i);
      expect(bodies.filter((b) => b && typeof b === "object" && "receiver" in b)).toHaveLength(1);
    },
  );
  step("no data stored on Ana's device contains another participant's assignment", async () => {
    const { page } = await phone("Ana");
    const stored = await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    );
    expect(stored).not.toMatch(/giver|assignments|receiver/i);
  });

  // --- Creating: invalid data (outline steps) -------------------------------------

  for (const [problem, { data }] of Object.entries(PROBLEMS)) {
    personStep(`{who} tries to create an event with ${problem}`, async (person: string) => {
      world().notes.set("problem", problem);
      await fillCreateForm(person, {
        name: problem === "no event name" ? "" : "Navidad 2026",
        password: "secreto123",
        ...data(),
      });
    });
  }
  step("the event is not created", async () => {
    const { page } = await phone(ORGANIZER);
    await page.waitForTimeout(500);
    expect(
      await page.locator("#done").isVisible(),
      `${world().notes.get("problem")} | ${await page.locator("#count").textContent()} | ${await page.locator("#form-error").textContent()}`,
    ).toBe(false);
  });
  for (const [explanation, problem] of Object.entries(EXPLANATIONS)) {
    personStep(`{who} is told that ${explanation}`, async (person: string) => {
      const spec = PROBLEMS[problem];
      const { page } = await phone(person);
      const text = await page.locator(`[data-error-for=${spec?.field}]`).textContent();
      expect(text, explanation).toBeTruthy();
      if (spec?.message) expect(text).toMatch(spec.message);
    });
  }
  personStep(
    "{who} is told that every participant needs a different name",
    async (person: string) => {
      const { page } = await phone(person);
      expect(await page.locator("[data-error-for=participants]").textContent()).toMatch(
        /ya está en la lista/,
      );
    },
  );
};

export {
  fillCreateForm,
  openEvent,
  openPanel,
  organizerPhone,
  phone,
  receiverShown,
  STATUS,
  spinAndWait,
  waitForTaken,
};
