import { defineSteps } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { type Device, recorded, swipe } from "./browser.ts";
import { baseUrl, WORKER_HEADER } from "./env.ts";
import { World } from "./world.ts";

const PASSWORD = "secreto123";
const OTHER_PHONE = " on another phone";

/** Spanish labels of the panel, keyed by the status named in the scenarios. */
const PANEL_STATUS: Readonly<Record<string, string>> = {
  available: "Pendiente",
  "picked the name": "Eligió su nombre",
  "has seen the result": "Ya vio su amigo secreto",
};

let world = new World();
export const resetWorld = async (): Promise<void> => {
  await world.dispose();
  world = new World();
};

type Keyword = "Given" | "When" | "Then" | "And" | "But";
type Register = (text: string, fn: (ctx: unknown, ...params: never[]) => unknown) => void;

const openEventLink = async (person: string): Promise<Device> => {
  const device = await world.device(person);
  await device.page.goto(world.eventLink);
  return device;
};

const pickName = async (person: string, name: string): Promise<void> => {
  const { page } = await world.device(person);
  if (!page.url().includes("/e?")) await page.goto(world.eventLink);
  await page.locator("#names").getByRole("button", { name }).click();
  await page.locator("#confirm").getByRole("button", { name: "Sí, soy yo" }).click();
  await page.locator("#spin").waitFor();
};

const swipeDown = async (person: string): Promise<void> => {
  const { page } = await world.device(person);
  await swipe(page, page.locator("[data-window]"), "down");
};

const receiverOf = async (person: string): Promise<string> => {
  const { page } = await world.device(person);
  await page.locator("#result").waitFor({ timeout: 20_000 });
  return (await page.textContent("#receiver")) ?? "";
};

const openPanelFromHome = async (person: string): Promise<void> => {
  const { page } = await world.device(person);
  await page.goto("/");
  await page.locator("#my-events-list a").first().click();
  await page.locator("#panel").waitFor();
};

const openPanelOnAnotherPhone = async (person: string): Promise<void> => {
  const { page } = await world.device(`${person}${OTHER_PHONE}`);
  await page.goto(world.eventLink.replace("/e?", "/admin?"));
};

defineSteps((keywords) => {
  const step = <P extends unknown[]>(text: string, fn: (...params: P) => unknown): void => {
    for (const keyword of ["Given", "When", "Then", "And", "But"] satisfies Keyword[])
      (keywords[keyword] as Register)(text, (_ctx, ...params) => fn(...(params as unknown as P)));
  };

  step(
    "{word} has created the event {string} with participants {string}",
    async (person: string, name: string, list: string) => {
      const { page } = await world.device(person);
      await page.goto("/nuevo");
      await page.fill("#name", name);
      await page.fill("#participant", list);
      await page.click("#add");
      await page.fill("#password", PASSWORD);
      await page.click("#submit");
      await page.locator("#done").waitFor();
      world.eventLink = (await page.textContent("#link")) ?? "";
      expect(world.eventLink).toMatch(/\/e\?t=[\w-]{43}$/);
    },
  );

  step("{word} copies the event link", async (person: string) => {
    await (await world.device(person)).page.locator("#copy").click();
  });
  step("the clipboard contains the event link", async () => {
    const { page } = await world.device("Ana");
    await page.getByRole("button", { name: "¡Copiado!" }).waitFor();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(world.eventLink);
  });

  step("{word} opens the event link", (person: string) => openEventLink(person));
  step("{word} has opened the event link", (person: string) => openEventLink(person));
  step("{word} reopens the event link", (person: string) => openEventLink(person));
  step("{word} has picked the name {string}", (person: string, name: string) =>
    pickName(person, name),
  );

  step("{word} swipes down on the roulette", (person: string) => swipeDown(person));
  step("{word} presses the spin button", async (person: string) => {
    await (await world.device(person)).page.locator("[data-spin]").click();
  });
  step("{word} has spun the roulette", async (person: string) => {
    await swipeDown(person);
    world.firstReceiver = await receiverOf(person);
  });

  step("the roulette celebrates with confetti and vibration and announces the result", async () => {
    const { page } = await world.device("Ana");
    await page.waitForFunction(
      () => document.querySelector("sf-roulette")?.getAttribute("data-state") === "done",
      undefined,
      { timeout: 20_000 },
    );
    const announced = await page.textContent("[data-announce]");
    expect(announced).toBeTruthy();
    expect(announced).not.toBe("Ana");
    expect(await page.locator("body > canvas").count()).toBeGreaterThan(0);
    expect((await recorded(page)).vibrations.length).toBeGreaterThan(0);
  });

  step(
    "{word} sees whom to give a gift to, and it is not {word}",
    async (person: string, self: string) => {
      const receiver = await receiverOf(person);
      expect(["Ana", "Beto", "Carla", "Dani"]).toContain(receiver);
      expect(receiver).not.toBe(self);
    },
  );
  step(
    "{word} sees the result of the draw, and it is not {word}",
    async (person: string, self: string) => {
      const receiver = await receiverOf(person);
      expect(["Ana", "Beto", "Carla", "Dani"]).toContain(receiver);
      expect(receiver).not.toBe(self);
    },
  );
  step("{word} sees the same result without the roulette", async (person: string) => {
    const { page } = await world.device(person);
    expect(await receiverOf(person)).toBe(world.firstReceiver);
    expect(await page.locator("#spin").isVisible()).toBe(false);
  });

  step("{word} sees the name {string} as taken", async (person: string, name: string) => {
    const { page } = await world.device(person);
    const button = page.locator("#names").getByRole("button", { name });
    await button.waitFor();
    expect(await button.isDisabled()).toBe(true);
  });

  step("{word} opens the organizer panel from the home page", (person: string) =>
    openPanelFromHome(person),
  );
  step("{word} has opened the organizer panel from the home page", (person: string) =>
    openPanelFromHome(person),
  );
  step("the panel shows {string} as {string}", async (name: string, status: string) => {
    const label = PANEL_STATUS[status];
    if (!label) throw new Error(`unknown panel status: ${status}`);
    const { page } = await world.device("Ana");
    await page.locator("#people li", { hasText: name }).getByText(label).waitFor();
  });
  step("{word} releases the name of {string}", async (person: string, name: string) => {
    const { page } = await world.device(person);
    await page.getByRole("button", { name: `Liberar el nombre de ${name}` }).click();
    await page.locator("#confirm-release").getByRole("button", { name: "Liberar" }).click();
  });

  step("{word} opens the organizer panel on another phone", (person: string) =>
    openPanelOnAnotherPhone(person),
  );
  step("{word} has opened the organizer panel on another phone", (person: string) =>
    openPanelOnAnotherPhone(person),
  );
  step("{word} is asked for the organizer password", async (person: string) => {
    await (await world.device(`${person}${OTHER_PHONE}`)).page.locator("#login").waitFor();
  });
  step("{word} enters the password {string}", async (person: string, password: string) => {
    const { page } = await world.device(`${person}${OTHER_PHONE}`);
    await page.fill("#login-password", password);
    await page.locator("#login-form").getByRole("button").click();
  });
  step("{word} sees the organizer panel of {string}", async (person: string, name: string) => {
    const { page } = await world.device(`${person}${OTHER_PHONE}`);
    await page.locator("#panel").waitFor();
    expect(await page.textContent("#panel-name")).toBe(name);
  });

  step("the pages {string} are served without running the Worker", async (paths: string) => {
    for (const path of paths.split(",").map((p) => p.trim())) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(200);
      expect(response.headers.get(WORKER_HEADER), `${path} ran the Worker`).toBeNull();
    }
  });
  step("{string} is answered by the Worker", async (path: string) => {
    const response = await fetch(`${baseUrl}${path}`);
    expect(response.status).toBe(200);
    expect(response.headers.get(WORKER_HEADER)).toBe("api");
  });
});
