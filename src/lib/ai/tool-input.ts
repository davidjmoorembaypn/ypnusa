/**
 * Checks a tool call's arguments against the tool's own JSON schema (the `inputSchema` every
 * AiToolDefinition already declares) before the tool runs. The model is shown that schema, but
 * nothing made it follow it: a missing ZIP code or a made-up plan name reached the tool as-is.
 *
 * Covers what the tool schemas in this app use: object properties, required, type, enum, numeric
 * minimum and maximum, string maxLength and pattern, array items. A number sent as a numeric
 * string ("3") is accepted and converted, and so is a number where text is expected (a ZIP code
 * sent as 93291), since several providers do both; nothing else is guessed. Properties the schema does not name are refused only when the schema says
 * additionalProperties: false.
 */
import type { AiToolDefinition } from "./provider";

type Schema = Record<string, unknown>;

export interface ToolInputCheck {
  ok: boolean;
  /** The arguments to run the tool with: numeric strings converted. Only meaningful when ok. */
  input: Record<string, unknown>;
  /** Short, fixable sentences for the model. Empty when ok. */
  problems: string[];
}

const MAX_PROBLEMS = 8;

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function matchesType(value: unknown, wanted: string): boolean {
  const actual = typeOf(value);
  return actual === wanted || (wanted === "number" && actual === "integer");
}

function checkValue(value: unknown, schema: Schema, path: string, problems: string[]): unknown {
  const wanted = Array.isArray(schema.type) ? (schema.type as string[]) : typeof schema.type === "string" ? [schema.type] : [];
  let current = value;
  if (wanted.length > 0 && !wanted.some((type) => matchesType(current, type))) {
    const numeric = typeof current === "string" && current.trim() !== "" && Number.isFinite(Number(current));
    if (numeric && wanted.some((type) => type === "number" || type === "integer")) {
      const converted = Number(current);
      if (wanted.includes("number") || Number.isInteger(converted)) current = converted;
    }
    // The reverse slip: a ZIP code or an id sent as a bare number where text is expected.
    if (typeof current === "number" && Number.isFinite(current) && wanted.includes("string")) current = String(current);
    if (!wanted.some((type) => matchesType(current, type))) {
      problems.push(`${path}: expected ${wanted.join(" or ")}, got ${typeOf(value)}.`);
      return value;
    }
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(current)) {
    problems.push(`${path}: must be one of ${schema.enum.map((option) => JSON.stringify(option)).join(", ")}.`);
  }
  if (typeof current === "number") {
    if (typeof schema.minimum === "number" && current < schema.minimum) problems.push(`${path}: must be at least ${schema.minimum}.`);
    if (typeof schema.maximum === "number" && current > schema.maximum) problems.push(`${path}: must be at most ${schema.maximum}.`);
  }
  if (typeof current === "string") {
    if (typeof schema.maxLength === "number" && current.length > schema.maxLength) problems.push(`${path}: must be at most ${schema.maxLength} characters.`);
    if (typeof schema.minLength === "number" && current.length < schema.minLength) problems.push(`${path}: must be at least ${schema.minLength} characters.`);
    if (typeof schema.pattern === "string") {
      let pattern: RegExp | null = null;
      try {
        pattern = new RegExp(schema.pattern);
      } catch {
        pattern = null;
      }
      if (pattern && !pattern.test(current)) problems.push(`${path}: is not in the expected format.`);
    }
  }
  if (Array.isArray(current) && schema.items && typeof schema.items === "object") {
    if (typeof schema.maxItems === "number" && current.length > schema.maxItems) problems.push(`${path}: at most ${schema.maxItems} items.`);
    return current.map((item, index) => checkValue(item, schema.items as Schema, `${path}[${index}]`, problems));
  }
  if (typeOf(current) === "object" && (schema.properties || schema.required)) {
    return checkObject(current as Record<string, unknown>, schema, `${path}.`, problems);
  }
  return current;
}

function checkObject(input: Record<string, unknown>, schema: Schema, prefix: string, problems: string[]): Record<string, unknown> {
  const properties = (schema.properties && typeof schema.properties === "object" ? schema.properties : {}) as Record<string, Schema>;
  const output: Record<string, unknown> = { ...input };
  for (const name of Array.isArray(schema.required) ? (schema.required as string[]) : []) {
    const value = input[name];
    if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) problems.push(`${prefix}${name}: is required.`);
  }
  for (const [name, value] of Object.entries(input)) {
    const property = properties[name];
    if (!property) {
      if (schema.additionalProperties === false) problems.push(`${prefix}${name}: is not an argument of this tool.`);
      continue;
    }
    // An optional argument sent as null means "not given": drop it instead of failing its type.
    if (value === null || value === undefined) {
      delete output[name];
      continue;
    }
    output[name] = checkValue(value, property, `${prefix}${name}`, problems);
  }
  return output;
}

export function checkToolInput(tool: Pick<AiToolDefinition, "inputSchema">, input: unknown): ToolInputCheck {
  if (typeOf(input) !== "object") return { ok: false, input: {}, problems: ["The arguments must be a JSON object."] };
  const problems: string[] = [];
  const checked = checkObject(input as Record<string, unknown>, tool.inputSchema as Schema, "", problems);
  return { ok: problems.length === 0, input: checked, problems: problems.slice(0, MAX_PROBLEMS) };
}
