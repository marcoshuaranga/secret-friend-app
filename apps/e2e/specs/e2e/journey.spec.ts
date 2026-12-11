import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetWorld } from "../../support/journey.steps.ts";

const feature = await loadFeature("features/journey.feature");

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(resetWorld);

  Scenario("Pages are static and only the API runs the Worker", () => {});
  Scenario("The organizer copies the event link", () => {});
  Scenario("Swiping down spins the roulette and reveals a secret friend", () => {});
  Scenario("Reopening the link shows the same result without the roulette", () => {});
  Scenario("A picked name is shown as taken on another phone", () => {});
  Scenario("The spin button is an alternative to the swipe", () => {});
  Scenario("The panel shows who has picked a name", () => {});
  Scenario("The organizer releases a name from the panel", () => {});
  Scenario("A new phone is asked for the organizer password", () => {});
  Scenario("The right password opens the organizer panel on another phone", () => {});
});
