export type AudioGate = "missing" | "free" | "paid";

export function examAudioGate(linkedQuestions: readonly { is_free: boolean }[]): AudioGate {
  if (linkedQuestions.length === 0) return "missing";
  return linkedQuestions.some((question) => question.is_free) ? "free" : "paid";
}

export function studyAudioGate(entry: { is_free: boolean; examples: unknown } | null, exampleIndex: number | null): AudioGate {
  if (!entry) return "missing";
  if (exampleIndex !== null && !(Array.isArray(entry.examples) && exampleIndex < entry.examples.length)) return "missing";
  return entry.is_free ? "free" : "paid";
}
