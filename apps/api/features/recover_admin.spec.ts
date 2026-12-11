import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { resetScenario } from "./support/world.ts";

const feature = await loadFeature("features/recover_admin.feature");
describeFeature(feature, ({ Background, Scenario, Rule, AfterEachScenario }) => {
  AfterEachScenario(resetScenario);
  Background(() => {});
  Scenario("The fingerprint suggests the event but grants no access", () => {});
  Scenario("A different fingerprint suggests nothing", () => {});
  Scenario("With the right password the device becomes an administrator", () => {});
  Scenario("A wrong password grants no access", () => {});

  Rule("Five wrong passwords in an hour block the login", ({ RuleScenario }) => {
    RuleScenario("After 5 failed attempts even the right password is blocked", () => {});
    RuleScenario("The block is lifted an hour later", () => {});
  });
});
