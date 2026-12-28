import { formatPence } from "./money.ts";

export type Role = "landlord" | "tenant";
export type DeductionStatus = "proposed" | "disputed" | "agreed" | "withdrawn";

export type Deduction = {
  id: string;
  position: number;
  category: string;
  title: string;
  reason: string;
  original_amount_pence: number;
  amount_pence: number;
  tenant_amount_pence: number | null;
  status: DeductionStatus;
  version: number;
};
export type Message = { id: number; sender_id: string; body: string; created_at: string };
export type CaseEvent = {
  id: number;
  deduction_id: string | null;
  actor_id: string;
  type: string;
  amount_pence: number | null;
  note: string | null;
  created_at: string;
};
export type CaseSummary = {
  id: string;
  landlord_id: string;
  tenant_id: string | null;
  property_address: string;
  deposit_pence: number;
  status: "draft" | "open" | "settled";
  landlord: { full_name: string };
  tenant: { full_name: string } | null;
  deductions: Deduction[];
};
export type Case = CaseSummary & {
  tenant_email: string;
  tenancy_start: string;
  tenancy_end: string;
  scheme: string;
  scheme_reference: string;
  invite_token_hash: string | null;
  invite_expires_at: string | null;
  messages: Message[];
  events: CaseEvent[];
};

export const roleOf = (c: CaseSummary, userId: string): Role =>
  c.landlord_id === userId ? "landlord" : "tenant";

export const otherParty = (c: CaseSummary, role: Role) =>
  role === "tenant" ? c.landlord.full_name : (c.tenant?.full_name ?? "your tenant");

const total = (items: Deduction[]) => items.reduce((sum, d) => sum + d.amount_pence, 0);

/** `back` is a minimum while items are open, because a claim can only go down. */
export function sums(c: CaseSummary) {
  const agreed = total(c.deductions.filter((d) => d.status === "agreed"));
  const open = total(c.deductions.filter((d) => d.status === "proposed" || d.status === "disputed"));
  return { agreed, open, back: c.deposit_pence - agreed - open };
}

/** Items waiting for each side: the tenant answers `proposed`, the landlord `disputed`. */
export function waitingOn(c: CaseSummary, role: Role) {
  return c.deductions.filter((d) => d.status === (role === "tenant" ? "proposed" : "disputed"));
}

const items = (n: number) => (n === 1 ? "1 item" : `${n} items`);

export function headline(c: CaseSummary, role: Role): string {
  const { open, back } = sums(c);
  const amount = formatPence(back);
  const other = otherParty(c, role);
  if (c.status === "draft") {
    return c.deductions.length
      ? `You're claiming ${formatPence(open)}. The other ${amount} would go back to your tenant.`
      : `The deposit is ${amount}. Add what you want to deduct from it.`;
  }
  if (c.status === "settled") {
    if (back === c.deposit_pence) {
      return `Nothing is being deducted. The full ${amount} goes back${role === "tenant" ? " to you" : ""}.`;
    }
    return role === "tenant"
      ? `You've both agreed. ${amount} comes back to you.`
      : `You've both agreed. ${amount} goes back to ${other} and you keep ${formatPence(c.deposit_pence - back)}.`;
  }
  return `If you settle here, at least ${amount} ${
    role === "tenant" ? "comes back to you" : `goes back to ${other}`
  }. ${formatPence(open)} is still being discussed.`;
}

export function turnLine(c: CaseSummary, role: Role): string {
  if (c.status === "draft") return "Draft. Only you can see it.";
  if (c.status === "settled") return "Settled";
  const mine = waitingOn(c, role).length;
  if (mine) return `${items(mine)} ${mine === 1 ? "needs" : "need"} your answer.`;
  if (!c.tenant_id) return "Waiting for your tenant to open the link.";
  const theirs = waitingOn(c, role === "tenant" ? "landlord" : "tenant").length;
  return `Waiting for ${otherParty(c, role)} to answer ${items(theirs)}.`;
}
