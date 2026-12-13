// Hand-off from the V2 studio prompt bar to a studio's own form, without importing the form.
export type StudioKind = "image" | "voice" | "factory";
export const STUDIO_PROMPT_EVENT = "aifekr:studio-prompt";
export type StudioPromptDetail = { kind: StudioKind; text: string; handled: boolean };

/** Lets a studio form take text from the prompt bar; returns the cleanup for an effect. */
export function listenStudioPrompt(kind: StudioKind, take: (text: string) => void) {
  const on = (e: Event) => {
    const d = (e as CustomEvent<StudioPromptDetail>).detail;
    if (d.kind !== kind) return;
    d.handled = true;
    take(d.text);
  };
  window.addEventListener(STUDIO_PROMPT_EVENT, on);
  return () => window.removeEventListener(STUDIO_PROMPT_EVENT, on);
}
