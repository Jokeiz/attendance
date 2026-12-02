import Link from "next/link";
import { requireOwnerPage } from "@/lib/auth";
import { Card, PageTitle } from "../../../ui";
import EmployeeForm from "../EmployeeForm";

export default async function NewEmployee() {
  await requireOwnerPage();
  return (
    <>
      <Link href="/admin/staff" className="text-sm text-slate-500 hover:underline">
        ← Staff
      </Link>
      <PageTitle title="Add employee" />
      <Card className="max-w-3xl">
        <EmployeeForm />
      </Card>
    </>
  );
}
