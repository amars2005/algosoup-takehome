import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { roleOf, turnLine } from "@/lib/case";
import { formatPence } from "@/lib/money";
import { getCases, requireUser } from "@/lib/queries";

export const metadata: Metadata = { title: "My cases" };

export default async function Cases() {
  const user = await requireUser("/cases");
  const cases = await getCases();
  return (
    <>
      <SiteHeader signedInAs={user.email} />
      <main className="mx-auto w-full max-w-[1120px] px-4 pt-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[32px]">My cases</h1>
          {cases.length > 0 && <Link href="/cases/new" className="button button-main">Start a case</Link>}
        </div>
        {cases.length === 0 ? (
          <div className="sheet grid justify-items-start gap-4">
            <p className="max-w-[60ch]">
              No cases yet. If you&apos;re a landlord, start one with the deposit details. If you&apos;re a tenant, open
              the link your landlord sent you.
            </p>
            <Link href="/cases/new" className="button button-main">Start a case</Link>
          </div>
        ) : (
          <ul className="sheet grid gap-6">
            {cases.map((c) => {
              const role = roleOf(c, user.id);
              return (
                <li key={c.id} className="grid sm:grid-cols-[1fr_auto] sm:gap-x-6">
                  <Link href={`/cases/${c.id}`} className="py-2 text-lg font-semibold break-words">{c.property_address}</Link>
                  <span className="tabular-nums sm:py-2">{formatPence(c.deposit_pence)} deposit</span>
                  <span>{turnLine(c, role)}</span>
                  <span className="text-soft">You&apos;re the {role}</span>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
