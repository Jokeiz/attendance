import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { notFound } from "next/navigation";
import { monthReport } from "@/lib/data";
import { currentMonthIST, dateLabel, formatHHMM, formatTimeIST, monthLabel, shiftMonth, WEEKDAYS } from "@/lib/time";
import { setOverrideAction } from "../../../actions";
import { AutoSubmitSelect } from "../../../client";
import { btnGhostCls, Card, Chip, fmtNum, PageTitle, Photo, rupees, STATUS } from "../../../ui";

export const dynamic = "force-dynamic";

export default async function EmployeeMonth({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  await requireOwnerPage();
  const { id } = await params;
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonthIST();
  const { rows } = await monthReport(month, new Date(), Number(id));
  const row = rows[0];
  if (!row) notFound();
  const { employee: e, result: r, photoPunchIds } = row;

  return (
    <>
      <Link href={`/admin/report?month=${month}`} className="text-sm text-slate-500 hover:underline">
        ← All staff
      </Link>
      <PageTitle
        title={e.name}
        sub={
          <>
            {rupees(e.salary)}/month · Shift {formatHHMM(e.shiftStart)} – {formatHHMM(e.shiftEnd)} · {fmtNum(e.paidLeaves)} paid
            leave/month · Off: {e.weeklyOff.length ? e.weeklyOff.map((d) => WEEKDAYS[d]).join(", ") : "none"}
          </>
        }
        right={
          <div className="flex items-center gap-2">
            <Link href={`/admin/report/${e.id}?month=${shiftMonth(month, -1)}`} className={btnGhostCls}>
              ‹
            </Link>
            <span className="min-w-36 text-center font-medium text-slate-900">{monthLabel(month)}</span>
            <Link href={`/admin/report/${e.id}?month=${shiftMonth(month, 1)}`} className={btnGhostCls}>
              ›
            </Link>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Box label="Present" value={r.counts.present} />
        <Box label="Half days" value={r.counts.half} tone="text-amber-700" />
        <Box label="Absent" value={r.counts.absent} tone="text-red-700" />
        <Box label="Paid leave used" value={`${fmtNum(r.leaveUsed)} / ${fmtNum(r.leaveAllowed)}`} />
        <Box label={`Deduction (${fmtNum(r.deductionDays)} days)`} value={r.deduction ? `−${rupees(r.deduction)}` : "₹0"} tone="text-red-700" />
        <Box label={r.partial ? "Net pay so far" : "Net pay"} value={rupees(r.net)} tone="text-slate-900" />
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-3 py-3">Selfies</th>
              <th className="px-3 py-3">In</th>
              <th className="px-3 py-3">Out</th>
              <th className="px-3 py-3">Hours</th>
              <th className="px-3 py-3">Notes</th>
              <th className="px-4 py-3">Status (change if needed)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {r.days.map((d) => {
              const editable = d.status !== "upcoming" && d.status !== "before_join";
              const ph = photoPunchIds[d.date] ?? {};
              return (
                <tr key={d.date} className={d.status === "upcoming" ? "text-slate-300" : ""}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium">{dateLabel(d.date)}</td>
                  <td className="px-3 py-2.5">
                    {d.inAt ? (
                      <div className="flex gap-1">
                        <Photo id={ph.in} size={32} />
                        {d.outAt && <Photo id={ph.out} size={32} />}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{d.inAt ? formatTimeIST(d.inAt) : ""}</td>
                  <td className="px-3 py-2.5 tabular-nums">{d.outAt ? formatTimeIST(d.outAt) : ""}</td>
                  <td className="px-3 py-2.5 tabular-nums">{d.workedMinutes ? (d.workedMinutes / 60).toFixed(1) : ""}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">
                    {[...d.flags, d.note].filter(Boolean).join(" · ")}
                    {d.overridden && <span className="ml-1 text-slate-400">(auto: {STATUS[d.autoStatus].label})</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    {editable ? (
                      <form action={setOverrideAction} className="flex items-center gap-2">
                        <input type="hidden" name="employeeId" value={e.id} />
                        <input type="hidden" name="day" value={d.date} />
                        <Chip status={d.status} edited={d.overridden} />
                        <AutoSubmitSelect
                          name="status"
                          defaultValue={d.overridden ? d.status : ""}
                          className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-600"
                        >
                          <option value="">Auto</option>
                          <option value="present">Present</option>
                          <option value="half">Half day</option>
                          <option value="absent">Absent</option>
                          <option value="excused">Paid off</option>
                        </AutoSubmitSelect>
                        <input
                          name="note"
                          defaultValue={d.note ?? ""}
                          placeholder="note"
                          className="w-24 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                        />
                        <button className="text-xs text-slate-500 hover:text-slate-900">Save</button>
                      </form>
                    ) : (
                      <Chip status={d.status} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-slate-500">
        &quot;Paid off&quot; means no salary cut and it doesn&apos;t use up paid leave (e.g. you sent them home, or an approved
        off). Pick &quot;Auto&quot; to go back to the automatic status.
      </p>
    </>
  );
}

function Box({ label, value, tone = "text-slate-900" }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </Card>
  );
}
