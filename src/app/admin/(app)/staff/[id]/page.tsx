import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { notFound } from "next/navigation";
import { getEmployee } from "@/lib/data";
import { resetDeviceAction, resetLinkAction, setActiveAction } from "../../../actions";
import { CopyButton } from "../../../client";
import { btnGhostCls, Card, getOrigin, PageTitle } from "../../../ui";
import EmployeeForm from "../EmployeeForm";

export const dynamic = "force-dynamic";

export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  await requireOwnerPage();
  const { id } = await params;
  const [e, origin] = await Promise.all([getEmployee(Number(id)), getOrigin()]);
  if (!e) notFound();
  const link = `${origin}/p/${e.punchToken}`;

  return (
    <>
      <Link href="/admin/staff" className="text-sm text-slate-500 hover:underline">
        ← Staff
      </Link>
      <PageTitle title={e.name} sub={e.active ? undefined : "Removed: can't punch, history kept"} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <EmployeeForm e={e} />
        </Card>
        <div className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold text-slate-900">Personal punch link</h2>
            <p className="mt-1 break-all text-xs text-slate-500">{link}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton text={link} />
              <form action={resetLinkAction}>
                <input type="hidden" name="id" value={e.id} />
                <button className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Make new link
                </button>
              </form>
            </div>
            <p className="mt-2 text-xs text-slate-400">Making a new link stops the old one working (use if it was shared).</p>
          </Card>
          <Card>
            <h2 className="text-sm font-semibold text-slate-900">Phone lock</h2>
            <p className="mt-1 text-xs text-slate-500">
              {e.deviceId
                ? "Locked to the first phone they punched from. Punches from any other phone get flagged."
                : "Not locked yet. It locks to the first phone they punch from."}
            </p>
            {e.deviceId && (
              <form action={resetDeviceAction} className="mt-3">
                <input type="hidden" name="id" value={e.id} />
                <button className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Reset (new phone)
                </button>
              </form>
            )}
          </Card>
          <Card>
            <form action={setActiveAction}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="active" value={e.active ? "0" : "1"} />
              <button className={`${btnGhostCls} ${e.active ? "text-red-700" : ""}`}>
                {e.active ? "Remove employee" : "Bring back employee"}
              </button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
