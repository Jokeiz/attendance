import { isOwner } from "@/lib/auth";
import { monthReport } from "@/lib/data";
import { currentMonthIST, formatTimeIST } from "@/lib/time";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (cols: unknown[]) => cols.map(cell).join(",");

export async function GET(req: Request) {
  if (!(await isOwner())) return new Response("Not allowed", { status: 401 });
  const p = new URL(req.url).searchParams;
  const month = /^\d{4}-\d{2}$/.test(p.get("month") ?? "") ? p.get("month")! : currentMonthIST();
  const type = p.get("type") === "daily" ? "daily" : "summary";
  const { rows } = await monthReport(month);

  const lines: string[] = [];
  if (type === "summary") {
    lines.push(
      line([
        "Name", "Phone", "Monthly salary", "Present", "Half days", "Absent", "Paid off days",
        "Late days", "Paid leave allowed", "Paid leave used", "Deduction days", "Per day rate",
        "Deduction", "Net pay",
      ]),
    );
    for (const { employee: e, result: r } of rows) {
      lines.push(
        line([
          e.name, e.phone, e.salary, r.counts.present, r.counts.half, r.counts.absent, r.counts.paidOff,
          r.counts.late, r.leaveAllowed, r.leaveUsed, r.deductionDays, r.perDay, r.deduction, r.net,
        ]),
      );
    }
  } else {
    lines.push(line(["Date", "Name", "Status", "Punch in", "Punch out", "Late (min)", "Early (min)", "Hours", "Notes"]));
    for (const { employee: e, result: r } of rows) {
      for (const d of r.days) {
        if (d.status === "upcoming") continue;
        lines.push(
          line([
            d.date, e.name, d.status, d.inAt ? formatTimeIST(d.inAt) : "", d.outAt ? formatTimeIST(d.outAt) : "",
            d.lateMinutes || "", d.earlyMinutes || "", d.workedMinutes ? (d.workedMinutes / 60).toFixed(1) : "",
            [d.overridden ? "edited by owner" : "", d.note ?? "", ...d.flags].filter(Boolean).join("; "),
          ]),
        );
      }
    }
  }

  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${type}-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
