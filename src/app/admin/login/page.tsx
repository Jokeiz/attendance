import { redirect } from "next/navigation";
import { isOwner, ownerConfigured } from "@/lib/auth";
import { databaseMissing } from "@/lib/db";

export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  wrong: "Wrong password.",
  short: "Use at least 8 characters.",
  mismatch: "The two passwords don't match.",
  exists: "An owner password was already set. Log in with it.",
};

const input = "mt-3 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-slate-900";
const button = "mt-4 w-full rounded-lg bg-slate-900 py-2.5 font-medium text-white hover:bg-slate-800";

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;

  if (databaseMissing()) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold text-slate-900">One step left: connect a database</h1>
        <p className="mt-2 text-sm text-slate-600">The app is live but has nowhere to save staff and punches yet.</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Open this project in your Vercel dashboard and go to the <b>Storage</b> tab.</li>
          <li>
            Click <b>Create Database</b>, choose <b>Neon</b> (Postgres), pick the <b>Free</b> plan and the region closest to you
            (Mumbai or Singapore).
          </li>
          <li>
            Connect it to this project (keep <b>Production</b> ticked), then go to <b>Deployments</b> and click{" "}
            <b>Redeploy</b> on the latest one.
          </li>
        </ol>
        <p className="mt-4 text-xs text-slate-400">Tables are created automatically. Come back here after the redeploy.</p>
      </Shell>
    );
  }

  if (await isOwner()) redirect("/admin");
  const configured = await ownerConfigured();

  if (!configured) {
    return (
      <Shell>
        <form action="/api/admin/setup" method="post">
          <h1 className="text-xl font-semibold text-slate-900">Set your owner password</h1>
          <p className="mt-1 text-sm text-slate-500">
            First-time setup. Only someone with this password can see attendance, absents and salary deductions.
          </p>
          <input type="password" name="password" required minLength={8} autoFocus placeholder="New password (8+ characters)" className={`${input} mt-6`} />
          <input type="password" name="confirm" required minLength={8} placeholder="Type it again" className={input} />
          {e && ERR[e] && <p className="mt-2 text-sm text-red-600">{ERR[e]}</p>}
          <button className={button}>Save & continue</button>
        </form>
      </Shell>
    );
  }

  return (
    <Shell>
      <form action="/api/admin/login" method="post">
        <h1 className="text-xl font-semibold text-slate-900">Owner login</h1>
        <p className="mt-1 text-sm text-slate-500">Attendance, absents and salary deductions are visible only here.</p>
        <input type="password" name="password" autoFocus required placeholder="Password" className={`${input} mt-6`} />
        {e && ERR[e] && <p className="mt-2 text-sm text-red-600">{ERR[e]}</p>}
        <button className={button}>Log in</button>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">{children}</div>
    </main>
  );
}
