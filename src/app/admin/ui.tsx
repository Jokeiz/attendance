import { headers } from "next/headers";
import type { DayStatus } from "@/lib/rules";

export const STATUS: Record<DayStatus, { label: string; cls: string }> = {
  present: { label: "Present", cls: "bg-emerald-100 text-emerald-800" },
  half: { label: "Half day", cls: "bg-amber-100 text-amber-800" },
  absent: { label: "Absent", cls: "bg-red-100 text-red-800" },
  off: { label: "Weekly off", cls: "bg-slate-100 text-slate-600" },
  holiday: { label: "Holiday", cls: "bg-violet-100 text-violet-800" },
  excused: { label: "Paid off", cls: "bg-sky-100 text-sky-800" },
  pending: { label: "Not in yet", cls: "bg-slate-100 text-slate-500" },
  upcoming: { label: "—", cls: "text-slate-300" },
  before_join: { label: "Before joining", cls: "bg-slate-100 text-slate-400" },
};

export function Chip({ status, edited }: { status: DayStatus; edited?: boolean }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>
      {s.label}
      {edited && <span title="Changed by you">✎</span>}
    </span>
  );
}

export const rupees = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: n % 1 ? 2 : 0 });

export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  // let callers override the default background / border colour / padding
  const bg = /(^|\s)bg-/.test(className) ? "" : "bg-white";
  const border = /(^|\s)border-(?!0)[a-z]+-\d/.test(className) ? "" : "border-slate-200";
  const pad = /(^|\s)p-\d/.test(className) ? "" : "p-5";
  return <div className={`rounded-2xl border ${border} ${bg} ${pad} ${className}`}>{children}</div>;
}

export function PageTitle({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Photo({ id, size = 40 }: { id?: number; size?: number }) {
  if (!id)
    return <div style={{ width: size, height: size }} className="shrink-0 rounded-full bg-slate-100" />;
  return (
    <a href={`/api/admin/photo/${id}`} target="_blank" rel="noreferrer" className="shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/admin/photo/${id}`}
        alt="Selfie"
        width={size}
        height={size}
        loading="lazy"
        style={{ width: size, height: size }}
        className="rounded-full object-cover ring-1 ring-slate-200"
      />
    </a>
  );
}

export async function getOrigin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";
export const btnCls =
  "inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800";
export const btnGhostCls =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";
