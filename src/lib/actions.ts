"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { DeductionStatus, Role } from "./case";
import { AUTH_ERRORS, errorText } from "./copy";
import { demoCredentials, demoEnabled } from "./demo";
import { formatPence, parsePounds } from "./money";
import { callFunction, createClient } from "./supabase";

export type FormState = {
  ok?: string;
  error?: string;
  code?: string;
  field?: string;
  /** What was typed, because React clears a form after its action runs. */
  values?: Record<string, string>;
  /** The deduction version this result belongs to. */
  version?: number;
} | null;

const BAD_AMOUNT = "Enter an amount in pounds, like 45 or 45.50.";

function read(form: FormData) {
  const values: Record<string, string> = {};
  for (const [name, value] of form) {
    if (typeof value === "string" && name !== "password" && !name.startsWith("$")) {
      values[name] = value.trim();
    }
  }
  return values;
}

const localPath = (path = "") => (/^\/(?![/\\])/.test(path) ? path : "/cases");

// Accounts ---------------------------------------------------------------------

export async function authenticate(_: FormState, form: FormData): Promise<FormState> {
  const { mode, email = "", full_name = "", next, token } = read(form);
  const password = String(form.get("password") ?? "");
  const values = { mode, email, full_name };
  const signUp = mode === "sign-up";
  if (signUp && !full_name) return { error: "Enter your name.", field: "full_name", values };
  if (!email.includes("@")) return { error: "Enter your email address.", field: "email", values };
  if (password.length < (signUp ? 8 : 1)) {
    return {
      error: signUp ? "Use at least 8 characters." : "Enter your password.",
      field: "password",
      values,
    };
  }

  const supabase = await createClient();
  const { data, error } = signUp
    ? await supabase.auth.signUp({ email, password, options: { data: { full_name } } })
    : await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return {
      error: AUTH_ERRORS[error?.code ?? ""] ?? "We couldn't sign you in. Try again.",
      code: error?.code,
      values,
    };
  }
  if (token) return openInvite(token);
  redirect(localPath(next));
}

export async function claimInvite(form: FormData) {
  return openInvite(String(form.get("token") ?? ""));
}

async function openInvite(token: string): Promise<never> {
  const { data, error } = await callFunction<{ case_id: string }>(
    await createClient(), "claim-invite", { token },
  );
  redirect(data ? `/cases/${data.case_id}` : `/invite/${encodeURIComponent(token)}?error=${error!.code}`);
}

export async function signOut(form: FormData) {
  const supabase = await createClient();
  // 'local' leaves other people on the shared demo accounts signed in.
  await supabase.auth.signOut({ scope: "local" });
  const next = form.get("next");
  redirect(next ? localPath(String(next)) : "/");
}

export async function openDemo(form: FormData) {
  const role: Role = form.get("role") === "tenant" ? "tenant" : "landlord";
  const caseId = String(form.get("case_id") ?? "");
  if (!demoEnabled) redirect("/sign-in");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(demoCredentials(role));
  if (error) redirect("/sign-in?error=demo");
  if (caseId) redirect(`/cases/${encodeURIComponent(caseId)}`);

  const { data } = await supabase
    .from("cases")
    .select("id, deductions(status)")
    .eq("status", "open")
    .eq("tenant_email", demoCredentials("tenant").email.toLowerCase())
    .not("tenant_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(100);
  const cases = (data ?? []) as { id: string; deductions: { status: DeductionStatus }[] }[];
  const has = (c: (typeof cases)[number], status: DeductionStatus) =>
    c.deductions.some((d) => d.status === status);
  const ready = cases.find((c) => has(c, "proposed") && has(c, "disputed"));
  redirect(ready ? `/cases/${ready.id}` : "/cases");
}

// Drafts -----------------------------------------------------------------------

const CASE_FIELDS =
  "tenant_email, property_address, tenancy_start, tenancy_end, deposit_pence, scheme, scheme_reference";
type DraftItem = { category: string; title: string; reason: string; amount_pence: number };

/** save-case replaces the whole draft, so every edit starts from what is stored. */
async function loadDraft(caseId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cases")
    .select(`${CASE_FIELDS}, deductions(id, category, title, reason, amount_pence)`)
    .eq("id", caseId)
    .order("position", { referencedTable: "deductions" })
    .maybeSingle();
  if (!data) return null;
  const { deductions, ...details } = data as unknown as {
    deposit_pence: number;
    deductions: (DraftItem & { id: string })[];
  };
  return { supabase, details, deductions };
}

const withoutId = ({ category, title, reason, amount_pence }: DraftItem): DraftItem => ({
  category, title, reason, amount_pence,
});

const overDeposit = (total: number, deposit: number) =>
  `That brings deductions to ${formatPence(total)}, which is ${formatPence(total - deposit)} more than the deposit. Lower this amount or another item.`;

export async function saveDetails(_: FormState, form: FormData): Promise<FormState> {
  const values = read(form);
  const fail = (field: string, error: string): FormState => ({ field, error, values });
  if (!values.property_address) return fail("property_address", "Enter the property address.");
  if (!values.tenancy_start) return fail("tenancy_start", "Enter the start date.");
  if (!values.tenancy_end) return fail("tenancy_end", "Enter the end date.");
  if (values.tenancy_end < values.tenancy_start) {
    return fail("tenancy_end", "The end date must be after the start date.");
  }
  const deposit = parsePounds(values.deposit ?? "");
  if (!deposit) return fail("deposit", BAD_AMOUNT);
  if (!values.scheme) return fail("scheme", "Choose the scheme that protects the deposit.");
  if (!values.scheme_reference) return fail("scheme_reference", "Enter the scheme's reference.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.tenant_email ?? "")) {
    return fail("tenant_email", "Enter your tenant's email address.");
  }

  const draft = values.case_id ? await loadDraft(values.case_id) : null;
  if (values.case_id && !draft) return { error: errorText("not_found"), values };
  const deductions = (draft?.deductions ?? []).map(withoutId);
  const total = deductions.reduce((sum, d) => sum + d.amount_pence, 0);
  if (total > deposit) {
    return fail("deposit", `Your deductions already add up to ${formatPence(total)}. Remove some first.`);
  }

  const { data, error } = await callFunction<{ case_id: string }>(
    draft?.supabase ?? (await createClient()),
    "save-case",
    {
      ...(values.case_id && { case_id: values.case_id }),
      case: {
        tenant_email: values.tenant_email,
        property_address: values.property_address,
        tenancy_start: values.tenancy_start,
        tenancy_end: values.tenancy_end,
        deposit_pence: deposit,
        scheme: values.scheme,
        scheme_reference: values.scheme_reference,
      },
      deductions,
    },
  );
  if (error) return { error: errorText(error.code, error.message), code: error.code, values };
  revalidatePath(`/cases/${data.case_id}`);
  if (!values.case_id) redirect(`/cases/${data.case_id}`);
  return { ok: "Details saved." };
}

export async function addDeduction(_: FormState, form: FormData): Promise<FormState> {
  const values = read(form);
  const fail = (field: string, error: string): FormState => ({ field, error, values });
  if (!values.title) return fail("title", "Say what the deduction is for.");
  if (!values.reason) return fail("reason", "Explain why you're deducting this.");
  const amount = parsePounds(values.amount ?? "");
  if (!amount) return fail("amount", BAD_AMOUNT);

  const draft = await loadDraft(values.case_id);
  if (!draft) return { error: errorText("not_found"), values };
  const deductions = [
    ...draft.deductions.map(withoutId),
    { category: values.category, title: values.title, reason: values.reason, amount_pence: amount },
  ];
  const total = deductions.reduce((sum, d) => sum + d.amount_pence, 0);
  if (total > draft.details.deposit_pence) {
    return fail("amount", overDeposit(total, draft.details.deposit_pence));
  }
  const { error } = await callFunction(draft.supabase, "save-case", {
    case_id: values.case_id, case: draft.details, deductions,
  });
  if (error) return { error: errorText(error.code, error.message), code: error.code, values };
  revalidatePath(`/cases/${values.case_id}`);
  return { ok: `Added ${values.title}, ${formatPence(amount)}.` };
}

export async function removeDeduction(_: FormState, form: FormData): Promise<FormState> {
  const { case_id, deduction_id } = read(form);
  const draft = await loadDraft(case_id);
  if (!draft) return { error: errorText("not_found") };
  const { error } = await callFunction(draft.supabase, "save-case", {
    case_id,
    case: draft.details,
    deductions: draft.deductions.filter((d) => d.id !== deduction_id).map(withoutId),
  });
  revalidatePath(`/cases/${case_id}`);
  return error ? { error: errorText(error.code, error.message), code: error.code } : null;
}

/** Sends a draft, or replaces the invite link on a case the tenant hasn't joined. */
export async function sendCase(_: FormState, form: FormData): Promise<FormState> {
  const caseId = String(form.get("case_id") ?? "");
  const { data, error } = await callFunction<{ invite_token: string; expires_at: string }>(
    await createClient(), "send-case", { case_id: caseId },
  );
  if (error) {
    revalidatePath(`/cases/${caseId}`);
    return { error: errorText(error.code, error.message), code: error.code };
  }
  // Only a hash is stored, so the link is kept in the landlord's own browser to copy again.
  (await cookies()).set(`invite-${caseId}`, data.invite_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/cases/${caseId}`,
    expires: new Date(data.expires_at),
  });
  revalidatePath(`/cases/${caseId}`);
  return { ok: "Now copy the link for your tenant." };
}

// Open cases -------------------------------------------------------------------

export async function actOnDeduction(_: FormState, form: FormData): Promise<FormState> {
  const values = read(form);
  const { case_id, deduction_id, action, other, note } = values;
  const version = Number(values.version);
  const claim = Number(values.claim);
  const offer = Number(values.offer);
  const fail = (field: string, error: string): FormState => ({ field, error, values, version });

  let amount: number | null = null;
  if (action === "counter" || action === "revise") {
    amount = parsePounds(values.amount ?? "");
    if (amount === null) return fail("amount", BAD_AMOUNT);
    if (action === "counter" && (amount < 1 || amount >= claim)) {
      return fail(
        "amount",
        `Your offer must be more than £0 and less than ${formatPence(claim)}. To pay the full amount, accept the item. To pay nothing, dispute it.`,
      );
    }
    if (action === "revise" && amount > claim) {
      return fail("amount", `You can't go above your current amount of ${formatPence(claim)}.`);
    }
    if (action === "revise" && amount <= offer) {
      return fail(
        "amount",
        offer > 0
          ? `${other} already offered ${formatPence(offer)}. Accept that, or enter more than it.`
          : "Enter more than £0. To deduct nothing, withdraw the item.",
      );
    }
  }
  if (action !== "accept" && action !== "withdraw" && !note) {
    return fail("note", "Give a reason, so they can see your side.");
  }

  const { data, error } = await callFunction<{ version: number; amount_pence: number }>(
    await createClient(),
    "act-on-deduction",
    { deduction_id, version, action, amount_pence: amount, note: note || null },
  );
  // Refresh on failure too, so a stale page shows the figures that replaced it.
  revalidatePath(`/cases/${case_id}`);
  if (error) {
    return { error: errorText(error.code, error.message), code: error.code, values, version };
  }
  const done: Record<string, string> = {
    accept: `Accepted. ${formatPence(data.amount_pence)} agreed.`,
    counter: `Offer sent to ${other}.`,
    dispute: `Dispute sent to ${other}.`,
    revise: `Reply sent to ${other}.`,
    withdraw: "Withdrawn. Nothing will be deducted for this item.",
  };
  return { ok: done[action], version: data.version };
}

export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const values = read(form);
  if (!values.body) return { error: "Write a message first.", field: "body", values };
  const { error } = await callFunction(await createClient(), "send-message", {
    case_id: values.case_id, body: values.body,
  });
  if (error) return { error: errorText(error.code, error.message), code: error.code, values };
  revalidatePath(`/cases/${values.case_id}`);
  return { ok: "Message sent." };
}
