import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import {
  type ClaimDecision,
  type ClaimError,
  type ClaimState,
  canAttemptLogin,
  decideClaim,
  expiresAt,
  hasUniqueNames,
  isExpired,
  type LoginThrottle,
  type Result,
  registerFailedLogin,
  resetLogins,
} from "../src/index.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const START = Date.UTC(2026, 11, 1);

const feature = await loadFeature("features/rules.feature");

let names: readonly string[] = [];
let claimState: ClaimState = { ownerDeviceId: null, deviceParticipantId: null };
let claim: Result<ClaimDecision, ClaimError> | undefined;
let throttle: LoginThrottle = resetLogins;
let lastAttemptAt = START;
let createdAt = START;

const takeName = () => {
  claim = decideClaim("me", "p1")(claimState);
};

const recordFailures = (attempts: number, minutes: number) => {
  const times = Array.from(
    { length: attempts },
    (_, i) => START + Math.floor((i * minutes * MINUTE) / attempts),
  );
  throttle = times.reduce((state, at) => registerFailedLogin(at)(state), throttle);
  lastAttemptAt = times.at(-1) ?? START;
};

describeFeature(feature, ({ ScenarioOutline, Rule }) => {
  ScenarioOutline(
    "Names that differ only by accents or letter case are the same name",
    ({ Given, Then }, vars) => {
      Given('the names "<names>"', () => {
        names = String(vars.names)
          .split(",")
          .map((name) => name.trim());
      });
      Then("the names <result> unique", () => {
        expect(hasUniqueNames(names)).toBe(vars.result === "are");
      });
    },
  );

  Rule(
    "A name is claimed by one device, and a device holds one name per event",
    ({ RuleScenario }) => {
      RuleScenario("Taking a free name", ({ Given, When, Then }) => {
        Given("a free name and a device without a name in the event", () => {
          claimState = { ownerDeviceId: null, deviceParticipantId: null };
        });
        When("the device tries to take the name", takeName);
        Then("the device can take it", () => {
          expect(claim).toEqual({ ok: true, value: "claim" });
        });
      });

      RuleScenario("Taking my own name again is idempotent", ({ Given, When, Then }) => {
        Given("a name taken by the same device", () => {
          claimState = { ownerDeviceId: "me", deviceParticipantId: "p1" };
        });
        When("the device tries to take the name", takeName);
        Then("the name is already the device's", () => {
          expect(claim).toEqual({ ok: true, value: "already_mine" });
        });
      });

      RuleScenario("A name taken by another device cannot be picked", ({ Given, When, Then }) => {
        Given("a name taken by another device", () => {
          claimState = { ownerDeviceId: "other", deviceParticipantId: null };
        });
        When("the device tries to take the name", takeName);
        Then("it fails with {string}", (_, error: string) => {
          expect(claim).toEqual({ ok: false, error });
        });
      });

      RuleScenario("A device can only have one name per event", ({ Given, When, Then }) => {
        Given("a free name and a device that already has another name in the event", () => {
          claimState = { ownerDeviceId: null, deviceParticipantId: "p2" };
        });
        When("the device tries to take the name", takeName);
        Then("it fails with {string}", (_, error: string) => {
          expect(claim).toEqual({ ok: false, error });
        });
      });
    },
  );

  Rule("Five wrong passwords in an hour block the login", ({ RuleScenario }) => {
    RuleScenario("Five failed attempts block the login", ({ Given, When, Then, But }) => {
      Given("an event without failed attempts", () => {
        throttle = resetLogins;
      });
      When("{int} failed attempts are recorded within {int} minutes", (_, n: number, m: number) => {
        recordFailures(n, m);
      });
      Then("trying again is not allowed", () => {
        expect(canAttemptLogin(lastAttemptAt + MINUTE)(throttle)).toBe(false);
      });
      But("trying is allowed an hour after the first failure", () => {
        expect(canAttemptLogin(START + 60 * MINUTE)(throttle)).toBe(true);
      });
    });

    RuleScenario("Four failed attempts still allow trying", ({ Given, When, Then }) => {
      Given("an event without failed attempts", () => {
        throttle = resetLogins;
      });
      When("{int} failed attempts are recorded within {int} minutes", (_, n: number, m: number) => {
        recordFailures(n, m);
      });
      Then("trying is allowed", () => {
        expect(canAttemptLogin(lastAttemptAt + MINUTE)(throttle)).toBe(true);
      });
    });
  });

  Rule("An event expires 90 days after it is created", ({ RuleScenario }) => {
    RuleScenario("The event is valid at 89 days and expires at 90", ({ Given, Then, And }) => {
      Given("an event created today", () => {
        createdAt = START;
      });
      Then("it is still valid after {int} days", (_, days: number) => {
        expect(isExpired(createdAt + days * DAY)(expiresAt(createdAt))).toBe(false);
      });
      And("it expires after {int} days", (_, days: number) => {
        expect(isExpired(createdAt + days * DAY)(expiresAt(createdAt))).toBe(true);
      });
    });
  });
});
