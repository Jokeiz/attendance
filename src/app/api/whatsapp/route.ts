import { NextResponse } from "next/server";
import { getEmployeeByPhone } from "@/lib/data";
import { createOneTimeLink, nextAction } from "@/lib/punch";
import { extractMessages, sendWhatsAppText, signatureOk, waConfigured } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Meta calls this once when you save the webhook URL.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

// Staff send any message ("in", "out", "hi"…) -> they get a one-time punch link back.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"))) {
    return new Response("Bad signature", { status: 401 });
  }
  if (!waConfigured()) return NextResponse.json({ ok: true });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const appUrl = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");

  for (const m of extractMessages(payload)) {
    try {
      const emp = await getEmployeeByPhone(m.from);
      if (!emp) {
        await sendWhatsAppText(m.from, "This number isn't registered for attendance. Please contact the owner.");
        continue;
      }
      const token = await createOneTimeLink(emp.id, m.id);
      if (!token) continue; // duplicate delivery of the same message
      const action = (await nextAction(emp.id)) === "in" ? "IN" : "OUT";
      await sendWhatsAppText(
        m.from,
        `Hi ${emp.name.split(" ")[0]} 👋\nTap to punch *${action}*:\n${appUrl}/p/${token}\n\nOpen it at work. The link works once, for 10 minutes.`,
      );
    } catch (e) {
      console.error("WhatsApp webhook error", e);
    }
  }
  // Always 200 so Meta doesn't keep retrying.
  return NextResponse.json({ ok: true });
}
