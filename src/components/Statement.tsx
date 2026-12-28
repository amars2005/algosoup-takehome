import { otherParty, sums, type Case, type Deduction, type Role } from "@/lib/case";
import { CATEGORIES, SCHEMES, formatDate } from "@/lib/copy";
import { formatPence } from "@/lib/money";
import { RemoveDeduction } from "./DraftForms";
import { FigurePair } from "./FigurePair";
import { ItemActions } from "./ItemActions";

function Item({ c, item, role }: { c: Case; item: Deduction; role: Role }) {
  const draft = c.status === "draft";
  const last = c.events.findLast((e) => e.deduction_id === item.id && e.note);
  const fromLandlord = last?.actor_id === c.landlord_id;
  return (
    <li id={`item-${item.id}`} className="scroll-mt-4 pb-10">
      <div className="grid gap-3 sm:grid-cols-[1fr_17rem] sm:gap-6">
        <div>
          <h3 className="text-lg break-words">{item.title}</h3>
          <p className="text-sm text-soft">{CATEGORIES[item.category]}</p>
          <p className="mt-1 max-w-[65ch] break-words whitespace-pre-line">{item.reason}</p>
          {item.status !== "withdrawn" && item.amount_pence < item.original_amount_pence && (
            <p className="mt-1 text-sm text-soft">
              First claimed at {formatPence(item.original_amount_pence)}
            </p>
          )}
        </div>
        <div><FigurePair item={item} viewer={role} draft={draft} /></div>
      </div>
      {last && (
        <div className={`mt-3 rounded-xs px-3 py-2 ${fromLandlord ? "bg-landlord" : "bg-tenant"}`}>
          <p className="text-sm">
            {fromLandlord === (role === "landlord")
              ? "You"
              : `${otherParty(c, role)}, ${fromLandlord ? "landlord" : "tenant"}`}
          </p>
          <p className="max-w-[65ch] break-words whitespace-pre-line">{last.note}</p>
        </div>
      )}
      {draft ? (
        <RemoveDeduction caseId={c.id} id={item.id} title={item.title} />
      ) : (
        <ItemActions caseId={c.id} item={item} role={role} other={otherParty(c, role)} joined={!!c.tenant_id} />
      )}
    </li>
  );
}

const less = (pence: number) => `${pence > 0 ? "−" : ""}${formatPence(pence)}`;

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-6 py-1 ${strong ? "mt-1 border-t-2 border-ink pt-2 text-lg font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export function Statement({ c, role }: { c: Case; role: Role }) {
  const { agreed, open, back } = sums(c);
  const to = role === "tenant" ? "Comes back to you" : "Goes back to tenant";
  return (
    <>
      {c.deductions.length > 0 ? (
        <ul>{c.deductions.map((item) => <Item key={item.id} c={c} item={item} role={role} />)}</ul>
      ) : (
        <p className="pb-8">Add each deduction separately, so your tenant can answer them one at a time.</p>
      )}
      <dl className="ml-auto max-w-md">
        <Sum label="Deposit" value={formatPence(c.deposit_pence)} />
        {c.status === "draft" ? (
          <Sum label="Your deductions" value={less(open)} />
        ) : (
          <Sum label="Agreed deductions" value={less(agreed)} />
        )}
        {c.status === "open" && <Sum label="Still being discussed" value={less(open)} />}
        <Sum strong label={c.status === "open" ? `${to}, at least` : to} value={formatPence(back)} />
      </dl>
      <p className="mt-8 text-sm text-soft">
        {c.scheme === "other" ? "Protected by another scheme" : `Protected by ${SCHEMES[c.scheme].name}`}, reference{" "}
        {c.scheme_reference}. Tenancy from {formatDate(c.tenancy_start)} to {formatDate(c.tenancy_end)}.
      </p>
    </>
  );
}
