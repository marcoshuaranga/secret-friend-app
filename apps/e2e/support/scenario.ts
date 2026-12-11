import { baseUrl } from "./env.ts";
import { World } from "./world.ts";

let current = new World();

export const world = (): World => current;

export const resetScenario = async (): Promise<void> => {
  await current.dispose();
  current = new World();
};

export const PASSWORD = "secreto123";
export const ORGANIZER = "organizer";

export interface NewEvent {
  readonly name: string;
  readonly participants: readonly string[];
  readonly password?: string;
  readonly date?: string | undefined;
  readonly budget?: string | undefined;
  readonly fingerprint?: string | undefined;
}

export const list = (names: string): string[] =>
  names
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

export const numbered = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `Persona ${index + 1}`);

const clean = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/** Creates an event through the API from the person's phone and makes it the current one. */
export const createEvent = async (person: string, event: NewEvent) => {
  const w = world();
  const reply = await w.call(
    person,
    "POST",
    "/api/events",
    clean({
      ...event,
      password: event.password ?? PASSWORD,
      participants: [...event.participants],
    }),
  );
  if (reply.status !== 201) throw new Error(`Could not create the event: ${JSON.stringify(reply)}`);
  const { id, token } = reply.body as { id: string; token: string };
  const info = {
    id,
    token,
    name: event.name,
    link: `${baseUrl}/e?t=${token}`,
    participants: event.participants,
  };
  w.events.set(event.name, info);
  w.current = info;
  w.eventLink = info.link;
  return info;
};

export const publicEvent = async (person: string, name?: string) => {
  const w = world();
  const reply = await w.call(person, "GET", `/api/events/${w.event(name).token}`);
  return reply.body as {
    name: string;
    date: string | null;
    budget: string | null;
    participants: { id: string; name: string; taken: boolean }[];
    me: { participantId: string; revealed: boolean } | null;
    isAdmin: boolean;
  };
};

export const claimName = async (person: string, name: string, eventName?: string) => {
  const w = world();
  const event = await publicEvent("observer", eventName);
  const found = event.participants.find((p) => p.name === name);
  if (!found) throw new Error(`No participant named ${name}`);
  return w.call(person, "POST", `/api/events/${w.event(eventName).token}/claim`, {
    participantId: found.id,
  });
};

export const fetchResult = async (person: string, eventName?: string) => {
  const w = world();
  return w.call(person, "GET", `/api/events/${w.event(eventName).token}/result`);
};
