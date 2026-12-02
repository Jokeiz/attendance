import { describe, expect, it } from "vitest";
import { buildSessions, computeMonth, evaluateDay, type EmployeeRule, type RuleSettings } from "./rules";
import { istDateTime } from "./time";

const settings: RuleSettings = {
  graceMinutes: 10,
  absentIfVeryLate: true,
  earlyLeaveHalfDay: true,
  earlyGraceMinutes: 10,
  missingOutHalfDay: true,
  leavesCoverHalfDays: false,
  salaryDivisor: "calendar",
};

const emp: EmployeeRule = {
  salary: 15000,
  shiftStart: "10:00",
  shiftEnd: "19:00",
  paidLeaves: 2,
  weeklyOff: [0], // Sunday
};

const at = (date: string, hhmm: string) => istDateTime(date, hhmm);
const sess = (date: string, i: string, o: string | null) => ({
  inAt: at(date, i),
  outAt: o ? at(date, o) : null,
});
const later = at("2027-01-05", "12:00"); // a "now" after November is over

describe("evaluateDay", () => {
  it("on time and full shift = present", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "10:05", "19:02")], false, undefined, later);
    expect(r.status).toBe("present");
    expect(r.lateMinutes).toBe(5);
  });

  it("late beyond grace = half day", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "10:11", "19:00")], false, undefined, later);
    expect(r.status).toBe("half");
    expect(r.flags).toContain("late 11 min");
  });

  it("arriving after half the shift = absent", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "14:31", "19:00")], false, undefined, later);
    expect(r.status).toBe("absent");
  });

  it("leaving early = half day when the rule is on", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "09:58", "18:30")], false, undefined, later);
    expect(r.status).toBe("half");
    const off = evaluateDay("2026-11-02", emp, { ...settings, earlyLeaveHalfDay: false }, [sess("2026-11-02", "09:58", "18:30")], false, undefined, later);
    expect(off.status).toBe("present");
  });

  it("forgot to punch out = half day, flagged", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "09:55", null)], false, undefined, later);
    expect(r.status).toBe("half");
    expect(r.flags).toContain("no punch-out");
  });

  it("no punch on a working day = absent; on Sunday = paid off", () => {
    expect(evaluateDay("2026-11-02", emp, settings, [], false, undefined, later).status).toBe("absent");
    expect(evaluateDay("2026-11-01", emp, settings, [], false, undefined, later).status).toBe("off");
  });

  it("today before shift end is pending, not absent", () => {
    const now = at("2026-11-02", "11:00");
    expect(evaluateDay("2026-11-02", emp, settings, [], false, undefined, now).status).toBe("pending");
    const onShift = evaluateDay("2026-11-02", emp, settings, [sess("2026-11-02", "10:00", null)], false, undefined, now);
    expect(onShift.status).toBe("present");
    expect(onShift.flags).toContain("on shift");
  });

  it("owner override wins", () => {
    const r = evaluateDay("2026-11-02", emp, settings, [], false, { status: "excused", note: "sick, informed" }, later);
    expect(r.status).toBe("excused");
    expect(r.autoStatus).toBe("absent");
    expect(r.overridden).toBe(true);
  });

  it("night shift crossing midnight", () => {
    const night: EmployeeRule = { ...emp, shiftStart: "18:00", shiftEnd: "02:00" };
    const s = { inAt: at("2026-11-02", "17:58"), outAt: at("2026-11-03", "02:05") };
    const r = evaluateDay("2026-11-02", night, settings, [s], false, undefined, later);
    expect(r.status).toBe("present");
    // at 1 AM the next day they are still on shift, not "no punch-out"
    const r2 = evaluateDay("2026-11-02", night, settings, [{ inAt: s.inAt, outAt: null }], false, undefined, at("2026-11-03", "01:00"));
    expect(r2.flags).toContain("on shift");
  });
});

describe("buildSessions", () => {
  it("pairs in/out and groups by IST date", () => {
    const g = buildSessions([
      { kind: "out", at: at("2026-11-02", "19:00") },
      { kind: "in", at: at("2026-11-02", "10:00") },
      { kind: "in", at: at("2026-11-03", "10:00") }, // never punched out
      { kind: "in", at: at("2026-11-04", "10:00") },
      { kind: "out", at: at("2026-11-04", "19:00") },
    ]);
    expect(Object.keys(g)).toEqual(["2026-11-02", "2026-11-03", "2026-11-04"]);
    expect(g["2026-11-03"][0].outAt).toBeNull();
    expect(g["2026-11-04"][0].outAt).not.toBeNull();
  });
});

describe("computeMonth (November 2026: 30 days, 5 Sundays)", () => {
  // Build a month: everyone on time except a few days.
  const punches: { kind: "in" | "out"; at: Date }[] = [];
  const absentDays = new Set(["2026-11-05", "2026-11-06", "2026-11-07"]); // 3 absents
  const lateDays = new Set(["2026-11-10", "2026-11-11"]); // 2 half days
  for (let d = 1; d <= 30; d++) {
    const date = `2026-11-${String(d).padStart(2, "0")}`;
    if (new Date(Date.UTC(2026, 10, d)).getUTCDay() === 0) continue; // Sunday
    if (absentDays.has(date)) continue;
    punches.push({ kind: "in", at: at(date, lateDays.has(date) ? "10:40" : "09:59") });
    punches.push({ kind: "out", at: at(date, "19:01") });
  }
  const base = {
    month: "2026-11",
    employee: emp,
    settings,
    sessionsByDate: buildSessions(punches),
    holidays: new Set<string>(),
    overrides: {},
    now: later,
  };

  it("counts days and deducts after paid leave", () => {
    const r = computeMonth(base);
    expect(r.counts).toMatchObject({ present: 20, half: 2, absent: 3, paidOff: 5 });
    // per day = 15000 / 30 = 500
    expect(r.perDay).toBe(500);
    // 3 absents - 2 paid leaves = 1 day, + 2 half days = 1 day  -> 2 days = ₹1000
    expect(r.leaveUsed).toBe(2);
    expect(r.deductionDays).toBe(2);
    expect(r.deduction).toBe(1000);
    expect(r.net).toBe(14000);
    expect(r.partial).toBe(false);
  });

  it("leaves can also cover half days if enabled", () => {
    const r = computeMonth({ ...base, employee: { ...emp, paidLeaves: 5 }, settings: { ...settings, leavesCoverHalfDays: true } });
    // pool = 3 + 1 = 4 ≤ 5 -> no deduction
    expect(r.deduction).toBe(0);
  });

  it("working-days divisor", () => {
    const r = computeMonth({ ...base, settings: { ...settings, salaryDivisor: "working" } });
    expect(r.workingDaysInMonth).toBe(25);
    expect(r.perDay).toBe(600);
    expect(r.deduction).toBe(1200);
  });

  it("holiday and excused days are paid", () => {
    const r = computeMonth({
      ...base,
      holidays: new Set(["2026-11-05"]),
      overrides: { "2026-11-06": { status: "excused" } },
    });
    expect(r.counts.absent).toBe(1);
    expect(r.counts.paidOff).toBe(7);
    // 1 absent covered by leave, 2 half days = 1 day
    expect(r.deduction).toBe(500);
  });

  it("joining mid-month makes earlier days unpaid", () => {
    const r = computeMonth({ ...base, employee: { ...emp, joinedOn: "2026-11-04" } });
    expect(r.counts.beforeJoin).toBe(3);
    expect(r.deduction).toBe(2500); // 2 (as before) + 3 before joining = 5 days
  });

  it("mid-month view is partial and does not count future days", () => {
    const r = computeMonth({ ...base, now: at("2026-11-12", "12:00") });
    expect(r.partial).toBe(true);
    expect(r.counts.absent).toBe(3);
    expect(r.days.find((d) => d.date === "2026-11-20")?.status).toBe("upcoming");
  });
});
