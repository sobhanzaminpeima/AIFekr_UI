// Chat model picker: plain names grouped by maker, no vendor or routing jargon.

const JARGON = /\b(direct|free tier|coarena|openrouter|groq|via [\w.-]+)\b/gi;

/** "Groq (GPT-OSS 20B, free tier)" -> "GPT-OSS 20B"; "OpenAI GPT (Direct)" -> "OpenAI GPT". */
export function cleanModelName(name: string): string {
  const inner = name.match(/^[^(]+\(([^)]+)\)\s*$/);
  const base = inner && inner[1].replace(JARGON, "").replace(/[,\s]+$/, "").trim() ? inner[1] : name.replace(/\([^)]*\)/g, "");
  return base.replace(JARGON, "").replace(/\s*[,·-]\s*$/, "").replace(/\s{2,}/g, " ").replace(/^[,\s]+|[,\s]+$/g, "").trim() || name;
}

const MAKERS: [RegExp, string][] = [
  [/claude|anthropic/i, "Anthropic"], [/gpt|openai|o\d-/i, "OpenAI"], [/gemini|google/i, "Google"],
  [/deepseek/i, "DeepSeek"], [/llama|meta/i, "Meta"], [/command|cohere/i, "Cohere"], [/mistral/i, "Mistral"], [/qwen/i, "Qwen"],
];
export function modelMaker(name: string, model = ""): string {
  return MAKERS.find(([re]) => re.test(`${name} ${model}`))?.[1] ?? "";
}

/** Models grouped by maker (unknown makers last, under `other`), names cleaned. */
export function groupModels<T extends { name: string; model: string }>(list: T[], other: string): { maker: string; items: (T & { label: string })[] }[] {
  const groups = new Map<string, (T & { label: string })[]>();
  for (const p of list) {
    const maker = modelMaker(p.name, p.model) || other;
    groups.set(maker, [...(groups.get(maker) ?? []), { ...p, label: cleanModelName(p.name) }]);
  }
  return [...groups].sort(([a], [b]) => (a === other ? 1 : b === other ? -1 : a.localeCompare(b))).map(([maker, items]) => ({ maker, items }));
}
