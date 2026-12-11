import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/pick_name.feature");
describeFeature(feature, ({ Background, Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Background(() => {});
  Scenario("Picking a free name", () => {});
  Scenario("A taken name cannot be picked from another device", () => {});
  Scenario("Picking my own name again does not fail", () => {});
  Scenario("A device can only have one name per event", () => {});
  Scenario("A made-up link gives an error", () => {});
});
