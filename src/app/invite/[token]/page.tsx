import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { SubmitButton } from "@/components/Form";
import { SiteHeader } from "@/components/SiteHeader";
import { claimInvite, signOut } from "@/lib/actions";
import { errorText } from "@/lib/copy";
import { getUser } from "@/lib/queries";
import { callFunction, createClient } from "@/lib/supabase";

// The URL contains the invite token, so it isn't sent to other sites or indexed.
export const metadata: Metadata = {
  title: "Your invite",
  referrer: "same-origin",
  robots: { index: false, follow: false },
};

type Invite =
  | { state: "ready"; landlord_name: string; property_address: string; tenant_email: string }
  | { state: "claimed" | "expired" | "invalid" };

export default async function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  const user = await getUser();
  // Looking at an invite never claims it, because chat and email apps open links to preview them.
  const { data: invite } = await callFunction<Invite>(await createClient(), "get-invite", { token });
  const state = invite?.state;
  const canOpen = state === "ready" || state === "claimed";

  return (
    <>
      <SiteHeader signedInAs={user?.email} />
      <main className="mx-auto grid w-full max-w-[1120px] gap-6 px-4 pt-6">
        <h1 className="max-w-[32ch] text-2xl sm:text-[32px]">
          {invite?.state === "ready"
            ? `${invite.landlord_name} has sent you the deposit details for ${invite.property_address}`
            : state === "claimed"
              ? "This link has already been used"
              : state === "expired"
                ? "This link has expired"
                : state === "invalid"
                  ? "This link doesn't work"
                  : "We couldn't check this link"}
        </h1>
        {typeof error === "string" && canOpen ? (
          <p role="alert" className="max-w-[65ch] font-semibold text-alert">{errorText(error)}</p>
        ) : (
          <p className="max-w-[65ch]">
            {state === "ready"
              ? `${user ? "Open the case" : "Create an account"} to see each deduction and answer it. Opening the case doesn't mean you agree to anything.`
              : state === "claimed"
                ? "If that was you, open the case with the same account. If not, tell your landlord."
                : state === "expired"
                  ? "Ask your landlord to create a new one."
                  : state === "invalid"
                    ? "Check that you copied all of it, or ask your landlord for a new one."
                    : "Reload the page to try again."}
          </p>
        )}
        {canOpen && (
          <div className="sheet">
            {user ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <form action={claimInvite}>
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton>Open this case as {user.email}</SubmitButton>
                </form>
                <form action={signOut}>
                  <input type="hidden" name="next" value={`/invite/${token}`} />
                  <button className="text-button">Use a different account</button>
                </form>
              </div>
            ) : (
              <AuthForm
                token={token}
                initialMode={state === "claimed" ? "sign-in" : "sign-up"}
                email={invite?.state === "ready" ? invite.tenant_email : undefined}
              />
            )}
          </div>
        )}
      </main>
    </>
  );
}
