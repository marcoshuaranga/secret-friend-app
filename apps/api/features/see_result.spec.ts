import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/see_result.feature");
describeFeature(feature, ({ Background, Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Background(() => {});
  Scenario("Seeing my result for the first time", () => {});
  Scenario("The second time it says the result was already seen and it does not change", () => {});
  Scenario("Without picking a name there is no result", () => {});
  Scenario("Every participant sees only their own assignment and the draw is valid", () => {});
});
