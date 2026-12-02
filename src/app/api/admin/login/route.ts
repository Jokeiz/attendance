import { NextResponse } from "next/server";
import { checkOwnerPassword, createSession, ownerConfigured, sessionCookie } from "@/lib/auth";
import { databaseMissing } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const base = new URL(req.url);
  const back = (q = "") => NextResponse.redirect(new URL(`/admin/login${q}`, base), 303);
  if (databaseMissing()) return back();
  if (!(await ownerConfigured())) return back();

  const form = await req.formData();
  const password = String(form.get("password") ?? "");
  if (!(await checkOwnerPassword(password))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return back("?e=wrong");
  }
  const s = await createSession();
  const res = NextResponse.redirect(new URL("/admin", base), 303);
  res.cookies.set(sessionCookie(s.id, s.maxAge, base.protocol === "https:"));
  return res;
}
