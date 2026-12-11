import { runFeature } from "../../support/runner.ts";
import { resetScenario } from "../../support/scenario.ts";

await runFeature("features/draw_integrity.feature", resetScenario);
