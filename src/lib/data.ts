import "server-only";
import { randomBytes } from "crypto";
import { one, sql } from "./db";
import {
  buildSessions,
  computeMonth,
  type EmployeeRule,
  type MonthResult,
  type Override,
  type OverrideStatus,
  type RuleSettings,
} from "./rules";
import { istDateTime, monthDates, shiftMonth } from "./time";

// ---------- settings ----------

export interface AppSettings extends RuleSettings {
  businessName: string;
  locationName: string;
  lat: number | null;
  lng: number | null;
  radiusM: number; // allowed distance from the location
  maxAccuracyM: number; // reject GPS fixes worse than this
  photoRetentionDays: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  businessName: "My Business",
  locationName: "Shop",
  lat: null,
  lng: null,
  radiusM: 150,
  maxAccuracyM: 200,
  photoRetentionDays: 90,
  graceMinutes: 10,
  absentIfVeryLate: true,
  earlyLeaveHalfDay: true,
  earlyGraceMinutes: 10,
  missingOutHalfDay: true,
  leavesCoverHalfDays: false,
  salaryDivisor: "calendar",
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await sql<{ key: string; value: string }>("select key, value from settings");
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      s[r.key] = JSON.parse(r.value);
    } catch {
      /* ignore bad values */
    }
  }
  return s as unknown as AppSettings;
}

export async function saveSettings(patch: Partial<AppSettings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    await sql(
      "insert into settings(key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)],
    );
  }
}

// ---------- employees ----------

export interface Employee extends EmployeeRule {
  id: number;
  name: string;
  phone: string | null;
  punchToken: string;
  deviceId: string | null;
  active: boolean;
}

type EmployeeRow = {
  id: number;
  name: string;
  phone: string | null;
  salary: number;
  shift_start: string;
  shift_end: string;
  paid_leaves: number;
  weekly_off: string;
  joined_on: string | null;
  punch_token: string;
  device_id: string | null;
  active: boolean;
};

const toEmployee = (r: EmployeeRow): Employee => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  salary: Number(r.salary),
  shiftStart: r.shift_start,
  shiftEnd: r.shift_end,
  paidLeaves: Number(r.paid_leaves),
  weeklyOff: r.weekly_off
    ? r.weekly_off.split(",").filter((x) => x !== "").map(Number)
    : [],
  joinedOn: r.joined_on || null,
  punchToken: r.punch_token,
  deviceId: r.device_id,
  active: r.active,
});

export const newToken = (bytes = 18) => randomBytes(bytes).toString("base64url");

export const normalizePhone = (p: string | null | undefined) => {
  const digits = (p ?? "").replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits; // assume India
  return digits;
};

export async function listEmployees(includeInactive = false): Promise<Employee[]> {
  const rows = await sql<EmployeeRow>(
    `select * from employees ${includeInactive ? "" : "where active"} order by active desc, name`,
  );
  return rows.map(toEmployee);
}

export async function getEmployee(id: number) {
  const r = await one<EmployeeRow>("select * from employees where id = $1", [id]);
  return r ? toEmployee(r) : null;
}

export async function getEmployeeByPhone(phone: string) {
  const last10 = phone.replace(/\D/g, "").slice(-10);
  if (last10.length < 10) return null;
  const rows = await sql<EmployeeRow>("select * from employees where active");
  const r = rows.find((e) => (e.phone ?? "").replace(/\D/g, "").slice(-10) === last10);
  return r ? toEmployee(r) : null;
}

export type EmployeeInput = {
  name: string;
  phone: string | null;
  salary: number;
  shiftStart: string;
  shiftEnd: string;
  paidLeaves: number;
  weeklyOff: number[];
  joinedOn: string | null;
};

export async function createEmployee(e: EmployeeInput) {
  const r = await one<{ id: number }>(
    `insert into employees(name, phone, salary, shift_start, shift_end, paid_leaves, weekly_off, joined_on, punch_token)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [
      e.name,
      e.phone ? normalizePhone(e.phone) : null,
      e.salary,
      e.shiftStart,
      e.shiftEnd,
      e.paidLeaves,
      e.weeklyOff.join(","),
      e.joinedOn,
      newToken(),
    ],
  );
  return r!.id;
}

export async function updateEmployee(id: number, e: EmployeeInput) {
  await sql(
    `update employees set name=$2, phone=$3, salary=$4, shift_start=$5, shift_end=$6, paid_leaves=$7, weekly_off=$8, joined_on=$9
     where id=$1`,
    [
      id,
      e.name,
      e.phone ? normalizePhone(e.phone) : null,
      e.salary,
      e.shiftStart,
      e.shiftEnd,
      e.paidLeaves,
      e.weeklyOff.join(","),
      e.joinedOn,
    ],
  );
}

export async function setEmployeeActive(id: number, active: boolean) {
  await sql("update employees set active=$2 where id=$1", [id, active]);
}

export async function resetEmployeeLink(id: number) {
  await sql("update employees set punch_token=$2, device_id=null where id=$1", [id, newToken()]);
}

export async function resetEmployeeDevice(id: number) {
  await sql("update employees set device_id=null where id=$1", [id]);
}

// ---------- punches ----------

export interface Punch {
  id: number;
  employeeId: number;
  kind: "in" | "out";
  at: Date;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  distanceM: number | null;
  hasPhoto: boolean;
  flags: string[];
  via: string | null;
}

type PunchRow = {
  id: number;
  employee_id: number;
  kind: "in" | "out";
  at: Date | string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  distance_m: number | null;
  has_photo: boolean;
  flags: string | null;
  via: string | null;
};

const toPunch = (r: PunchRow): Punch => ({
  id: r.id,
  employeeId: r.employee_id,
  kind: r.kind,
  at: new Date(r.at),
  lat: r.lat,
  lng: r.lng,
  accuracy: r.accuracy,
  distanceM: r.distance_m,
  hasPhoto: !!r.has_photo,
  flags: r.flags ? r.flags.split("|").filter(Boolean) : [],
  via: r.via,
});

export async function punchesBetween(from: Date, to: Date, employeeId?: number): Promise<Punch[]> {
  const rows = await sql<PunchRow>(
    `select id, employee_id, kind, at, lat, lng, accuracy, distance_m, (photo is not null) as has_photo, flags, via
       from punches
      where at >= $1 and at < $2 ${employeeId ? "and employee_id = $3" : ""}
      order by at`,
    employeeId ? [from, to, employeeId] : [from, to],
  );
  return rows.map(toPunch);
}

export async function lastPunch(employeeId: number) {
  const r = await one<PunchRow>(
    `select id, employee_id, kind, at, lat, lng, accuracy, distance_m, false as has_photo, flags, via
       from punches where employee_id = $1 order by at desc limit 1`,
    [employeeId],
  );
  return r ? toPunch(r) : null;
}

export async function getPhoto(punchId: number) {
  const r = await one<{ photo: string | null }>("select photo from punches where id = $1", [punchId]);
  return r?.photo ?? null;
}

// ---------- holidays & overrides ----------

export async function listHolidays(): Promise<{ day: string; name: string | null }[]> {
  return sql("select day, name from holidays order by day");
}

export async function addHoliday(day: string, name: string) {
  await sql(
    "insert into holidays(day, name) values ($1,$2) on conflict (day) do update set name = excluded.name",
    [day, name],
  );
}

export async function removeHoliday(day: string) {
  await sql("delete from holidays where day = $1", [day]);
}

export async function setOverride(employeeId: number, day: string, status: OverrideStatus | null, note: string | null) {
  if (!status) {
    await sql("delete from overrides where employee_id=$1 and day=$2", [employeeId, day]);
    return;
  }
  await sql(
    `insert into overrides(employee_id, day, status, note) values ($1,$2,$3,$4)
     on conflict (employee_id, day) do update set status = excluded.status, note = excluded.note`,
    [employeeId, day, status, note],
  );
}

// ---------- monthly report ----------

export interface EmployeeMonth {
  employee: Employee;
  result: MonthResult;
  photoPunchIds: Record<string, { in?: number; out?: number }>;
}

/** Runs the salary rules for every (or one) employee for a month. */
export async function monthReport(month: string, now = new Date(), onlyEmployeeId?: number) {
  const settings = await getSettings();
  const employees = onlyEmployeeId
    ? [await getEmployee(onlyEmployeeId)].filter((e): e is Employee => !!e)
    : await listEmployees();

  const dates = monthDates(month);
  // pad by a day each side so night shifts and late punch-outs pair correctly
  const from = new Date(istDateTime(dates[0], "00:00").getTime() - 24 * 3600_000);
  const to = new Date(istDateTime(`${shiftMonth(month, 1)}-01`, "00:00").getTime() + 24 * 3600_000);

  const [punches, holidays, overrideRows] = await Promise.all([
    punchesBetween(from, to, onlyEmployeeId),
    listHolidays(),
    sql<{ employee_id: number; day: string; status: OverrideStatus; note: string | null }>(
      "select employee_id, day, status, note from overrides where day >= $1 and day <= $2",
      [dates[0], dates[dates.length - 1]],
    ),
  ]);

  const holidaySet = new Set(holidays.map((h) => h.day));
  const out: EmployeeMonth[] = employees.map((employee) => {
    const mine = punches.filter((p) => p.employeeId === employee.id);
    const overrides: Record<string, Override> = {};
    for (const o of overrideRows) if (o.employee_id === employee.id) overrides[o.day] = { status: o.status, note: o.note };
    const result = computeMonth({
      month,
      employee,
      settings,
      sessionsByDate: buildSessions(mine),
      holidays: holidaySet,
      overrides,
      now,
    });
    // remember which punch has the selfie for each day (first in / last out)
    const photoPunchIds: EmployeeMonth["photoPunchIds"] = {};
    for (const d of result.days) {
      if (!d.inAt) continue;
      const pin = mine.find((p) => p.kind === "in" && p.at.getTime() === d.inAt!.getTime());
      const pout = d.outAt ? mine.find((p) => p.kind === "out" && p.at.getTime() === d.outAt!.getTime()) : undefined;
      photoPunchIds[d.date] = { in: pin?.hasPhoto ? pin.id : undefined, out: pout?.hasPhoto ? pout.id : undefined };
    }
    return { employee, result, photoPunchIds };
  });

  return { settings, rows: out, holidays };
}
