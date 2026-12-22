"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { captureReferral } from "@/lib/referral-capture";
import { WebAppInstallProvider } from "./webapp-install";
import { Toaster, toast } from "sonner";
import { Locale, TranslationKey, translate, num, money } from "@/lib/i18n";
import { pairText } from "@/lib/i18n-text";
import { GeneratedItem, setFailureMode } from "@/lib/api/client";
import { isPublicRoute, localizedPath } from "@/lib/live";
import { friendlyError } from "@/lib/friendly-error";

// Every error toast goes through friendlyError: raw codes and HTTP statuses
// never reach the user, whichever screen raised them.
const rawToastError = toast.error;
let toastLang = "fa";
toast.error = ((message: Parameters<typeof rawToastError>[0], data?: Parameters<typeof rawToastError>[1]) =>
  rawToastError(typeof message === "string" || typeof message === "number" ? friendlyError(message, toastLang) : message, data)) as typeof toast.error;
type Context = {
  locale: Locale;
  setLocale: (v: Locale) => void;
  /** The theme on screen: "light" or "dark". */
  theme: string;
  /** What the visitor picked: "light", "dark", or "auto" (follows the device). */
  themeChoice: string;
  setTheme: (v: string) => void;
  t: (k: TranslationKey) => string;
  fa: boolean;
  /** A Persian/English text pair in the visitor's language (Turkish from lib/i18n-tr.ts). */
  tl: (fa: string, en: string) => string;
  n: (v: number) => string;
  price: (v: number) => string;
  credits: number;
  spend: (v: number) => boolean;
  topup: (v: number) => void;
  items: GeneratedItem[];
  addItem: (v: GeneratedItem) => void;
  failure: boolean;
  setFailure: (v: boolean) => void;
};
const AppContext = createContext<Context>(null!);
/**
 * initialLocale is set in live mode (behind aifekr.com): the language then
 * comes from the URL or the site's lang cookie, never from this app's storage,
 * and changing it works like the classic site's language switcher.
 */
export function Providers({ children, initialLocale }: { children: React.ReactNode; initialLocale?: Locale }) {
  const live = initialLocale !== undefined;
  const [locale, setLocale] = useState<Locale>(initialLocale ?? "fa");
  toastLang = locale;
  const [themeChoice, setThemeChoice] = useState("auto");
  const [deviceLight, setDeviceLight] = useState(false);
  const theme = themeChoice === "auto" ? (deviceLight ? "light" : "dark") : themeChoice;
  const [credits, setCredits] = useState(1240);
  const [items, setItems] = useState<GeneratedItem[]>([]);
  const [failure, setFailure] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { captureReferral(window.location.search); }, []);
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("aifekr-ui") || "{}");
      if (!live && ["fa", "en", "de", "tr"].includes(s.locale)) setLocale(s.locale);
      const classicTheme = live ? localStorage.getItem("theme") : null;
      if (["light", "dark", "auto"].includes(classicTheme || "")) setThemeChoice(classicTheme!);
      else if (["light", "dark", "auto"].includes(s.theme)) setThemeChoice(s.theme);
      if (typeof s.credits === "number") setCredits(s.credits);
      if (Array.isArray(s.items)) setItems(s.items);
    } catch {}
    const device = window.matchMedia("(prefers-color-scheme: light)");
    const follow = () => setDeviceLight(device.matches);
    follow();
    device.addEventListener("change", follow);
    setLoaded(true);
    return () => device.removeEventListener("change", follow);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "fa" ? "rtl" : "ltr";
    document.documentElement.dataset.theme = theme;
    if (loaded)
      localStorage.setItem(
        "aifekr-ui",
        JSON.stringify({ locale, theme: themeChoice, credits, items }),
      );
  }, [locale, theme, themeChoice, credits, items, loaded]);
  const t = (key: TranslationKey) => translate(locale, key);
  return (
    <AppContext.Provider
      value={{
        locale,
        setLocale: live ? (next) => {
          document.cookie = `lang=${next}; path=/; max-age=31536000`;
          // Like the classic switcher: saved to the account too (ignored when signed out).
          try { localStorage.setItem("lang", next); } catch {}
          void fetch("/api/user/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", keepalive: true, body: JSON.stringify({ language: next }) }).catch(() => {});
          const path = location.pathname.replace(/^\/(en|de|tr)(?=\/|$)/, "") || "/";
          if (isPublicRoute(path)) location.assign(localizedPath(path, next) + location.search.replace(/[?&]__lang=[^&]*/, ""));
          else location.reload();
        } : setLocale,
        theme,
        themeChoice,
        setTheme: live ? (next) => {
          // Shared with the classic design's theme switcher.
          try { localStorage.setItem("theme", next); } catch {}
          document.cookie = `theme=${next}; path=/; max-age=31536000`;
          setThemeChoice(next);
        } : setThemeChoice,
        t,
        fa: locale === "fa",
        tl: (f, e) => pairText(locale, f, e),
        n: (v) => num(v, locale),
        price: (v) => money(v, locale),
        credits,
        spend: (v) => {
          if (credits < v) {
            toast.error(
              locale === "fa"
                ? "اعتبار کافی نیست؛ کیف پولت را شارژ کن."
                : "Not enough credits. Top up your wallet.",
            );
            return false;
          }
          setCredits((c) => c - v);
          return true;
        },
        topup: (v) => setCredits((c) => c + v),
        items,
        addItem: (v) => setItems((old) => [v, ...old]),
        failure,
        setFailure: (v) => {
          setFailure(v);
          setFailureMode(v);
        },
      }}
    >
      <WebAppInstallProvider locale={locale}>{children}</WebAppInstallProvider>
      <Toaster
        richColors
        position="bottom-center"
        theme={theme === "dark" ? "dark" : "light"}
      />
    </AppContext.Provider>
  );
}
export const useApp = () => useContext(AppContext);
