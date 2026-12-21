import { expect, test } from "@playwright/test";
import { cleanModelName, groupModels } from "../lib/model-picker";

test("vendor and routing jargon never reaches the user", () => {
  expect(cleanModelName("Groq (GPT-OSS 20B, free tier)")).toBe("GPT-OSS 20B");
  expect(cleanModelName("OpenAI GPT (Direct)")).toBe("OpenAI GPT");
  expect(cleanModelName("DeepSeek Chat (Direct)")).toBe("DeepSeek Chat");
  expect(cleanModelName("OpenRouter (GPT-4o mini)")).toBe("GPT-4o mini");
  expect(cleanModelName("Claude Haiku 4.5")).toBe("Claude Haiku 4.5");
});
test("models are grouped by maker, unknown last", () => {
  const g = groupModels([{ name: "GPT-5", model: "gpt-5" }, { name: "Mystery", model: "x" }, { name: "Claude Haiku 4.5", model: "claude" }], "سایر");
  expect(g.map((x) => x.maker)).toEqual(["Anthropic", "OpenAI", "سایر"]);
});
