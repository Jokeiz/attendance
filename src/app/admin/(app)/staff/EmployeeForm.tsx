import type { Employee } from "@/lib/data";
import { WEEKDAYS } from "@/lib/time";
import { saveEmployeeAction } from "../../actions";
import { btnCls, inputCls } from "../../ui";

export default function EmployeeForm({ e }: { e?: Employee }) {
  const off = e?.weeklyOff ?? [0];
  return (
    <form action={saveEmployeeAction} className="grid gap-4 sm:grid-cols-2">
      {e && <input type="hidden" name="id" value={e.id} />}
      <Field label="Full name">
        <input name="name" required defaultValue={e?.name} className={inputCls} />
      </Field>
      <Field label="WhatsApp number" hint="10-digit mobile; used to recognise them on WhatsApp">
        <input name="phone" inputMode="tel" defaultValue={e?.phone ?? ""} placeholder="98765 43210" className={inputCls} />
      </Field>
      <Field label="Monthly salary (₹)">
        <input name="salary" type="number" min={0} step="1" required defaultValue={e?.salary} className={inputCls} />
      </Field>
      <Field label="Paid leaves allowed per month">
        <input name="paidLeaves" type="number" min={0} step="0.5" required defaultValue={e?.paidLeaves ?? 2} className={inputCls} />
      </Field>
      <Field label="In time">
        <input name="shiftStart" type="time" required defaultValue={e?.shiftStart ?? "10:00"} className={inputCls} />
      </Field>
      <Field label="Out time" hint="If it's after midnight (e.g. 01:00), that's handled">
        <input name="shiftEnd" type="time" required defaultValue={e?.shiftEnd ?? "19:00"} className={inputCls} />
      </Field>
      <Field label="Weekly off" hint="Paid day off, no punch needed">
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input type="checkbox" name="weeklyOff" value={i} defaultChecked={off.includes(i)} className="peer sr-only" />
              <span className="inline-block rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-600 peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white">
                {d}
              </span>
            </label>
          ))}
        </div>
      </Field>
      <Field label="Joining date" hint="Optional; days before it are unpaid">
        <input name="joinedOn" type="date" defaultValue={e?.joinedOn ?? ""} className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <button className={btnCls}>{e ? "Save changes" : "Add employee"}</button>
      </div>
    </form>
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
