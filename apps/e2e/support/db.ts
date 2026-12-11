import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { stateDir } from "./env.ts";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** The local D1 file behind `wrangler dev`: the only way to move time in a real Worker. */
const open = (): DatabaseSync => {
  const dir = join(stateDir(), "v3", "d1", "miniflare-D1DatabaseObject");
  const file = readdirSync(dir).find((name) => name.endsWith(".sqlite"));
  if (!file) throw new Error(`No D1 database found in ${dir}`);
  return new DatabaseSync(join(dir, file));
};

const withDb = <T>(work: (db: DatabaseSync) => T): T => {
  const db = open();
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    return work(db);
  } finally {
    db.close();
  }
};

/** Makes an event look as if it had been created `days` days ago (it lives 90 days). */
export const ageEvent = (eventId: string, days: number): void =>
  withDb((db) => {
    const created = Date.now() - days * DAY;
    db.prepare("UPDATE events SET created_at = ?, expires_at = ? WHERE id = ?").run(
      created,
      created + 90 * DAY,
      eventId,
    );
  });

/** Moves the start of the failed-login window back in time. */
export const ageLoginWindow = (eventId: string, hours: number): void =>
  withDb((db) => {
    db.prepare("UPDATE events SET login_window_start = ? WHERE id = ?").run(
      Date.now() - hours * HOUR,
      eventId,
    );
  });

/** Everything stored on the server about the event, for privacy checks. */
export const claimedDeviceOf = (eventId: string, participantName: string): string | null =>
  withDb(
    (db) =>
      (
        db
          .prepare("SELECT device_id FROM participants WHERE event_id = ? AND name = ?")
          .get(eventId, participantName) as { device_id: string | null } | undefined
      )?.device_id ?? null,
  );
