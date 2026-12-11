import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";

/** One row of a Gherkin data table, keyed by its header. */
export type Row = Readonly<Record<string, string>>;
export type Table = readonly Row[];

type Handler = (...args: never[]) => unknown;
interface Definition {
  readonly pattern: RegExp;
  readonly handler: Handler;
  readonly text: string;
}

const definitions: Definition[] = [];

const EXPRESSIONS: Readonly<Record<string, string>> = {
  "{string}": '"([^"]*)"',
  "{int}": "(-?\\d+)",
  "{word}": "(\\S+)",
  "{opt}": '("[^"]*"|no value|nothing about it)',
};

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const compile = (text: string): RegExp => {
  const source = text
    .split(/(\{string\}|\{int\}|\{word\}|\{opt\})/)
    .map((part) => EXPRESSIONS[part] ?? escapeRegex(part))
    .join("");
  return new RegExp(`^${source}$`);
};

/** Registers the implementation of a step. `{string}`, `{int}` and `{word}` become arguments. */
export const step = <A extends unknown[]>(
  text: string,
  handler: (...args: [...A, Table]) => unknown,
): void => {
  definitions.push({ pattern: compile(text), handler: handler as unknown as Handler, text });
};

/**
 * Registers a step whose first argument names a person. `{who}` matches any first name and the
 * literal "the organizer"; `{dev}` matches "Ana's device" and "the organizer's device".
 */
export const personStep = <A extends unknown[]>(
  text: string,
  handler: (...args: [...A, Table]) => unknown,
): void => {
  const tokens = text.match(/\{who\}|\{dev\}|\{string\}|\{int\}|\{word\}|\{opt\}/g) ?? [];
  const personTokens = tokens.filter((t) => t === "{who}" || t === "{dev}");
  let variants: readonly { text: string; fixed: readonly boolean[] }[] = [{ text, fixed: [] }];
  for (const token of personTokens) {
    const named = token === "{who}" ? "{word}" : "{word}'s device";
    const literal = token === "{who}" ? "the organizer" : "the organizer's device";
    variants = variants.flatMap((variant) => [
      { text: variant.text.replace(token, named), fixed: [...variant.fixed, false] },
      { text: variant.text.replace(token, literal), fixed: [...variant.fixed, true] },
    ]);
  }
  for (const variant of variants) {
    step(variant.text, (...args: unknown[]) => {
      const supplied = [...args];
      let personIndex = 0;
      const merged = tokens.map((token) =>
        token === "{who}" || token === "{dev}"
          ? variant.fixed[personIndex++]
            ? "organizer"
            : supplied.shift()
          : supplied.shift(),
      );
      return (handler as unknown as Handler)(...([...merged, ...supplied] as never[]));
    });
  }
};

const convert = (text: string): string => text.trim();

const run = async (text: string, table: Table): Promise<void> => {
  const matches = definitions
    .map((definition) => ({ definition, match: definition.pattern.exec(text) }))
    .filter((entry) => entry.match !== null);
  if (matches.length === 0) throw new Error(`No step definition for: ${text}`);
  if (matches.length > 1)
    throw new Error(`Ambiguous step: ${text}\n${matches.map((m) => m.definition.text).join("\n")}`);
  const [{ definition, match }] = matches as [(typeof matches)[number]];
  const kinds = definition.text.match(/\{string\}|\{int\}|\{word\}|\{opt\}/g) ?? [];
  const args = (match?.slice(1) ?? []).map((value, index) => {
    const kind = kinds[index];
    if (kind === "{int}") return Number(value);
    if (kind === "{opt}") return value.startsWith('"') ? value.slice(1, -1) : undefined;
    return convert(value);
  });
  await (definition.handler as (...a: unknown[]) => unknown)(...args, table);
};

interface StepLike {
  readonly type: string;
  readonly details: string;
  readonly dataTables: Table;
}

type Keyword = "Given" | "When" | "Then" | "And" | "But";
type Registrar = (text: string, fn: () => unknown) => void;
type Registrars = Readonly<Record<Keyword, Registrar>>;
interface StepSource {
  readonly steps: readonly StepLike[];
}

const substitute = (text: string, variables: Readonly<Record<string, unknown>>): string =>
  text.replace(/<([^>]+)>/g, (whole, key: string) =>
    key in variables ? String(variables[key]) : whole,
  );

const bind = (
  registrars: Registrars,
  source: StepSource,
  variables: Readonly<Record<string, unknown>> = {},
): void => {
  for (const template of source.steps) {
    registrars[template.type as Keyword](template.details, () =>
      run(substitute(template.details, variables), template.dataTables),
    );
  }
};

interface ParentLike {
  readonly background: StepSource | null;
  readonly scenarii: readonly (StepSource & { readonly description: string; examples?: unknown })[];
  readonly rules?: readonly ParentLike[];
}

/**
 * Runs a feature file against the registered steps: plain scenarios, outlines and rules are all
 * bound by title, so a spec only has to name the feature and the hook that resets the world.
 */
export const runFeature = async (path: string, reset: () => Promise<void>): Promise<void> => {
  const feature = (await loadFeature(path)) as unknown as ParentLike & {
    readonly rules: readonly (ParentLike & {
      readonly name: string;
      readonly description?: string;
    })[];
  };
  const isOutline = (scenario: object): boolean =>
    "examples" in scenario &&
    Array.isArray((scenario as { examples: unknown[] }).examples) &&
    (scenario as { examples: unknown[] }).examples.length > 0;

  describeFeature(
    feature as never,
    ((api: Record<string, unknown>) => {
      const hooks = api as {
        Background: (fn: (steps: Registrars) => void) => void;
        Scenario: (title: string, fn: (steps: Registrars) => void) => void;
        ScenarioOutline: (
          title: string,
          fn: (steps: Registrars, variables: Record<string, unknown>) => void,
        ) => void;
        Rule: (title: string, fn: (rule: Record<string, unknown>) => void) => void;
        AfterEachScenario: (fn: () => Promise<void>) => void;
      };
      hooks.AfterEachScenario(reset);
      if (feature.background)
        hooks.Background((steps) => bind(steps, feature.background as StepSource));
      for (const scenario of feature.scenarii) {
        if (isOutline(scenario))
          hooks.ScenarioOutline(scenario.description, (steps, variables) =>
            bind(steps, scenario, variables),
          );
        else hooks.Scenario(scenario.description, (steps) => bind(steps, scenario));
      }
      for (const rule of feature.rules) {
        hooks.Rule(rule.name, (ruleApi) => {
          const inner = ruleApi as {
            RuleBackground: (fn: (steps: Registrars) => void) => void;
            RuleScenario: (title: string, fn: (steps: Registrars) => void) => void;
            RuleScenarioOutline: (
              title: string,
              fn: (steps: Registrars, variables: Record<string, unknown>) => void,
            ) => void;
          };
          if (rule.background)
            inner.RuleBackground((steps) => bind(steps, rule.background as StepSource));
          for (const scenario of rule.scenarii) {
            if (isOutline(scenario))
              inner.RuleScenarioOutline(scenario.description, (steps, variables) =>
                bind(steps, scenario, variables),
              );
            else inner.RuleScenario(scenario.description, (steps) => bind(steps, scenario));
          }
        });
      }
    }) as never,
  );
};
