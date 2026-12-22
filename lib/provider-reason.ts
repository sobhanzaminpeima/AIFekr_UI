type Four = readonly [string, string, string, string];

/** Admin-only explanations of why an outside provider refused a call. */
const REASONS: [RegExp, Four][] = [
  [/INVALID_API_KEY/, ["کلید نامعتبر است؛ کلید تازه بسازید و در تنظیمات وارد کنید", "The key is invalid; create a new one and save it in settings", "Der Schlüssel ist ungültig; neuen Schlüssel speichern", "Anahtar geçersiz; yenisini kaydedin"]],
  [/QUOTA/, ["سهمیهٔ حساب تمام شده است؛ حساب را شارژ یا ارتقا دهید", "The account's quota is used up; top up or upgrade it", "Das Kontingent ist aufgebraucht; Konto aufladen", "Hesap kotası bitti; yükseltin"]],
  [/PERMISSION/, ["کلید دسترسی لازم را ندارد؛ مجوز Text to Speech و Read را برای کلید روشن کنید", "The key lacks a permission; turn on Text to Speech and Read for it", "Dem Schlüssel fehlt eine Berechtigung (Text to Speech, Read)", "Anahtarın izni eksik (Text to Speech, Read)"]],
  [/UNUSUAL_ACTIVITY/, ["ElevenLabs حساب را به دلیل فعالیت غیرعادی محدود کرده است", "ElevenLabs restricted the account for unusual activity", "ElevenLabs hat das Konto wegen ungewöhnlicher Aktivität eingeschränkt", "ElevenLabs olağandışı etkinlik nedeniyle hesabı kısıtladı"]],
  [/PAYMENT|SUBSCRIPTION/, ["اشتراک یا پرداخت حساب مشکل دارد", "The account has a subscription or payment problem", "Problem mit Abo oder Zahlung", "Abonelik veya ödeme sorunu var"]],
  [/NOT_CONFIGURED/, ["کلید تنظیم نشده است", "No key is configured", "Kein Schlüssel eingerichtet", "Anahtar ayarlı değil"]],
  [/HTTP_401/, ["سرویس درخواست را رد کرد: کلید، مجوز یا سهمیه را بررسی کنید", "The provider refused the request: check the key, its permissions and quota", "Anfrage abgelehnt: Schlüssel, Rechte und Kontingent prüfen", "İstek reddedildi: anahtar, izin ve kotayı kontrol edin"]],
  [/HTTP_403/, ["سرویس این اتصال را رد کرد: منطقه، IP یا مجوز را بررسی کنید", "The provider refused this connection: check region, IP and permissions", "Verbindung abgelehnt: Region, IP und Rechte prüfen", "Bağlantı reddedildi: bölge, IP ve izinleri kontrol edin"]],
  [/HTTP_429|CONCURRENT|BUSY/, ["تعداد درخواست‌ها بیش از حد مجاز حساب است", "Too many requests for this account", "Zu viele Anfragen für dieses Konto", "Bu hesap için çok fazla istek"]],
  [/HTTP_5\d\d/, ["خطای داخلی خود سرویس‌دهنده", "The provider had an internal error", "Interner Fehler beim Anbieter", "Sağlayıcıda dahili hata"]],
  [/UNREACHABLE|OUTCOME_UNKNOWN/, ["سرویس پاسخ نداد", "The provider did not answer", "Der Anbieter hat nicht geantwortet", "Sağlayıcı yanıt vermedi"]],
];
/** `i`: 0 fa, 1 en, 2 de, 3 tr. The code follows in brackets so it can be searched for. */
export function providerReason(code: string | null | undefined, i: number): string {
  if (!code) return "—";
  const hit = REASONS.find(([re]) => re.test(code))?.[1];
  return hit ? `${hit[i] ?? hit[1]} (${code})` : code;
}
