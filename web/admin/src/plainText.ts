// UX7 (ADR-0063, principle 4): text from the generated contracts (the topic list's curriculum lines) can carry a
// plan code in brackets, such as "year 1 check format (S12)". The admin shows it without the code.

/** The text without any bracketed plan code ("(S12)", "(C11)", "(C6.3)") and the space before it. */
export function withoutPlanCodes(text: string): string {
  return text.replace(/\s*\((?:[A-Z]{1,2}\d{1,3}(?:\.\d+)*[a-z]?)(?:[,;] ?[A-Z]{1,2}\d{1,3}(?:\.\d+)*[a-z]?)*\)/gu, "").trim();
}
