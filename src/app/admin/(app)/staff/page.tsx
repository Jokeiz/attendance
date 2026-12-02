import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { listEmployees } from "@/lib/data";
import { formatHHMM, WEEKDAYS } from "@/lib/time";
import { waConfigured } from "@/lib/whatsapp";
import { CopyButton } from "../../client";
import { btnCls, Card, fmtNum, getOrigin, PageTitle, rupees } from "../../ui";

export const dynamic = "force-dynamic";

export default async function Staff() {
  await requireOwnerPage();
  const [all, origin] = await Promise.all([listEmployees(true), getOrigin()]);
  const active = all.filter((e) => e.active);
  const inactive = all.filter((e) => !e.active);
  const wa = waConfigured();

  return (
    <>
      <PageTitle
        title="Staff"
        sub={`${active.length} active`}
        right={
          <Link href="/admin/staff/new" className={btnCls}>
            + Add employee
          </Link>
        }
      />

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="bg-slate-900 text-slate-100">
          <h2 className="font-semibold text-white">Link for your staff WhatsApp group</h2>
          <p className="mt-1 text-sm text-slate-300">
            Pin this one link in the group. It works for everyone: each phone remembers who it belongs to after the person
            opens their personal link (below) once.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-white/10 px-2 py-1.5 text-xs text-white">{origin}/punch</code>
            <CopyButton text={`${origin}/punch`} label="Copy" className="border-white/30 text-white hover:bg-white/10" />
            <a
              className="rounded-md border border-white/30 px-2 py-1 text-xs font-medium text-white hover:bg-white/10"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`Attendance: tap here at work to punch in/out (location + selfie)\n${origin}/punch`)}`}
            >
              Share to group
            </a>
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-900">How staff punch</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>Once: send each person their personal link (button below) and ask them to open it.</li>
            <li>Every day: they tap the group link at work, allow location, take a selfie. Done.</li>
            {wa && <li>They can also message your WhatsApp business number to get a one-time link.</li>}
          </ol>
          <p className="mt-2 text-xs text-slate-400">Punching only works within the radius you set, and needs a live selfie.</p>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-3 py-3">WhatsApp</th>
              <th className="px-3 py-3 text-right">Salary</th>
              <th className="px-3 py-3">Shift</th>
              <th className="px-3 py-3 text-right">Leaves/mo</th>
              <th className="px-3 py-3">Weekly off</th>
              <th className="px-3 py-3">Personal punch link</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {active.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3 font-medium text-slate-900">{e.name}</td>
                <td className="px-3 py-3 tabular-nums text-slate-600">{e.phone ? `+${e.phone}` : "—"}</td>
                <td className="px-3 py-3 text-right tabular-nums">{rupees(e.salary)}</td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                  {formatHHMM(e.shiftStart)} – {formatHHMM(e.shiftEnd)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{fmtNum(e.paidLeaves)}</td>
                <td className="px-3 py-3 text-slate-600">{e.weeklyOff.map((d) => WEEKDAYS[d]).join(", ") || "none"}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1.5">
                    <CopyButton text={`${origin}/p/${e.punchToken}`} />
                    {e.phone && (
                      <a
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        target="_blank"
                        rel="noreferrer"
                        href={`https://wa.me/${e.phone}?text=${encodeURIComponent(
                          `Hi ${e.name.split(" ")[0]}, open this attendance link once on your phone to set it up:\n${origin}/p/${e.punchToken}\n\nAfter that you can punch from the link pinned in our staff group. Don't share this link.`,
                        )}`}
                      >
                        Send on WhatsApp
                      </a>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/staff/${e.id}`} className="text-sm text-slate-600 hover:underline">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {active.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  No staff yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      {inactive.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-2 text-sm font-medium text-slate-500">Removed (history kept)</h2>
          <div className="flex flex-wrap gap-2">
            {inactive.map((e) => (
              <Link key={e.id} href={`/admin/staff/${e.id}`} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-500">
                {e.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
