# llm-json-guard

[![CI](https://github.com/rahmatanik/llm-json-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/llm-json-guard/actions/workflows/ci.yml) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/node-%3E%3D22.6-339933?logo=node.js&logoColor=white) ![Zero deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

LLMs are great at producing *almost* valid JSON. This library makes the "almost" go away — for any
provider (OpenAI, Anthropic Claude, Gemini, Groq, local models) and any framework.

1. **Extract** — finds the JSON inside code fences or chatty answers (string-aware bracket matching)
2. **Repair** — trailing commas, `//` comments, smart quotes, unquoted keys, `None/True/False`, raw newlines in strings, truncated output
3. **Validate** — practical JSON-Schema subset with precise error paths (`$.items[2].price: must be >= 0`)
4. **Self-correct** — `generateJson()` feeds validation errors back to the model and retries

## Usage

```ts
import { generateJson, type Schema } from "llm-json-guard";

const schema: Schema = {
  type: "object",
  required: ["intent", "confidence"],
  properties: {
    intent: { type: "string", enum: ["buy", "support", "spam"] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
};

const result = await generateJson<{ intent: string; confidence: number }>(
  async (messages) => {
    const r = await openai.chat.completions.create({ model: "gpt-4o-mini", messages });
    return r.choices[0].message.content ?? "";
  },
  [{ role: "user", content: `Classify this lead message: "${text}"` }],
  { schema, maxAttempts: 3 },
);
```

Just need the parsing? `parseLoose(text)` and `validate(value, schema)` are exported separately.

## Supported schema keywords

`type` (incl. unions), `properties`, `required`, `additionalProperties: false`, `items`, `enum`,
`minimum`, `maximum`, `minLength`, `maxLength`, `pattern`, `minItems`, `maxItems`.

## Development

```bash
npm install
npm test        # node:test, runs the TypeScript sources directly
npm run build   # compiles to dist/ with .d.ts files
```

## License

MIT © Rahmat Ullah
