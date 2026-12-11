import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/my_events.feature");
describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Scenario("Created and joined events", () => {});
  Scenario("A new device has no events", () => {});
});
