"use client";

import { useActionState } from "react";
import { addDeduction, removeDeduction } from "@/lib/actions";
import { CATEGORIES } from "@/lib/copy";
import { Field, FormResult, SubmitButton } from "./Form";

export function DeductionForm({ caseId }: { caseId: string }) {
  const [state, action] = useActionState(addDeduction, null);
  return (
    <form action={action} noValidate className="grid gap-4">
      <h2 className="text-[22px]">Add a deduction</h2>
      <input type="hidden" name="case_id" value={caseId} />
      <Field label="Type" name="category" state={state} initial="cleaning" options={Object.entries(CATEGORIES)} />
      <Field label="What is it for?" name="title" state={state} maxLength={120} hint="For example: carpet clean, living room" />
      <Field label="Why are you deducting it?" name="reason" state={state} multiline maxLength={2000} />
      <Field label="Amount" name="amount" state={state} money />
      <FormResult state={state} />
      <div><SubmitButton main={false}>Add deduction</SubmitButton></div>
    </form>
  );
}

export function RemoveDeduction({ caseId, id, title }: { caseId: string; id: string; title: string }) {
  const [state, action] = useActionState(removeDeduction, null);
  return (
    <form action={action}>
      <input type="hidden" name="case_id" value={caseId} />
      <input type="hidden" name="deduction_id" value={id} />
      <button className="text-button">Remove<span className="sr-only"> {title}</span></button>
      <FormResult state={state} />
    </form>
  );
}
