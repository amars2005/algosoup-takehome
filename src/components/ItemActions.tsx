"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { actOnDeduction } from "@/lib/actions";
import type { Deduction, Role } from "@/lib/case";
import { formatPence, penceToInput } from "@/lib/money";
import { Field, FormResult, SubmitButton } from "./Form";

type Action = "accept" | "counter" | "dispute" | "revise" | "withdraw";
type Props = { caseId: string; item: Deduction; role: Role; other: string; joined: boolean };

// Reached when the item moved on while someone was answering, so the message must outlive the form.
const MOVED_ON = ["stale", "not_your_turn", "locked"];

export function ItemActions({ caseId, item, role, other, joined }: Props) {
  const [state, action] = useActionState(actOnDeduction, null);
  const [open, setOpen] = useState<{ action: Action; version: number } | null>(null);
  const panel = useRef<HTMLFormElement>(null);
  const lastButton = useRef<HTMLButtonElement>(null);
  // An answer raises the version, which closes the form it was given in.
  const current = open?.version === item.version ? open.action : null;

  useEffect(() => {
    if (current) panel.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, h4")?.focus();
  }, [current]);

  const claim = formatPence(item.amount_pence);
  const offer = item.tenant_amount_pence ?? 0;
  const accepted = role === "tenant" ? claim : formatPence(offer);

  const buttons: [Action, string][] =
    role === "tenant"
      ? item.status === "proposed"
        ? [["accept", `Accept ${claim}`], ["counter", "Offer a lower amount"], ["dispute", "Dispute the whole item"]]
        : []
      : item.status === "disputed"
        ? [
            ...(offer > 0 ? [["accept", `Accept ${accepted}`] as [Action, string]] : []),
            ["revise", "Reply with an amount"],
            ["withdraw", "Withdraw this item"],
          ]
        : item.status === "proposed"
          ? [["withdraw", "Withdraw this item"]]
          : [];

  const waiting =
    role === "tenant" && item.status === "disputed"
      ? `Waiting for ${other} to answer ${offer > 0 ? `your ${formatPence(offer)} offer` : "your dispute"}.`
      : role === "landlord" && item.status === "proposed" && joined
        ? `Waiting for ${other} to answer.`
        : null;

  const visible =
    state && (state.version === item.version || MOVED_ON.includes(state.code ?? "")) ? state : null;

  const submit: Record<Action, string> = {
    accept: `Accept ${accepted}`,
    counter: "Send offer",
    dispute: "Send dispute",
    revise: "Send reply",
    withdraw: "Withdraw item",
  };

  return (
    <div className="mt-3 grid gap-3">
      {waiting && <p className="text-soft">{waiting}</p>}
      {/* Equal weight, because accepting is final and the app doesn't take sides. */}
      {!current && buttons.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {buttons.map(([name, label]) => (
            <button
              key={name}
              type="button"
              className="button"
              onClick={(e) => {
                lastButton.current = e.currentTarget;
                setOpen({ action: name, version: item.version });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {current && (
        <form ref={panel} action={action} noValidate className="grid gap-4 panel">
          <input type="hidden" name="case_id" value={caseId} />
          <input type="hidden" name="deduction_id" value={item.id} />
          <input type="hidden" name="version" value={item.version} />
          <input type="hidden" name="claim" value={item.amount_pence} />
          <input type="hidden" name="offer" value={offer} />
          <input type="hidden" name="other" value={other} />
          <input type="hidden" name="action" value={current} />
          {current === "accept" && (
            <div>
              <h4 tabIndex={-1} className="font-semibold">
                {role === "tenant" ? `Accept ${claim} for ${item.title}?` : `Accept ${other}'s offer of ${accepted}?`}
              </h4>
              <p>This item will be final and neither of you can change it here.</p>
            </div>
          )}
          {current === "withdraw" && (
            <div>
              <h4 tabIndex={-1} className="font-semibold">Withdraw {item.title}?</h4>
              <p>Nothing will be deducted for it, and you can&apos;t add it back.</p>
            </div>
          )}
          {current === "counter" && (
            <>
              <Field label="What would be fair?" name="amount" money state={visible} hint={`Less than ${claim}.`} />
              <Field label="Why this amount?" name="note" multiline maxLength={2000} state={visible} />
            </>
          )}
          {current === "dispute" && (
            <Field label="Why shouldn't this be deducted?" name="note" multiline maxLength={2000} state={visible}
              hint="Mention anything that supports you, such as the check-in report." />
          )}
          {current === "revise" && (
            <>
              <Field label="Your amount" name="amount" money state={visible} initial={penceToInput(item.amount_pence)}
                hint={`You can keep it at ${claim} or lower it.`} />
              <Field label="Explain your amount" name="note" multiline maxLength={2000} state={visible} />
            </>
          )}
          <div className="flex flex-wrap gap-3">
            <SubmitButton>{submit[current]}</SubmitButton>
            <button
              type="button"
              className="button"
              onClick={() => {
                setOpen(null);
                requestAnimationFrame(() => lastButton.current?.focus());
              }}
            >
              Go back
            </button>
          </div>
        </form>
      )}
      <FormResult state={visible} />
    </div>
  );
}
