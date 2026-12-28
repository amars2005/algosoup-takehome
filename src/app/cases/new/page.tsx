import type { Metadata } from "next";
import { CaseForm } from "@/components/CaseForm";
import { SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/queries";

export const metadata: Metadata = { title: "Start a case" };

export default async function NewCase() {
  const user = await requireUser("/cases/new");
  return (
    <>
      <SiteHeader signedInAs={user.email} />
      <main className="mx-auto w-full max-w-[1120px] px-4 pt-6">
        <h1 className="text-[32px]">Start a case</h1>
        <p className="mt-2 mb-6">Your tenant sees nothing until you&apos;ve added the deductions and sent it.</p>
        <div className="sheet"><CaseForm /></div>
      </main>
    </>
  );
}
