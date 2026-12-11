import { runFeature } from "../../support/runner.ts";
import { resetScenario } from "../../support/scenario.ts";

await runFeature("features/organizer_recovery.feature", resetScenario);
