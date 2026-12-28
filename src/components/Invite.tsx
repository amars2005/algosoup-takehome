"use client";

import { useActionState, useState } from "react";
import { sendCase } from "@/lib/actions";
import { FormResult, SubmitButton } from "./Form";

export function SendCase({ caseId, claiming, deposit }: { caseId: string; claiming: string; deposit: string }) {
  const [state, action] = useActionState(sendCase, null);
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return <button className="button button-main" onClick={() => setConfirming(true)}>Send to tenant</button>;
  }
  return (
    <form action={action} className="grid gap-4 panel">
      <input type="hidden" name="case_id" value={caseId} />
      <div>
        <h2 className="text-[22px]">Send this case?</h2>
        <p>
          You&apos;re claiming {claiming} of the {deposit} deposit. After sending, you can&apos;t add items or
          raise an amount.
        </p>
      </div>
      <FormResult state={state} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton>Send to tenant</SubmitButton>
        <button type="button" className="button" onClick={() => setConfirming(false)}>Go back</button>
      </div>
    </form>
  );
}

export function InviteLink({ caseId, token }: { caseId: string; token: string | null }) {
  const [state, action] = useActionState(sendCase, null);
  const [copied, setCopied] = useState("");
  return (
    <section className="sheet mb-6 grid gap-3">
      <h2 className="text-[22px]">Send this link to your tenant</h2>
      <p className="max-w-[65ch]">
        They&apos;ll create an account to see the case. The first person to open the case with this link
        becomes the tenant, so only send it to them.
      </p>
      {token ? (
        <div>
          <button
            type="button"
            className="button button-main"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${location.origin}/invite/${token}`);
                setCopied("Link copied.");
              } catch {
                setCopied("Your browser blocked copying. Press and hold the link below, or right-click it, to copy it.");
              }
            }}
          >
            Copy link
          </button>
          <p role="status" className="mt-2 min-h-6 font-semibold">{copied}</p>
          <a href={`/invite/${token}`} className="break-all text-sm">/invite/{token}</a>
        </div>
      ) : (
        <p>The link was only shown in the browser you sent the case from.</p>
      )}
      <form action={action}>
        <input type="hidden" name="case_id" value={caseId} />
        <p className="text-sm text-soft">Lost the link? If you create a new one, the old one stops working.</p>
        <button className="text-button">Create a new link</button>
        <FormResult state={state?.error ? state : null} />
      </form>
    </section>
  );
}
