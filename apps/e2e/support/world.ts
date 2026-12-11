import { type Device, newDevice } from "./browser.ts";

/** Everything one scenario knows. Each person is a phone: an isolated browser context. */
export class World {
  readonly #devices = new Map<string, Device>();
  eventLink = "";
  firstReceiver = "";

  async device(person: string): Promise<Device> {
    const existing = this.#devices.get(person);
    if (existing) return existing;
    const created = await newDevice();
    this.#devices.set(person, created);
    return created;
  }

  async dispose(): Promise<void> {
    await Promise.all([...this.#devices.values()].map((device) => device.context.close()));
  }
}
