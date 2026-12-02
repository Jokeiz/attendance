import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { monthReport, punchesBetween } from "@/lib/data";
import { currentMonthIST, dateLabel, formatHHMM, formatTimeIST, istDateTime, todayIST } from "@/lib/time";
import { Card, Chip, PageTitle, Photo } from "../ui";

export const dynamic = "force-dynamic";

export default async function Today() {
  await requireOwnerPage();
  const now = new Date();
  const today = todayIST(now);
  const { rows, settings } = await monthReport(currentMonthIST(now), now);
  const punches = await punchesBetween(
    new Date(istDateTime(today, "00:00").getTime() - 12 * 3600_000),
    new Date(now.getTime() + 60_000),
  );

  const items = rows.map(({ employee, result, photoPunchIds }) => {
    const day = result.days.find((d) => d.date === today)!;
    // only punches that belong to today's shift (not last night's punch-out)
    const mine = day.inAt
      ? punches.filter((p) => p.employeeId === employee.id && p.at.getTime() >= day.inAt!.getTime())
      : [];
    const flags = new Set([...day.flags, ...mine.flatMap((p) => p.flags)]);
    const lastDistance = mine.at(-1)?.distanceM;
    return { employee, day, photos: photoPunchIds[today] ?? {}, flags: [...flags], lastDistance };
  });

  const inNow = items.filter((i) => i.day.inAt && !i.day.outAt).length;
  const late = items.filter((i) => i.day.lateMinutes > settings.graceMinutes).length;
  const notIn = items.filter((i) => i.day.status === "pending" || i.day.status === "absent").length;

  return (
    <>
      <PageTitle title="Today" sub={dateLabel(today)} />

      {settings.lat == null && (
        <Card className="mb-6 border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            <b>Set your shop location first.</b> Staff can&apos;t punch until you do.{" "}
            <Link href="/admin/settings" className="underline">
              Go to Settings →
            </Link>
          </p>
        </Card>
      )}
      {rows.length === 0 && (
        <Card className="mb-6">
          <p className="text-sm text-slate-600">
            No staff yet.{" "}
            <Link href="/admin/staff/new" className="font-medium text-slate-900 underline">
              Add your first employee →
            </Link>
          </p>
        </Card>
      )}

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Inside now" value={inNow} tone="text-emerald-700" />
        <Stat label="Late today" value={late} tone="text-amber-700" />
        <Stat label="Not in / absent" value={notIn} tone="text-red-700" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ employee: e, day, photos, flags, lastDistance }) => (
          <Card key={e.id} className="flex gap-4">
            <Photo id={photos.in} size={56} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/admin/report/${e.id}`} className="truncate font-medium text-slate-900 hover:underline">
                  {e.name}
                </Link>
                <Chip status={day.status} edited={day.overridden} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Shift {formatHHMM(e.shiftStart)} – {formatHHMM(e.shiftEnd)}
              </p>
              <p className="mt-2 text-sm text-slate-700">
                In <b>{formatTimeIST(day.inAt)}</b> · Out <b>{formatTimeIST(day.outAt)}</b>
              </p>
              {(flags.length > 0 || lastDistance != null) && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {flags.map((f) => (
                    <span key={f} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                      {f}
                    </span>
                  ))}
                  {lastDistance != null && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{lastDistance} m away</span>
                  )}
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${tone}`}>{value}</p>
    </Card>
  );
}
