import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

// WhatsApp Cloud API (Meta). Set these env vars to switch the bot on:
//   WHATSAPP_TOKEN            permanent access token (System User token)
//   WHATSAPP_PHONE_NUMBER_ID  the business number's ID from the Meta dashboard
//   WHATSAPP_VERIFY_TOKEN     any string you choose; paste the same in the webhook settings
//   WHATSAPP_APP_SECRET       app secret, used to check webhook signatures (recommended)
//   WHATSAPP_API_VERSION      optional, defaults to v25.0

export const waConfigured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export async function sendWhatsAppText(to: string, body: string) {
  const version = process.env.WHATSAPP_API_VERSION || "v25.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/\D/g, ""),
      type: "text",
      text: { body, preview_url: false },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp send failed: ${res.status} ${await res.text()}`);
}

/** Checks Meta's X-Hub-Signature-256 header. Skipped (returns true) if no app secret is configured. */
export function signatureOk(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true;
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

type WaMessage = { id: string; from: string; type: string; text?: { body: string } };

export function extractMessages(payload: unknown): WaMessage[] {
  const out: WaMessage[] = [];
  const p = payload as { entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[] };
  for (const e of p?.entry ?? []) for (const c of e.changes ?? []) for (const m of c.value?.messages ?? []) out.push(m);
  return out;
}
