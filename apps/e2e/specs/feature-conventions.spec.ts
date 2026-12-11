import { access, readdir } from "node:fs/promises";
import { loadFeature } from "@amiceli/vitest-cucumber";
import { describe, expect, test } from "vitest";

/**
 * Guards the conventions every feature file must follow: it parses with Gherkin, every scenario
 * traces back to the PRD, runs on exactly one layer and has a Vitest spec that implements it
 * (unless the whole feature is still `@wip`).
 */
const root = new URL("../../../", import.meta.url);
const FEATURE_DIRS = [
  "apps/e2e/features",
  "apps/api/features",
  "packages/core/features",
  "packages/contract/features",
] as const;

interface FeatureFile {
  readonly label: string;
  readonly path: string;
  readonly spec: string;
}

const featureFiles: readonly FeatureFile[] = (
  await Promise.all(
    FEATURE_DIRS.map(async (dir) => {
      const base = new URL(`${dir}/`, root);
      const names = (await readdir(base)).filter((f) => f.endsWith(".feature")).toSorted();
      return names.map((name) => ({
        label: `${dir}/${name}`,
        path: new URL(name, base).pathname,
        spec: dir.startsWith("apps/e2e")
          ? new URL(
              `specs/e2e/${name.replace(/\.feature$/, ".spec.ts")}`,
              new URL("apps/e2e/", root),
            ).pathname
          : new URL(name.replace(/\.feature$/, ".spec.ts"), base).pathname,
      }));
    }),
  )
).flat();

const REQUIREMENT = /^(RF-\d+|privacy|a11y|retention|assumption|cost)$/;
const LAYERS = ["ui", "api", "domain"] as const;

interface ScenarioInfo {
  readonly title: string;
  readonly tags: ReadonlySet<string>;
}

const scenariosOf = async (path: string): Promise<readonly ScenarioInfo[]> => {
  const feature = await loadFeature(path);
  const parents = [feature, ...feature.rules];
  return parents.flatMap((parent) =>
    parent.scenarii.map((scenario) => ({
      title: scenario.description,
      tags: new Set([
        ...feature.tags,
        ...(parent === feature ? [] : parent.tags),
        ...scenario.tags,
      ]),
    })),
  );
};

test("there are feature files", () => {
  expect(featureFiles.length).toBeGreaterThan(0);
});

describe.each(featureFiles)("$label", async ({ path, spec }) => {
  const scenarios = await scenariosOf(path);
  const featureTags = (await loadFeature(path)).tags;

  test.skipIf(featureTags.has("wip"))("has a spec that implements it", async () => {
    await expect(access(spec)).resolves.toBeUndefined();
  });

  test("has scenarios with unique titles", () => {
    const titles = scenarios.map((s) => s.title);
    expect(titles.length).toBeGreaterThan(0);
    expect(new Set(titles).size).toBe(titles.length);
  });

  test.each(scenarios)("$title traces to a requirement", ({ tags }) => {
    expect([...tags].some((tag) => REQUIREMENT.test(tag))).toBe(true);
  });

  test.each(scenarios)("$title runs on exactly one layer (@ui, @api or @domain)", ({ tags }) => {
    expect(LAYERS.filter((layer) => tags.has(layer))).toHaveLength(1);
  });
});
