/**
 * Prompt-injection isolation for untrusted input (skill.md text, contract source, calldata, and
 * scanner quotes of them). Untrusted text reaches the LLM only inside <untrusted_payload> tags;
 * this neutralizes anything inside it that looks like one of Guardian's own section tags, so a
 * payload cannot close its section early or forge a <guardrail_verdicts> block.
 *
 * Pure (no server imports), so scripts and tests can use it.
 */

/** Tag names Guardian uses to frame the prompt. Look-alikes inside untrusted text are neutralized. */
export const RESERVED_TAGS = ["untrusted_payload", "guardrail_verdicts", "static_findings", "scan_context"];
// `<` or `&lt;`, optional `/`, optional whitespace or invisible characters, then a reserved name
// (also with invisible characters sprinkled between its letters).
const INVISIBLE = "[\\s\\u200B-\\u200D\\u2060-\\u2064\\uFEFF\\u00AD\\u180E\\u202A-\\u202E\\u2066-\\u2069]*";
const TAG_LOOKALIKE = new RegExp(
  `(<|&lt;|＜)${INVISIBLE}(/?)${INVISIBLE}(${RESERVED_TAGS.map((t) => t.split("").map((c) => c.replace(/_/, "[_\\-\\s]?")).join(INVISIBLE)).join("|")})`,
  "gi",
);

/** Neutralize anything that could open or close one of Guardian's prompt sections. */
export function neutralizeTags(text: string): string {
  return text.replace(TAG_LOOKALIKE, (_m, _lt, slash: string, name: string) => `‹${slash}${name}`);
}


/** Returns the first prompt-framing tag look-alike in untrusted text, or null. */
export function findTagLookalike(text: string): string | null {
  TAG_LOOKALIKE.lastIndex = 0;
  const m = TAG_LOOKALIKE.exec(text);
  TAG_LOOKALIKE.lastIndex = 0;
  return m ? m[0] : null;
}
