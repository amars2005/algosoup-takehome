"use client";

import { useActionState } from "react";
import { saveDetails } from "@/lib/actions";
import { SCHEMES } from "@/lib/copy";
import { Field, FormResult, SubmitButton } from "./Form";

export function CaseForm({ caseId, initial = {} }: { caseId?: string; initial?: Record<string, string> }) {
  const [state, action] = useActionState(saveDetails, null);
  const field = (name: string) => ({ name, state, initial: initial[name] });
  return (
    <form action={action} noValidate className="grid max-w-xl gap-5">
      {caseId && <input type="hidden" name="case_id" value={caseId} />}
      <Field label="Property address" maxLength={300} {...field("property_address")} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tenancy started" type="date" {...field("tenancy_start")} />
        <Field label="Tenancy ended" type="date" {...field("tenancy_end")} />
      </div>
      <Field label="Deposit amount" money {...field("deposit")} />
      <Field label="Protected by" {...field("scheme")}
        options={[["", "Choose a scheme"], ...Object.entries(SCHEMES).map(([k, s]) => [k, s.name] as [string, string])]} />
      <Field label="Scheme reference" maxLength={100} {...field("scheme_reference")}
        hint="On the certificate the scheme gave you." />
      <Field label="Tenant's email" type="email" {...field("tenant_email")}
        hint="We won't email them. You'll get a link to send." />
      <FormResult state={state} />
      <div><SubmitButton>{caseId ? "Save details" : "Save and add deductions"}</SubmitButton></div>
    </form>
  );
}
