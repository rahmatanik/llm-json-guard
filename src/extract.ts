/** Pull the first JSON object/array out of a model response (code fences, chatty preambles...). */
export function extractJson(text: string): string | null {
  const fence = /```(?:json|JSON)?\s*\n?([\s\S]*?)```/.exec(text);
  const source = fence ? fence[1] : text;
  const start = source.search(/[{[]/);
  if (start === -1) return null;
  const open = source[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open || ch === (open === "{" ? "[" : "{")) depth++;
    else if (ch === close || ch === (close === "}" ? "]" : "}")) {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return source.slice(start); // truncated output; let repair() try
}

/** Fix the most common LLM JSON mistakes without touching string contents. */
export function repairJson(input: string): string {
  let s = input.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  let out = "";
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      else if (ch === "\n") { out += "\\n"; continue; }
      out += ch;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    // strip // and /* */ comments
    if (ch === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (ch === "/" && s[i + 1] === "*") { i = s.indexOf("*/", i + 2); if (i === -1) break; i++; continue; }
    if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    if (ch === "}" || ch === "]") {
      out = out.replace(/,\s*$/, ""); // trailing comma
      stack.pop();
    }
    out += ch;
  }
  if (inStr) out += '"';
  out = out.replace(/,\s*$/, "");
  // unquoted keys: {foo: 1} -> {"foo": 1}
  out = out.replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3');
  // Python literals
  out = out.replace(/:\s*None\b/g, ": null").replace(/:\s*True\b/g, ": true").replace(/:\s*False\b/g, ": false");
  while (stack.length) out += stack.pop(); // close truncated structures
  return out;
}

export function parseLoose(text: string): unknown {
  const raw = extractJson(text);
  if (raw === null) throw new SyntaxError("No JSON found in model output");
  try { return JSON.parse(raw); } catch { return JSON.parse(repairJson(raw)); }
}
