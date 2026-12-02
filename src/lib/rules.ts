// Pure attendance + salary engine. No database, no clock: everything comes in as
// arguments so it can be unit-tested and so the dashboard and CSV export agree.

import { dayOfWeek, daysInMonth, istDate, istDateTime, monthDates } from "./time";

export type DayStatus =
  | "present"
  | "half"
  | "absent"
  | "off" // weekly off (paid)
  | "holiday" // shop holiday (paid)
  | "excused" // owner marked as paid off — no deduction, doesn't use leave
  | "pending" // today, shift not over and not yet punched
  | "upcoming" // future date
  | "before_join"; // before the employee's joining date (unpaid)

export const OVERRIDE_STATUSES = ["present", "half", "absent", "excused"] as const;
export type OverrideStatus = (typeof OVERRIDE_STATUSES)[number];

export type SalaryDivisor = "calendar" | "working" | "30" | "26";

export interface RuleSettings {
  graceMinutes: number; // late by more than this -> half day
  absentIfVeryLate: boolean; // arriving after half the shift is over -> absent
  earlyLeaveHalfDay: boolean; // leaving before shift end (minus grace) -> half day
  earlyGraceMinutes: number;
  missingOutHalfDay: boolean; // forgot to punch out -> half day
  leavesCoverHalfDays: boolean; // paid leaves also cancel half-day cuts
  salaryDivisor: SalaryDivisor; // how the per-day rate is worked out
}

export interface EmployeeRule {
  salary: number; // monthly, in rupees
  shiftStart: string; // "10:00" IST
  shiftEnd: string; // "19:00" IST (may be past midnight, e.g. "01:00")
  paidLeaves: number; // allowed per month
  weeklyOff: number[]; // 0 = Sunday
  joinedOn?: string | null; // YYYY-MM-DD
}

export interface Session {
  inAt: Date;
  outAt: Date | null;
}

export interface Override {
  status: OverrideStatus;
  note?: string | null;
}

export interface DayResult {
  date: string;
  status: DayStatus;
  autoStatus: DayStatus;
  overridden: boolean;
  note?: string | null;
  inAt: Date | null;
  outAt: Date | null;
  lateMinutes: number;
  earlyMinutes: number;
  workedMinutes: number;
  flags: string[];
}

export interface MonthResult {
  month: string;
  days: DayResult[];
  counts: {
    present: number;
    half: number;
    absent: number;
    paidOff: number; // weekly offs + holidays + excused
    beforeJoin: number;
    late: number; // days marked late (for info)
  };
  workingDaysInMonth: number;
  divisorDays: number;
  perDay: number;
  leaveAllowed: number;
  leaveUsed: number;
  deductionDays: number;
  deduction: number;
  net: number;
  partial: boolean; // month not finished yet — figures are "so far"
}

const MIN = 60_000;
/** A punch-out more than this long after a punch-in is treated as a separate event. */
export const MAX_SESSION_MS = 20 * 60 * MIN;

export interface PunchLike {
  kind: "in" | "out";
  at: Date;
}

/** Pair raw punches (sorted or not) into in/out sessions, grouped by the IST date of the punch-in. */
export function buildSessions(punches: PunchLike[]): Record<string, Session[]> {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
  const out: Record<string, Session[]> = {};
  const push = (s: Session) => {
    const d = istDate(s.inAt);
    (out[d] ||= []).push(s);
  };
  let open: Session | null = null;
  for (const p of sorted) {
    if (p.kind === "in") {
      if (open) push(open); // previous punch-in never got a punch-out
      open = { inAt: p.at, outAt: null };
    } else if (open && p.at.getTime() - open.inAt.getTime() <= MAX_SESSION_MS) {
      open.outAt = p.at;
      push(open);
      open = null;
    }
    // a punch-out with no matching punch-in is ignored
  }
  if (open) push(open);
  return out;
}

function shiftWindow(date: string, emp: EmployeeRule) {
  const start = istDateTime(date, emp.shiftStart);
  let end = istDateTime(date, emp.shiftEnd);
  if (end.getTime() <= start.getTime()) end = new Date(end.getTime() + 24 * 60 * MIN);
  return { start, end };
}

export function evaluateDay(
  date: string,
  emp: EmployeeRule,
  settings: RuleSettings,
  sessions: Session[],
  isHoliday: boolean,
  override: Override | undefined,
  now: Date,
): DayResult {
  const today = istDate(now);
  const { start, end } = shiftWindow(date, emp);
  const res: DayResult = {
    date,
    status: "present",
    autoStatus: "present",
    overridden: false,
    note: override?.note ?? null,
    inAt: null,
    outAt: null,
    lateMinutes: 0,
    earlyMinutes: 0,
    workedMinutes: 0,
    flags: [],
  };

  // Still inside (or just after) this day's shift — handles shifts that cross midnight too.
  const onShiftNow = now.getTime() < end.getTime() + 2 * 60 * MIN;
  const sorted = [...sessions].sort((a, b) => a.inAt.getTime() - b.inAt.getTime());
  if (sorted.length) {
    res.inAt = sorted[0].inAt;
    res.outAt = sorted[sorted.length - 1].outAt;
    for (const s of sorted) {
      const stop = s.outAt ?? (onShiftNow ? now : null);
      if (stop) res.workedMinutes += Math.max(0, Math.round((stop.getTime() - s.inAt.getTime()) / MIN));
    }
  }

  let auto: DayStatus;
  if (date > today) {
    auto = "upcoming";
  } else if (emp.joinedOn && date < emp.joinedOn) {
    auto = "before_join";
  } else if (isHoliday) {
    auto = "holiday";
  } else if (emp.weeklyOff.includes(dayOfWeek(date))) {
    auto = "off";
    if (sorted.length) res.flags.push("worked on weekly off");
  } else if (!sorted.length) {
    auto = now.getTime() < end.getTime() ? "pending" : "absent";
  } else {
    auto = "present";
    const shiftMinutes = (end.getTime() - start.getTime()) / MIN;
    const late = Math.round((res.inAt!.getTime() - start.getTime()) / MIN);
    res.lateMinutes = Math.max(0, late);

    if (res.lateMinutes > settings.graceMinutes) {
      res.flags.push(`late ${res.lateMinutes} min`);
      auto = "half";
      if (settings.absentIfVeryLate && res.lateMinutes >= shiftMinutes / 2) {
        res.flags.push("came after half the shift");
        auto = "absent";
      }
    }

    if (!res.outAt) {
      if (onShiftNow) {
        res.flags.push("on shift");
      } else {
        res.flags.push("no punch-out");
        if (settings.missingOutHalfDay && auto === "present") auto = "half";
      }
    } else {
      const early = Math.round((end.getTime() - res.outAt.getTime()) / MIN);
      res.earlyMinutes = Math.max(0, early);
      if (res.earlyMinutes > settings.earlyGraceMinutes) {
        res.flags.push(`left ${res.earlyMinutes} min early`);
        if (settings.earlyLeaveHalfDay && auto === "present") auto = "half";
      }
    }
  }

  res.autoStatus = auto;
  const canOverride = auto !== "upcoming" && auto !== "before_join";
  if (override && canOverride) {
    res.status = override.status;
    res.overridden = override.status !== auto;
  } else {
    res.status = auto;
  }
  return res;
}

export function computeMonth(args: {
  month: string; // YYYY-MM
  employee: EmployeeRule;
  settings: RuleSettings;
  sessionsByDate: Record<string, Session[]>;
  holidays: Set<string>;
  overrides: Record<string, Override>;
  now: Date;
}): MonthResult {
  const { month, employee: emp, settings, sessionsByDate, holidays, overrides, now } = args;
  const dates = monthDates(month);
  const days = dates.map((d) =>
    evaluateDay(d, emp, settings, sessionsByDate[d] ?? [], holidays.has(d), overrides[d], now),
  );

  const counts = { present: 0, half: 0, absent: 0, paidOff: 0, beforeJoin: 0, late: 0 };
  for (const d of days) {
    if (d.status === "present") counts.present++;
    else if (d.status === "half") counts.half++;
    else if (d.status === "absent") counts.absent++;
    else if (d.status === "off" || d.status === "holiday" || d.status === "excused") counts.paidOff++;
    else if (d.status === "before_join") counts.beforeJoin++;
    if (d.lateMinutes > settings.graceMinutes) counts.late++;
  }

  const workingDaysInMonth = dates.filter(
    (d) => !holidays.has(d) && !emp.weeklyOff.includes(dayOfWeek(d)),
  ).length;

  const divisorDays =
    settings.salaryDivisor === "calendar"
      ? daysInMonth(month)
      : settings.salaryDivisor === "working"
        ? Math.max(1, workingDaysInMonth)
        : Number(settings.salaryDivisor);

  const perDay = emp.salary / divisorDays;
  const leavePool = counts.absent + (settings.leavesCoverHalfDays ? counts.half * 0.5 : 0);
  const leaveUsed = Math.min(emp.paidLeaves, leavePool);
  const deductionDays = counts.absent + counts.half * 0.5 - leaveUsed + counts.beforeJoin;
  const deduction = Math.min(emp.salary, Math.round(perDay * deductionDays));

  return {
    month,
    days,
    counts,
    workingDaysInMonth,
    divisorDays,
    perDay: Math.round(perDay * 100) / 100,
    leaveAllowed: emp.paidLeaves,
    leaveUsed,
    deductionDays,
    deduction,
    net: Math.max(0, Math.round(emp.salary - deduction)),
    partial: days.some((d) => d.status === "upcoming" || d.status === "pending"),
  };
}
