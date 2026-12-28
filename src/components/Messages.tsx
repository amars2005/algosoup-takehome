"use client";

import { useActionState } from "react";
import { sendMessage } from "@/lib/actions";
import { Field, FormResult, SubmitButton } from "./Form";

export function MessageForm({ caseId }: { caseId: string }) {
  const [state, action] = useActionState(sendMessage, null);
  return (
    <form action={action} noValidate className="mt-4 grid gap-3">
      <input type="hidden" name="case_id" value={caseId} />
      <Field label="Write a message" name="body" multiline maxLength={2000} state={state} />
      <div><SubmitButton main={false}>Send message</SubmitButton></div>
      <FormResult state={state} />
    </form>
  );
}
