import {
  getVitestCucumberConfiguration,
  setVitestCucumberConfiguration,
} from "@amiceli/vitest-cucumber";
import { afterAll } from "vitest";
import { closeBrowser } from "./browser.ts";

/** `@wip`: defined in Gherkin, steps not implemented yet. */
setVitestCucumberConfiguration({ ...getVitestCucumberConfiguration(), excludeTags: ["wip"] });

afterAll(closeBrowser);

import "./steps/index.ts";
