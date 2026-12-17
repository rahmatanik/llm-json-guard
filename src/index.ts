import { parseLoose } from "./extract.ts";
import { validate, type Schema } from "./schema.ts";

export { extractJson, repairJson, parseLoose } from "./extract.ts";
export { validate, type Schema } from "./schema.ts";

export interface Message { role: "system" | "user" | "assistant"; content: string }

export interface GuardOptions {
  schema: Schema;
  /** Total model calls allowed (default 3). */
  maxAttempts?: number;
  onAttempt?: (info: { attempt: number; raw: string; errors: string[] }) => void;
}

export class GuardError extends Error {
  attempts: { raw: string; errors: string[] }[];
  constructor(attempts: { raw: string; errors: string[] }[]) {
    super(`Model did not return valid JSON after ${attempts.length} attempt(s): ${attempts.at(-1)?.errors.join("; ")}`);
    this.name = "GuardError";
    this.attempts = attempts;
  }
}

/** Parse + validate a single response. */
export function check<T = unknown>(raw: string, schema: Schema): { ok: true; value: T } | { ok: false; errors: string[] } {
  let value: unknown;
  try { value = parseLoose(raw); } catch (e) { return { ok: false, errors: [(e as Error).message] }; }
  const errors = validate(value, schema);
  return errors.length ? { ok: false, errors } : { ok: true, value: value as T };
}

/**
 * Call any chat model until it returns JSON matching `schema`.
 * Validation errors are fed back to the model so it can correct itself.
 */
export async function generateJson<T = unknown>(callModel: (messages: Message[]) => Promise<string>, messages: Message[], opts: GuardOptions): Promise<T> {
  const max = opts.maxAttempts ?? 3;
  const history: Message[] = [
    ...messages,
    { role: "user", content: `Respond with JSON only, matching this JSON Schema:\n${JSON.stringify(opts.schema)}` },
  ];
  const attempts: { raw: string; errors: string[] }[] = [];
  for (let attempt = 1; attempt <= max; attempt++) {
    const raw = await callModel(history);
    const result = check<T>(raw, opts.schema);
    opts.onAttempt?.({ attempt, raw, errors: result.ok ? [] : result.errors });
    if (result.ok) return result.value;
    attempts.push({ raw, errors: result.errors });
    history.push({ role: "assistant", content: raw });
    history.push({ role: "user", content: `That JSON is invalid:\n- ${result.errors.join("\n- ")}\nReturn the corrected JSON only.` });
  }
  throw new GuardError(attempts);
}
