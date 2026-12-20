import { cookies } from "next/headers";
import Link from "@/components/site-link";

/** Signed-in visitors go back to their workspace; everyone else to the home page. */
export default async function NotFound() {
  const signedIn = !!(await cookies()).get("token")?.value;
  return (
    <main className="error-page">
      <span>404</span>
      <h1>این فکر هنوز به جایی نرسیده!</h1>
      <p>{signedIn ? "این صفحه پیدا نشد. از میز کارت ادامه بده." : "این صفحه پیدا نشد. از صفحهٔ اول شروع کنیم؟"}</p>
      <Link className="btn primary" href={signedIn ? "/home" : "/"}>
        {signedIn ? "بازگشت به میز کار" : "رفتن به صفحهٔ اول"}
      </Link>
      {signedIn && <Link className="btn" href="/voice">ساخت سریع صدا</Link>}
    </main>
  );
}
