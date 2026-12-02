"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addHoliday,
  createEmployee,
  removeHoliday,
  resetEmployeeDevice,
  resetEmployeeLink,
  saveSettings,
  setEmployeeActive,
  setOverride,
  updateEmployee,
  type AppSettings,
  type EmployeeInput,
} from "@/lib/data";
import { requireOwner } from "@/lib/auth";
import { OVERRIDE_STATUSES, type OverrideStatus, type SalaryDivisor } from "@/lib/rules";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, fallback = 0) => {
  const n = Number(str(f, k));
  return Number.isFinite(n) ? n : fallback;
};
const time = (f: FormData, k: string, fallback: string) => (/^\d{2}:\d{2}$/.test(str(f, k)) ? str(f, k) : fallback);
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, k)) ? str(f, k) : null);

function employeeFromForm(f: FormData): EmployeeInput {
  const name = str(f, "name");
  if (!name) throw new Error("Name is required");
  return {
    name,
    phone: str(f, "phone") || null,
    salary: Math.max(0, num(f, "salary")),
    shiftStart: time(f, "shiftStart", "10:00"),
    shiftEnd: time(f, "shiftEnd", "19:00"),
    paidLeaves: Math.max(0, num(f, "paidLeaves")),
    weeklyOff: f.getAll("weeklyOff").map(Number).filter((n) => n >= 0 && n <= 6),
    joinedOn: date(f, "joinedOn"),
  };
}

export async function saveEmployeeAction(f: FormData) {
  await requireOwner();
  const id = num(f, "id");
  const input = employeeFromForm(f);
  if (id) await updateEmployee(id, input);
  else await createEmployee(input);
  revalidatePath("/admin", "layout");
  redirect("/admin/staff");
}

export async function setActiveAction(f: FormData) {
  await requireOwner();
  await setEmployeeActive(num(f, "id"), str(f, "active") === "1");
  revalidatePath("/admin", "layout");
  redirect("/admin/staff");
}

export async function resetLinkAction(f: FormData) {
  await requireOwner();
  await resetEmployeeLink(num(f, "id"));
  revalidatePath("/admin", "layout");
}

export async function resetDeviceAction(f: FormData) {
  await requireOwner();
  await resetEmployeeDevice(num(f, "id"));
  revalidatePath("/admin", "layout");
}

export async function saveSettingsAction(f: FormData) {
  await requireOwner();
  const lat = str(f, "lat") === "" ? null : num(f, "lat", NaN);
  const lng = str(f, "lng") === "" ? null : num(f, "lng", NaN);
  const divisor = str(f, "salaryDivisor");
  const patch: Partial<AppSettings> = {
    businessName: str(f, "businessName") || "My Business",
    locationName: str(f, "locationName") || "Shop",
    lat: lat != null && Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : null,
    lng: lng != null && Number.isFinite(lng) && Math.abs(lng) <= 180 ? lng : null,
    radiusM: Math.min(2000, Math.max(30, num(f, "radiusM", 150))),
    maxAccuracyM: Math.min(1000, Math.max(20, num(f, "maxAccuracyM", 200))),
    photoRetentionDays: Math.min(730, Math.max(7, num(f, "photoRetentionDays", 90))),
    graceMinutes: Math.max(0, num(f, "graceMinutes", 10)),
    earlyGraceMinutes: Math.max(0, num(f, "earlyGraceMinutes", 10)),
    absentIfVeryLate: f.get("absentIfVeryLate") === "on",
    earlyLeaveHalfDay: f.get("earlyLeaveHalfDay") === "on",
    missingOutHalfDay: f.get("missingOutHalfDay") === "on",
    leavesCoverHalfDays: f.get("leavesCoverHalfDays") === "on",
    salaryDivisor: (["calendar", "working", "30", "26"].includes(divisor) ? divisor : "calendar") as SalaryDivisor,
  };
  await saveSettings(patch);
  revalidatePath("/admin", "layout");
  redirect("/admin/settings?saved=1");
}

export async function addHolidayAction(f: FormData) {
  await requireOwner();
  const d = date(f, "day");
  if (d) await addHoliday(d, str(f, "name") || "Holiday");
  revalidatePath("/admin", "layout");
}

export async function removeHolidayAction(f: FormData) {
  await requireOwner();
  const d = date(f, "day");
  if (d) await removeHoliday(d);
  revalidatePath("/admin", "layout");
}

export async function setOverrideAction(f: FormData) {
  await requireOwner();
  const employeeId = num(f, "employeeId");
  const day = date(f, "day");
  if (!employeeId || !day) return;
  const raw = str(f, "status");
  const status = (OVERRIDE_STATUSES as readonly string[]).includes(raw) ? (raw as OverrideStatus) : null;
  await setOverride(employeeId, day, status, str(f, "note") || null);
  revalidatePath("/admin", "layout");
}
