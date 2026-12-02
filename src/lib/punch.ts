import "server-only";
import { one, sql } from "./db";
import { getEmployee, getSettings, lastPunch, newToken, type Employee } from "./data";
import { MAX_SESSION_MS } from "./rules";
import { formatTimeIST } from "./time";
import { sendWhatsAppText, waConfigured } from "./whatsapp";

export class PunchError extends Error {}

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

type Resolved = { employee: Employee; oneTime: boolean };

/** A token is either an employee's personal link or a one-time link sent over WhatsApp. */
export async function resolveToken(token: string): Promise<Resolved> {
  if (!token || token.length < 16) throw new PunchError("This punch link isn't valid.");
  const link = await one<{ employee_id: number; expires_at: Date; used_at: Date | null }>(
    "select employee_id, expires_at, used_at from punch_links where token = $1",
    [token],
  );
  if (link) {
    if (link.used_at) throw new PunchError("This link was already used. Send a new message on WhatsApp to get a fresh one.");
    if (new Date(link.expires_at).getTime() < Date.now())
      throw new PunchError("This link has expired. Send a new message on WhatsApp to get a fresh one.");
    const employee = await getEmployee(link.employee_id);
    if (!employee?.active) throw new PunchError("This punch link isn't valid.");
    return { employee, oneTime: true };
  }
  const row = await one<{ id: number }>("select id from employees where punch_token = $1 and active", [token]);
  if (!row) throw new PunchError("This punch link isn't valid any more. Ask the owner for your current link.");
  return { employee: (await getEmployee(row.id))!, oneTime: false };
}

export async function nextAction(employeeId: number): Promise<"in" | "out"> {
  const last = await lastPunch(employeeId);
  if (last && last.kind === "in" && Date.now() - last.at.getTime() < MAX_SESSION_MS) return "out";
  return "in";
}

export async function punchState(token: string) {
  const { employee, oneTime } = await resolveToken(token);
  const settings = await getSettings();
  const last = await lastPunch(employee.id);
  return {
    name: employee.name,
    business: settings.businessName,
    location: settings.locationName,
    next: await nextAction(employee.id),
    lastPunch: last ? { kind: last.kind, time: formatTimeIST(last.at) } : null,
    ready: settings.lat != null && settings.lng != null,
    personal: !oneTime, // personal links get remembered on the phone for the group link
  };
}

export async function createOneTimeLink(employeeId: number, waMessageId: string | null) {
  const token = newToken(24);
  const rows = await sql<{ token: string }>(
    `insert into punch_links(token, employee_id, wa_msg_id, expires_at)
     values ($1, $2, $3, now() + interval '10 minutes')
     on conflict (wa_msg_id) do nothing returning token`,
    [token, employeeId, waMessageId],
  );
  return rows[0]?.token ?? null; // null = this WhatsApp message was already handled
}

export async function recordPunch(input: {
  token: string;
  lat: number;
  lng: number;
  accuracy: number;
  photo: string;
  deviceId: string;
}) {
  const { employee, oneTime } = await resolveToken(input.token);
  const s = await getSettings();
  if (s.lat == null || s.lng == null) throw new PunchError("The owner hasn't set the shop location yet.");

  const { lat, lng, accuracy } = input;
  if (![lat, lng, accuracy].every((n) => typeof n === "number" && Number.isFinite(n)))
    throw new PunchError("Couldn't read your location. Turn on location and try again.");
  if (accuracy > s.maxAccuracyM)
    throw new PunchError(
      `Your GPS signal is weak (±${Math.round(accuracy)} m). Turn on "precise location", step near a door or window and try again.`,
    );

  const distance = distanceMeters(lat, lng, s.lat, s.lng);
  if (distance > s.radiusM)
    throw new PunchError(
      `You're about ${Math.round(distance)} m from ${s.locationName}. You can only punch within ${s.radiusM} m.`,
    );

  if (typeof input.photo !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(input.photo))
    throw new PunchError("A selfie is needed to punch.");
  if (input.photo.length > 400_000) throw new PunchError("Photo too large, please retake.");

  const last = await lastPunch(employee.id);
  if (last && Date.now() - last.at.getTime() < 60_000) throw new PunchError("You just punched. Wait a minute before punching again.");

  const flags: string[] = [];
  const deviceId = String(input.deviceId || "").slice(0, 64);
  if (deviceId) {
    if (!employee.deviceId) await sql("update employees set device_id=$2 where id=$1", [employee.id, deviceId]);
    else if (employee.deviceId !== deviceId) flags.push("different phone");
  }

  if (oneTime) {
    const used = await sql("update punch_links set used_at = now() where token = $1 and used_at is null returning token", [input.token]);
    if (!used.length) throw new PunchError("This link was already used.");
  }

  const kind = await nextAction(employee.id);
  const row = await one<{ id: number; at: Date }>(
    `insert into punches(employee_id, kind, lat, lng, accuracy, distance_m, device_id, photo, flags, via)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, at`,
    [employee.id, kind, lat, lng, accuracy, Math.round(distance), deviceId || null, input.photo, flags.join("|") || null, oneTime ? "whatsapp" : "link"],
  );

  // housekeeping: drop old selfies to keep the database small
  if (Math.random() < 0.1) {
    await sql(`update punches set photo = null where photo is not null and at < now() - make_interval(days => $1::int)`, [
      Math.max(1, Math.round(s.photoRetentionDays)),
    ]).catch(() => {});
  }

  const at = new Date(row!.at);
  const time = formatTimeIST(at);
  if (waConfigured() && employee.phone) {
    // Only the punch time goes back to staff — never late/half-day/salary details.
    await sendWhatsAppText(employee.phone, `✅ Punched ${kind} at ${time}.`).catch((e) => console.error("WA confirm failed", e));
  }
  return { kind, time, name: employee.name };
}
