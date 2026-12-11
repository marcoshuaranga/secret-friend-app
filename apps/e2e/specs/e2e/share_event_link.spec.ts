import { runFeature } from "../../support/runner.ts";
import { resetScenario } from "../../support/scenario.ts";

await runFeature("features/share_event_link.feature", resetScenario);
