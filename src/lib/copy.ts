import type { Case, CaseEvent } from "./case.ts";
import { formatPence } from "./money.ts";

export const CATEGORIES: Record<string, string> = {
  cleaning: "Cleaning",
  damage: "Damage",
  missing_items: "Missing items",
  rent_arrears: "Rent arrears",
  gardening: "Gardening",
  other: "Other",
};

export const SCHEMES: Record<string, { name: string; url?: string }> = {
  dps: { name: "Deposit Protection Service", url: "https://www.depositprotection.com" },
  mydeposits: { name: "MyDeposits", url: "https://www.mydeposits.co.uk" },
  tds: { name: "Tenancy Deposit Scheme", url: "https://www.tenancydepositscheme.com" },
  other: { name: "Another scheme" },
};

const changed = "This item changed after you opened it. Check the new figures, then answer again.";

const ERRORS: Record<string, string> = {
  over_deposit: "Deductions add up to more than the deposit. Lower an amount.",
  no_deductions:
    "Add at least one deduction. If you're returning the full deposit, you don't need a case.",
  own_invite:
    "This link is for your tenant. Copy it and send it to them. To try it yourself, open the link in a private window.",
  not_found: "We couldn't find that case. Go back to your cases and open it again.",
  invite_invalid:
    "This link doesn't work. Check that you copied all of it, or ask your landlord for a new one.",
  invite_used:
    "This link has already been used by someone else. If that was you, sign in with the account you used then. If not, tell your landlord.",
  invite_expired: "This link has expired. Ask your landlord to create a new one.",
  not_your_turn: changed,
  stale: changed,
  locked: "This case can't be changed that way any more. Check where it is now.",
  unauthenticated: "You've been signed out. Sign in, then try again.",
  server_error: "That didn't save. Your text is still here, so try again.",
};

export const errorText = (code: string, message = "") =>
  ERRORS[code] ?? (message || "Check the details and try again.");

export const AUTH_ERRORS: Record<string, string> = {
  invalid_credentials: "That email and password don't match an account.",
  user_already_exists: "There's already an account with this email. Sign in instead.",
  email_exists: "There's already an account with this email. Sign in instead.",
  email_address_invalid:
    "That email address can't be used, and example or test addresses never work. Use a real one, or try the demo from the home page.",
  weak_password: "Use a longer password, with at least 8 characters.",
  over_request_rate_limit: "Too many attempts. Wait a few minutes, then try again.",
};

export function describeEvent(event: CaseEvent, c: Case): string {
  const actor = event.actor_id === c.landlord_id ? c.landlord.full_name : (c.tenant?.full_name ?? "Tenant");
  const item = c.deductions.find((d) => d.id === event.deduction_id)?.title ?? "an item";
  const amount = formatPence(event.amount_pence ?? 0);
  switch (event.type) {
    case "send": return `${actor} sent the case.`;
    case "renew_invite": return `${actor} created a new invite link.`;
    case "join": return `${actor} joined the case.`;
    case "settle": return `Every item was settled. ${amount} goes back to the tenant.`;
    case "accept": return `${actor} accepted ${amount} for ${item}.`;
    case "dispute": return `${actor} disputed ${item}.`;
    case "counter": return `${actor} offered ${amount} for ${item}.`;
    case "revise": return `${actor} replied with ${amount} for ${item}.`;
    case "withdraw": return `${actor} withdrew ${item}.`;
    default: return `${actor} updated the case.`;
  }
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London",
  });

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
  });
