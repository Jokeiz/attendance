import { getSettings, listHolidays } from "@/lib/data";
import { requireOwnerPage } from "@/lib/auth";
import { dateLabel } from "@/lib/time";
import { waConfigured } from "@/lib/whatsapp";
import { addHolidayAction, removeHolidayAction, saveSettingsAction } from "../../actions";
import { CopyButton, LocationFields } from "../../client";
import { btnCls, btnGhostCls, Card, getOrigin, inputCls, PageTitle } from "../../ui";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireOwnerPage();
  const [{ saved }, s, holidays, origin] = await Promise.all([searchParams, getSettings(), listHolidays(), getOrigin()]);
  const wa = waConfigured();

  return (
    <>
      <PageTitle title="Settings" sub={saved ? "✓ Saved" : undefined} />

      <form action={saveSettingsAction} className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">Work location</h2>
          <p className="mt-1 text-sm text-slate-500">Staff can only punch when their phone&apos;s GPS is within the radius.</p>
          <div className="mt-4 grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Business name">
                <input name="businessName" defaultValue={s.businessName} className={inputCls} />
              </Field>
              <Field label="Location name">
                <input name="locationName" defaultValue={s.locationName} className={inputCls} />
              </Field>
            </div>
            <LocationFields lat={s.lat} lng={s.lng} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Allowed radius (m)" hint="100–150 m works for most shops; indoor GPS drifts">
                <input name="radiusM" type="number" min={30} max={2000} defaultValue={s.radiusM} className={inputCls} />
              </Field>
              <Field label="Reject GPS worse than (m)">
                <input name="maxAccuracyM" type="number" min={20} max={1000} defaultValue={s.maxAccuracyM} className={inputCls} />
              </Field>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold text-slate-900">Attendance & salary rules</h2>
          <div className="mt-4 grid gap-4">
            <Field label="Grace period (minutes)" hint="Arriving later than in-time + this = half day">
              <input name="graceMinutes" type="number" min={0} defaultValue={s.graceMinutes} className={inputCls} />
            </Field>
            <Check name="absentIfVeryLate" on={s.absentIfVeryLate} label="Arriving after half the shift is over = absent" />
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <Check name="earlyLeaveHalfDay" on={s.earlyLeaveHalfDay} label="Leaving early = half day" />
              <label className="flex items-center gap-2 text-sm text-slate-600">
                grace
                <input name="earlyGraceMinutes" type="number" min={0} defaultValue={s.earlyGraceMinutes} className={`${inputCls} w-20`} />
                min
              </label>
            </div>
            <Check name="missingOutHalfDay" on={s.missingOutHalfDay} label="Forgot to punch out = half day" />
            <Check name="leavesCoverHalfDays" on={s.leavesCoverHalfDays} label="Paid leaves can also cancel half-day cuts" />
            <Field label="Per-day salary =">
              <select name="salaryDivisor" defaultValue={s.salaryDivisor} className={inputCls}>
                <option value="calendar">Monthly salary ÷ days in that month (28–31)</option>
                <option value="working">Monthly salary ÷ working days in that month</option>
                <option value="30">Monthly salary ÷ 30</option>
                <option value="26">Monthly salary ÷ 26</option>
              </select>
            </Field>
            <Field label="Keep selfies for (days)">
              <input name="photoRetentionDays" type="number" min={7} max={730} defaultValue={s.photoRetentionDays} className={inputCls} />
            </Field>
          </div>
        </Card>

        <div className="lg:col-span-2">
          <button className={btnCls}>Save settings</button>
        </div>
      </form>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">Holidays</h2>
          <p className="mt-1 text-sm text-slate-500">Paid days off for everyone (Diwali, Holi…). No punch needed.</p>
          <form action={addHolidayAction} className="mt-4 flex flex-wrap gap-2">
            <input name="day" type="date" required className={`${inputCls} w-auto`} />
            <input name="name" placeholder="Name (e.g. Holi)" className={`${inputCls} w-auto flex-1`} />
            <button className={btnGhostCls}>Add</button>
          </form>
          <ul className="mt-4 divide-y divide-slate-100">
            {holidays.map((h) => (
              <li key={h.day} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <b className="font-medium">{dateLabel(h.day)} {h.day.slice(0, 4)}</b> · {h.name}
                </span>
                <form action={removeHolidayAction}>
                  <input type="hidden" name="day" value={h.day} />
                  <button className="text-xs text-red-600 hover:underline">Remove</button>
                </form>
              </li>
            ))}
            {holidays.length === 0 && <li className="py-2 text-sm text-slate-400">None added.</li>}
          </ul>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            WhatsApp bot
            <span className={`rounded-full px-2 py-0.5 text-xs ${wa ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
              {wa ? "Connected" : "Not connected"}
            </span>
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Optional. Without it, staff use their personal links. With it, they message your business number and get a one-time link back.
          </p>
          <div className="mt-4 space-y-2 text-sm">
            <p className="text-slate-600">Webhook URL to paste in Meta:</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-slate-100 px-2 py-1 text-xs">{origin}/api/whatsapp</code>
              <CopyButton text={`${origin}/api/whatsapp`} label="Copy" />
            </div>
            <p className="pt-2 text-xs text-slate-500">
              Set these environment variables: <code>WHATSAPP_TOKEN</code>, <code>WHATSAPP_PHONE_NUMBER_ID</code>,{" "}
              <code>WHATSAPP_VERIFY_TOKEN</code>, <code>WHATSAPP_APP_SECRET</code>. Steps are in the README.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function Check({ name, on, label }: { name: string; on: boolean; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
      <input type="checkbox" name={name} defaultChecked={on} className="h-4 w-4 accent-slate-900" />
      {label}
    </label>
  );
}
