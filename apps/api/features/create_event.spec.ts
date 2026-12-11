import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/create_event.feature");
describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Scenario("The organizer creates an event and becomes its administrator", () => {});
  Scenario("The largest allowed group of 50 participants is accepted", () => {});
  Scenario("An event with repeated names is rejected", () => {});
  Scenario("An event without an organizer password is rejected", () => {});
  Scenario("Public event data reveals no assignments", () => {});
  Scenario("API responses come from the Worker and are not cached", () => {});
});
