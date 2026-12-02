import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { monthReport } from "@/lib/data";
import { currentMonthIST, monthLabel, shiftMonth } from "@/lib/time";
import { btnGhostCls, Card, fmtNum, PageTitle, rupees } from "../../ui";

export const dynamic = "force-dynamic";

const DIVISOR_TEXT = {
  calendar: "salary ÷ days in the month",
  working: "salary ÷ working days in the month",
  "30": "salary ÷ 30",
  "26": "salary ÷ 26",
};

export default async function Report({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireOwnerPage();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonthIST();
  const { rows, settings } = await monthReport(month);
  const partial = rows.some((r) => r.result.partial);

  const total = rows.reduce(
    (a, { employee: e, result: r }) => ({ salary: a.salary + e.salary, deduction: a.deduction + r.deduction, net: a.net + r.net }),
    { salary: 0, deduction: 0, net: 0 },
  );

  return (
    <>
      <PageTitle
        title="Salary & attendance"
        sub={partial ? "Month in progress, figures so far" : "Final for the month"}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/report?month=${shiftMonth(month, -1)}`} className={btnGhostCls}>
              ‹
            </Link>
            <span className="min-w-36 text-center font-medium text-slate-900">{monthLabel(month)}</span>
            <Link href={`/admin/report?month=${shiftMonth(month, 1)}`} className={btnGhostCls}>
              ›
            </Link>
            <a href={`/api/admin/export?month=${month}`} className={btnGhostCls}>
              ⬇ Summary CSV
            </a>
            <a href={`/api/admin/export?month=${month}&type=daily`} className={btnGhostCls}>
              ⬇ Daily CSV
            </a>
          </div>
        }
      />

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-3 py-3 text-right">Salary</th>
              <th className="px-3 py-3 text-right">Present</th>
              <th className="px-3 py-3 text-right">Half days</th>
              <th className="px-3 py-3 text-right">Absent</th>
              <th className="px-3 py-3 text-right">Paid off</th>
              <th className="px-3 py-3 text-right">Leave used</th>
              <th className="px-3 py-3 text-right">Cut days</th>
              <th className="px-3 py-3 text-right">Per day</th>
              <th className="px-3 py-3 text-right">Deduction</th>
              <th className="px-4 py-3 text-right">Net pay</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ employee: e, result: r }) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/admin/report/${e.id}?month=${month}`} className="font-medium text-slate-900 hover:underline">
                    {e.name}
                  </Link>
                  {r.counts.late > 0 && <span className="ml-2 text-xs text-amber-700">{r.counts.late} late</span>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{rupees(e.salary)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{r.counts.present}</td>
                <td className="px-3 py-3 text-right tabular-nums text-amber-700">{r.counts.half || "–"}</td>
                <td className="px-3 py-3 text-right tabular-nums text-red-700">{r.counts.absent || "–"}</td>
                <td className="px-3 py-3 text-right tabular-nums text-slate-500">{r.counts.paidOff}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {fmtNum(r.leaveUsed)}/{fmtNum(r.leaveAllowed)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{fmtNum(r.deductionDays)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-slate-500">{rupees(Math.round(r.perDay))}</td>
                <td className="px-3 py-3 text-right font-medium tabular-nums text-red-700">
                  {r.deduction ? `−${rupees(r.deduction)}` : "–"}
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{rupees(r.net)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                  No staff yet. <Link href="/admin/staff/new" className="underline">Add staff</Link>
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
              <tr>
                <td className="px-4 py-3">Total</td>
                <td className="px-3 py-3 text-right tabular-nums">{rupees(total.salary)}</td>
                <td colSpan={7} />
                <td className="px-3 py-3 text-right tabular-nums text-red-700">−{rupees(total.deduction)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{rupees(total.net)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Rules: late by more than {settings.graceMinutes} min = half day
        {settings.absentIfVeryLate && "; arriving after half the shift = absent"}
        {settings.earlyLeaveHalfDay && `; leaving more than ${settings.earlyGraceMinutes} min early = half day`}
        {settings.missingOutHalfDay && "; no punch-out = half day"}. No punch on a working day = absent. Paid leaves cover
        absences{settings.leavesCoverHalfDays ? " and half days" : " (not half days)"}. Per-day rate ={" "}
        {DIVISOR_TEXT[settings.salaryDivisor]}.{" "}
        <Link href="/admin/settings" className="underline">
          Change rules
        </Link>
      </p>
    </>
  );
}
