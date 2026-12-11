import { type Device, type DeviceOptions, newDevice } from "./browser.ts";
import { baseUrl } from "./env.ts";

export interface ApiReply {
  readonly status: number;
  readonly body: unknown;
}

export interface EventInfo {
  readonly id: string;
  readonly token: string;
  readonly name: string;
  readonly link: string;
  readonly participants: readonly string[];
}

/** Everything one scenario knows. Each person is a phone: an isolated browser context. */
export class World {
  readonly #devices = new Map<string, Device>();
  readonly events = new Map<string, EventInfo>();
  current: EventInfo | undefined;
  eventLink = "";
  firstReceiver = "";
  reply: ApiReply = { status: 0, body: undefined };
  readonly notes = new Map<string, unknown>();

  async device(person: string, options?: DeviceOptions): Promise<Device> {
    const existing = this.#devices.get(person);
    if (existing) return existing;
    const created = await newDevice(options);
    this.#devices.set(person, created);
    return created;
  }

  /** Calls the API from the person's phone, so its cookies are shared with its pages. */
  async call(person: string, method: string, path: string, data?: unknown): Promise<ApiReply> {
    const { context } = await this.device(person);
    const response = await context.request.fetch(`${baseUrl}${path}`, {
      method,
      ...(data === undefined ? {} : { data }),
    });
    const text = await response.text();
    this.reply = { status: response.status(), body: text ? JSON.parse(text) : undefined };
    return this.reply;
  }

  event(name?: string): EventInfo {
    const found = name ? this.events.get(name) : this.current;
    if (!found) throw new Error(`No event${name ? ` named ${name}` : ""} in this scenario`);
    return found;
  }

  /** Closes the person's phone, as if they had wiped the browser; the next use is a fresh one. */
  async forget(person: string): Promise<void> {
    await this.#devices.get(person)?.context.close();
    this.#devices.delete(person);
  }

  async dispose(): Promise<void> {
    await Promise.all([...this.#devices.values()].map((device) => device.context.close()));
  }
}
