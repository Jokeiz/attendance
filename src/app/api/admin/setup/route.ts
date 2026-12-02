import { NextResponse } from "next/server";
import { claimOwnerPassword, createSession, sessionCookie } from "@/lib/auth";
import { databaseMissing } from "@/lib/db";

export const dynamic = "force-dynamic";

// First-run only: the first person to open /admin on a fresh install sets the owner password.
export async function POST(req: Request) {
  const base = new URL(req.url);
  const back = (q = "") => NextResponse.redirect(new URL(`/admin/login${q}`, base), 303);
  if (databaseMissing()) return back();

  const form = await req.formData();
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 8) return back("?e=short");
  if (password !== confirm) return back("?e=mismatch");

  if (!(await claimOwnerPassword(password))) return back("?e=exists");

  const s = await createSession();
  const res = NextResponse.redirect(new URL("/admin/settings?welcome=1", base), 303);
  res.cookies.set(sessionCookie(s.id, s.maxAge, base.protocol === "https:"));
  return res;
}
