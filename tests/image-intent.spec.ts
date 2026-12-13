import { expect, test } from "@playwright/test";
import { isImageRequest } from "../lib/image-intent";

test("image requests are recognised in Persian and English", () => {
  for (const t of ["یه عکس از یه گربه روی ماه برام بساز", "برام یه لوگو برای کافه درست کن", "تصویر یک ویلای ساحلی در غروب می‌خوام", "draw a cat wearing sunglasses", "Create an image of a red car in the rain", "make me a poster for my bakery"])
    expect(isImageRequest(t), t).toBe(true);
});
test("ordinary chat and questions about images stay in chat", () => {
  for (const t of ["سلام خوبی؟", "چطور با فتوشاپ عکس بسازم؟", "عکس‌های پست قبلی رو تحلیل کن", "how do I make a logo in Figma", "write a caption for my photo", "یک متن برای پست اینستاگرام بنویس"])
    expect(isImageRequest(t), t).toBe(false);
});
