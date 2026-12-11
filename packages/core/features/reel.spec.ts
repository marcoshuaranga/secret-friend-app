import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { buildReel, seededRandomInt } from "../src/index.ts";

const feature = await loadFeature("features/reel.feature");

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline("The reel ends on the real result", ({ Given, When, Then, And }, vars) => {
    let others: readonly string[] = [];
    let reel: readonly string[] = [];

    Given(
      'Ana sees the roulette with the other participants "<others>" and the result is "<result>"',
      () => {
        others = String(vars.others)
          .split(",")
          .map((name) => name.trim());
      },
    );
    When("the reel is generated with the seed <seed>", () => {
      reel = buildReel(seededRandomInt(Number(vars.seed)))(String(vars.result), others);
    });
    Then('the reel ends on "<result>"', () => {
      expect(reel.at(-1)).toBe(vars.result);
    });
    And('the reel does not contain "Ana"', () => {
      expect(reel).not.toContain("Ana");
    });
    And("the reel never repeats a name in a row", () => {
      reel.forEach((name, index) => {
        expect(name, `repeated at position ${index}`).not.toBe(reel[index - 1]);
      });
    });
    And('"<result>" appears shortly before the end', () => {
      expect(reel.slice(-8, -1)).toContain(String(vars.result));
    });
  });
});
