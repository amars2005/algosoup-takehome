import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { CaseAside, SettledNextSteps } from "@/components/CaseAside";
import { CaseForm } from "@/components/CaseForm";
import { DemoSwitch } from "@/components/DemoButtons";
import { DeductionForm } from "@/components/DraftForms";
import { InviteLink, SendCase } from "@/components/Invite";
import { RefreshCase } from "@/components/RefreshCase";
import { SiteHeader } from "@/components/SiteHeader";
import { Statement } from "@/components/Statement";
import { headline, roleOf, sums, turnLine, waitingOn, type Case } from "@/lib/case";
import { isDemoEmail } from "@/lib/demo";
import { formatPence, penceToInput } from "@/lib/money";
import { getCase, requireUser } from "@/lib/queries";

export const metadata: Metadata = { title: "Case" };

/** The link from this browser, unless a newer one has replaced it. */
async function savedInviteToken(c: Case) {
  const token = (await cookies()).get(`invite-${c.id}`)?.value;
  if (!token) return null;
  return createHash("sha256").update(token).digest("hex") === c.invite_token_hash ? token : null;
}

/** The full address the tenant opens, on whichever host this page was served from. */
async function inviteUrl(token: string) {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || "http";
  return `${proto}://${h.get("host")}/invite/${token}`;
}

export default async function CasePage({ params }: PageProps<"/cases/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/cases/${id}`);
  const c = await getCase(id);
  const role = roleOf(c, user.id);
  const mine = c.status === "open" ? waitingOn(c, role) : [];
  const inviting = role === "landlord" && c.status === "open" && !c.tenant_id;
  const token = inviting ? await savedInviteToken(c) : null;
  const demoCase = c.tenant_id && isDemoEmail(c.tenant_email, "tenant") && isDemoEmail(user.email, role);

  return (
    <>
      <SiteHeader signedInAs={user.email} />
      <main className="mx-auto w-full max-w-[1120px] px-4 pt-4">
        {demoCase && <DemoSwitch caseId={c.id} to={role === "tenant" ? "landlord" : "tenant"} />}
        <p className="break-words">{c.property_address}</p>
        <h1 className="mt-1 max-w-[32ch] text-2xl sm:text-[32px]">{headline(c, role)}</h1>
        <p className="mt-2 mb-8 text-lg">
          {turnLine(c, role)} {mine.length > 0 && <a href={`#item-${mine[0].id}`}>{mine.length === 1 ? "Go to it" : "Go to the first"}</a>}
        </p>

        {inviting && <InviteLink caseId={c.id} token={token} url={token ? await inviteUrl(token) : ""} />}
        {c.status === "settled" && <SettledNextSteps c={c} />}

        {c.status === "draft" ? (
          <div className="grid items-start gap-8 lg:grid-cols-[2fr_1fr]">
            <div className="sheet">
              <Statement c={c} role={role} />
              {c.deductions.length > 0 && (
                <div className="mt-8">
                  <SendCase caseId={c.id} claiming={formatPence(sums(c).open)} deposit={formatPence(c.deposit_pence)} />
                </div>
              )}
              <details className="mt-8">
                <summary className="min-h-11 py-2 font-semibold">Edit case details</summary>
                <div className="mt-3">
                  <CaseForm caseId={c.id} initial={{ ...textFields(c), deposit: penceToInput(c.deposit_pence) }} />
                </div>
              </details>
            </div>
            <DeductionForm caseId={c.id} />
          </div>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[2fr_1fr]">
            <div className="sheet"><Statement c={c} role={role} /></div>
            <CaseAside c={c} userId={user.id} />
          </div>
        )}
        <RefreshCase />
      </main>
    </>
  );
}

const textFields = ({ property_address, tenancy_start, tenancy_end, scheme, scheme_reference, tenant_email }: Case) => ({
  property_address, tenancy_start, tenancy_end, scheme, scheme_reference, tenant_email,
});
