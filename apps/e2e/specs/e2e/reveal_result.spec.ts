import { runFeature } from "../../support/runner.ts";
import { resetScenario } from "../../support/scenario.ts";

await runFeature("features/reveal_result.feature", resetScenario);
