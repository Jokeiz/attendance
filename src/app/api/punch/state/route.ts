import { NextResponse, type NextRequest } from "next/server";
import { DatabaseMissingError } from "@/lib/db";
import { PunchError, punchState } from "@/lib/punch";

export const dynamic = "force-dynamic";

/** Remembers a staff member's personal link on their phone, so the shared group link (/punch) knows who they are. */
const PHONE_COOKIE = "att_pt";

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const secure = req.nextUrl.protocol === "https:";
  try {
    const state = await punchState(t);
    const res = NextResponse.json(state);
    if (state.personal) {
      res.cookies.set({ name: PHONE_COOKIE, value: t, httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 400 * 24 * 3600 });
    }
    return res;
  } catch (e) {
    const msg =
      e instanceof PunchError
        ? e.message
        : e instanceof DatabaseMissingError
          ? "Attendance isn't set up yet. Please tell the owner."
          : "Something went wrong. Try again.";
    if (!(e instanceof PunchError) && !(e instanceof DatabaseMissingError)) console.error(e);
    const res = NextResponse.json({ error: msg }, { status: 400 });
    // an old personal link that was replaced: forget it on this phone
    if (e instanceof PunchError && req.cookies.get(PHONE_COOKIE)?.value === t) res.cookies.delete(PHONE_COOKIE);
    return res;
  }
}
