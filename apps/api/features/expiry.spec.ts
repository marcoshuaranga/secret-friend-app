import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/expiry.feature");
describeFeature(feature, ({ Background, Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Background(() => {});
  Scenario("The event is still available at 89 days", () => {});
  Scenario("The event no longer exists at 90 days", () => {});
});
