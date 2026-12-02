import { getSettings } from "@/lib/data";
import { requireOwnerPage } from "@/lib/auth";
import { NavLinks } from "../client";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireOwnerPage();
  const s = await getSettings();
  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
              {s.businessName.slice(0, 1).toUpperCase()}
            </span>
            <span className="font-semibold text-slate-900">{s.businessName}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
              Owner only
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NavLinks />
            <form action="/api/admin/logout" method="post">
              <button className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
