/**
 * Helpers for parsing JSON emitted by an LLM.
 *
 * Models routinely return JSON that is *almost* valid:
 *   - wrapped in ```json fences or surrounded by prose
 *   - truncated because the output-token limit was hit
 *   - containing raw newlines / tabs inside string values
 *   - carrying a trailing comma
 *
 * `parseAiJsonArray` recovers every complete element it can instead of
 * throwing, so a single malformed or cut-off entry never discards the batch.
 */

/** Strip markdown fences and anything before the outermost `[`. */
function stripToArray(raw: string): string {
  let s = (raw || '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('[');
  if (start === -1) throw new Error('No JSON array found in AI response');
  return s.slice(start);
}

/** Escape raw control characters inside string literals and drop trailing commas. */
function sanitizeJsonFragment(frag: string): string {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < frag.length; i++) {
    const c = frag[i];
    if (inStr) {
      if (esc) { out += c; esc = false; continue; }
      if (c === '\\') { out += c; esc = true; continue; }
      if (c === '"') { out += c; inStr = false; continue; }
      const code = c.charCodeAt(0);
      if (code < 0x20) {
        out += c === '\n' ? '\\n'
             : c === '\r' ? '\\r'
             : c === '\t' ? '\\t'
             : '\\u' + code.toString(16).padStart(4, '0');
        continue;
      }
      out += c;
      continue;
    }
    if (c === '"') { out += c; inStr = true; continue; }
    // Drop a trailing comma that precedes a closing bracket
    if (c === ',') {
      let j = i + 1;
      while (j < frag.length && /\s/.test(frag[j])) j++;
      if (frag[j] === '}' || frag[j] === ']') continue;
    }
    out += c;
  }
  return out;
}

/** Collect every balanced `{ ... }` object found at the top level of the array. */
function extractBalancedObjects(arrText: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let start = -1;
  for (let i = 0; i < arrText.length; i++) {
    const c = arrText[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}') {
      if (depth > 0) {
        depth--;
        if (depth === 0 && start !== -1) {
          out.push(arrText.slice(start, i + 1));
          start = -1;
        }
      }
    }
  }
  return out;
}

/**
 * Parse a JSON array from LLM output, tolerating truncation and minor syntax
 * issues. Throws only when nothing parseable can be recovered.
 */
export function parseAiJsonArray<T = any>(raw: string): T[] {
  const arr = stripToArray(raw);

  // Fast path — perfectly valid JSON
  try {
    const parsed = JSON.parse(arr);
    if (Array.isArray(parsed)) return parsed as T[];
  } catch {
    /* fall through to salvage */
  }

  // Salvage every complete object we can, skipping unrecoverable ones
  const items: T[] = [];
  for (const frag of extractBalancedObjects(arr)) {
    try {
      items.push(JSON.parse(frag) as T);
    } catch {
      try {
        items.push(JSON.parse(sanitizeJsonFragment(frag)) as T);
      } catch {
        /* skip this entry */
      }
    }
  }

  if (items.length === 0) {
    throw new Error('AI response contained no complete JSON entries');
  }
  return items;
}
