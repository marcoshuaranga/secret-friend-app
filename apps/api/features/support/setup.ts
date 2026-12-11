import { afterAll, beforeAll } from "vitest";
import "./steps.ts";
import { startDb, stopDb } from "./world.ts";

beforeAll(startDb, 60_000);
afterAll(stopDb);
