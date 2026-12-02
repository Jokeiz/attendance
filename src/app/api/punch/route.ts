import { NextResponse } from "next/server";
import { DatabaseMissingError } from "@/lib/db";
import { PunchError, recordPunch } from "@/lib/punch";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await recordPunch({
      token: String(body.token ?? ""),
      lat: Number(body.lat),
      lng: Number(body.lng),
      accuracy: Number(body.accuracy),
      photo: body.photo,
      deviceId: String(body.deviceId ?? ""),
    });
    return NextResponse.json(result);
  } catch (e) {
    const msg =
      e instanceof PunchError
        ? e.message
        : e instanceof DatabaseMissingError
          ? "Attendance isn't set up yet. Please tell the owner."
          : "Something went wrong. Try again.";
    if (!(e instanceof PunchError) && !(e instanceof DatabaseMissingError)) console.error(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
