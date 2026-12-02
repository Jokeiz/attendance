import { listEmployees, punchesBetween } from "@/lib/data";
import { requireOwnerPage } from "@/lib/auth";
import { dateLabel, formatTimeIST, istDateTime, todayIST } from "@/lib/time";
import { btnGhostCls, Card, inputCls, PageTitle, Photo } from "../../ui";

export const dynamic = "force-dynamic";

export default async function Log({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireOwnerPage();
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayIST();
  const from = istDateTime(date, "00:00");
  const to = new Date(from.getTime() + 24 * 3600_000);
  const [punches, employees] = await Promise.all([punchesBetween(from, to), listEmployees(true)]);
  const names = new Map(employees.map((e) => [e.id, e.name]));

  return (
    <>
      <PageTitle
        title="Punch log"
        sub={`${dateLabel(date)}: every punch with its selfie and distance from the shop`}
        right={
          <form className="flex gap-2">
            <input type="date" name="date" defaultValue={date} className={`${inputCls} w-auto`} />
            <button className={btnGhostCls}>Show</button>
          </form>
        }
      />
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-3 py-3">Selfie</th>
              <th className="px-3 py-3">Name</th>
              <th className="px-3 py-3">Punch</th>
              <th className="px-3 py-3 text-right">Distance</th>
              <th className="px-3 py-3 text-right">GPS accuracy</th>
              <th className="px-3 py-3">Via</th>
              <th className="px-4 py-3">Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {punches.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 tabular-nums">{formatTimeIST(p.at)}</td>
                <td className="px-3 py-2.5">
                  <Photo id={p.hasPhoto ? p.id : undefined} size={36} />
                </td>
                <td className="px-3 py-2.5 font-medium">{names.get(p.employeeId) ?? "?"}</td>
                <td className="px-3 py-2.5">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${p.kind === "in" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {p.kind.toUpperCase()}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{p.distanceM != null ? `${p.distanceM} m` : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                  {p.accuracy != null ? `±${Math.round(p.accuracy)} m` : "—"}
                </td>
                <td className="px-3 py-2.5 text-slate-500">{p.via}</td>
                <td className="px-4 py-2.5">
                  {p.flags.map((f) => (
                    <span key={f} className="mr-1 rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-700">
                      {f}
                    </span>
                  ))}
                  {p.lat != null && (
                    <a className="text-xs text-sky-700 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}>
                      map
                    </a>
                  )}
                </td>
              </tr>
            ))}
            {punches.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  No punches on this day.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}
