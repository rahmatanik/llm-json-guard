import { test } from "node:test";
import assert from "node:assert/strict";
import { extractJson, repairJson, parseLoose, validate, generateJson, GuardError, type Schema } from "../src/index.ts";

test("extracts from fences and prose", () => {
  assert.equal(extractJson('Sure! Here you go:\n```json\n{"a": [1, {"b": "}"}]}\n```\nAnything else?'), '{"a": [1, {"b": "}"}]}');
  assert.equal(extractJson("Result: [1,2,3] done"), "[1,2,3]");
  assert.equal(extractJson("no json here"), null);
});

test("repairs common mistakes", () => {
  assert.deepEqual(JSON.parse(repairJson("{name: \u201CAnn\u201D, tags: null,}")), { name: "Ann", tags: null });
  assert.deepEqual(parseLoose('{"a": 1, "b": [1, 2,], // note\n "c": None}'), { a: 1, b: [1, 2], c: null });
  assert.deepEqual(parseLoose('{"items": [{"id": 1}, {"id": 2'), { items: [{ id: 1 }, { id: 2 }] });
  assert.deepEqual(parseLoose('{"text": "line1\nline2"}'), { text: "line1\nline2" });
});

const schema: Schema = {
  type: "object",
  required: ["sentiment", "score", "keywords"],
  additionalProperties: false,
  properties: {
    sentiment: { type: "string", enum: ["positive", "neutral", "negative"] },
    score: { type: "number", minimum: 0, maximum: 1 },
    keywords: { type: "array", items: { type: "string", minLength: 2 }, maxItems: 3 },
  },
};

test("validates with paths", () => {
  const errs = validate({ sentiment: "happy", score: 2, keywords: ["a", "ok"], extra: 1 }, schema);
  assert.deepEqual(errs, [
    '$.sentiment: must be one of "positive", "neutral", "negative"',
    "$.score: must be <= 1",
    "$.keywords[0]: shorter than 2",
    "$.extra: is not allowed",
  ]);
});

test("self-corrects with feedback", async () => {
  const replies = ['{"sentiment": "happy", "score": 0.9, "keywords": ["fast"]}', '```json\n{"sentiment": "positive", "score": 0.9, "keywords": ["fast"]}\n```'];
  let seenFeedback = "";
  const out = await generateJson<{ sentiment: string }>(async (msgs) => {
    seenFeedback = msgs.at(-1)!.content;
    return replies.shift()!;
  }, [{ role: "user", content: "Classify: shipping was fast" }], { schema });
  assert.equal(out.sentiment, "positive");
  assert.match(seenFeedback, /must be one of/);
});

test("gives up with GuardError", async () => {
  await assert.rejects(generateJson(async () => "nope", [], { schema, maxAttempts: 2 }), (e: unknown) => e instanceof GuardError && e.attempts.length === 2);
});
