import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/manage_event.feature");
describeFeature(feature, ({ Background, Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Background(() => {});
  Scenario(
    "The panel shows who picked a name and who saw the result, without assignments",
    () => {},
  );
  Scenario("Only an administrator sees the panel", () => {});
  Scenario(
    "Releasing a name lets it be picked again from another device, and spun again",
    () => {},
  );
  Scenario("Editing the event details", () => {});
  Scenario("Deleting the event", () => {});
});
