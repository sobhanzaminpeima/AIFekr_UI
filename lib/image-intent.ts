/**
 * True when a plain chat message asks for a picture to be made ("یه عکس از ... بساز", "draw a cat"),
 * so the chat can make it in place instead of sending the user to the image studio.
 * Questions about images ("چطور عکس بسازم؟", "how do I make a logo in Figma") stay in chat.
 */
const FA_NOUN = /(عکس|تصویر|نقاشی|لوگو|لوگوی|پوستر|بنر|طرح|تامبنیل|کاور|آواتار|استیکر|ایلاستریشن)/;
const FA_VERB = /(بساز|بسازی|بسازید|درست\s*کن|درست\s*کنی|درست\s*کنید|بکش|بکشی|طراحی\s*کن|طراحی\s*کنی|تولید\s*کن|تولید\s*کنی|ایجاد\s*کن|می\s*‌?\s*خوام|میخوام|میخواهم|می‌خواهم|خلق\s*کن)/;
const FA_QUESTION = /(چطور|چگونه|چجوری|چه\s*جوری|آموزش|یاد\s*بده|چرا|کدوم\s*ابزار|چه\s*برنامه)/;
const EN = /\b(generate|create|make|draw|design|paint|render|produce)\b[^.?!\n]{0,60}\b(image|images|picture|pic|photo|logo|poster|banner|illustration|thumbnail|avatar|sticker|drawing|painting|artwork)\b/i;
const EN_SHORT = /^\s*(draw|paint|sketch|illustrate)\b/i;
const EN_QUESTION = /\b(how (do|can|to|would)|tutorial|which (tool|app)|why|explain|in (photoshop|figma|canva|illustrator))\b/i;

export function isImageRequest(text: string): boolean {
  const t = text.trim();
  if (t.length < 4 || t.length > 1500) return false;
  if (FA_NOUN.test(t) && FA_VERB.test(t) && !FA_QUESTION.test(t)) return true;
  if ((EN.test(t) || EN_SHORT.test(t)) && !EN_QUESTION.test(t)) return true;
  return false;
}
