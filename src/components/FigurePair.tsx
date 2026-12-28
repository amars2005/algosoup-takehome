import type { Deduction, Role } from "@/lib/case";
import { formatPence } from "@/lib/money";

type Props = {
  item: Pick<Deduction, "status" | "amount_pence" | "tenant_amount_pence">;
  viewer?: Role;
  draft?: boolean;
};

const cell = "flex min-h-18 flex-col justify-center px-3 py-2";
const figure = "text-lg font-semibold tabular-nums";

/** Each side's figure in its own colour. Once they agree, the two cells become one. */
export function FigurePair({ item, viewer, draft }: Props) {
  const claim = formatPence(item.amount_pence);
  if (draft) {
    return (
      <div className={`${cell} rounded-xs bg-landlord`}>
        <span className="text-sm">You&apos;re claiming</span>
        <span className={figure}>{claim}</span>
      </div>
    );
  }
  if (item.status === "agreed") {
    return (
      <div className={`${cell} rounded-xs bg-agreed`}>
        <span className="text-sm">Agreed</span>
        <span className={figure}>{claim}</span>
      </div>
    );
  }
  if (item.status === "withdrawn") {
    return (
      <div className={`${cell} rounded-xs bg-desk`}>
        <span className="text-sm">Withdrawn, nothing deducted</span>
        <s className={`${figure} text-soft`}>{claim}</s>
      </div>
    );
  }
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xs">
      <div className={`${cell} bg-landlord`}>
        <dt className="text-sm">{viewer === "landlord" ? "You" : "Landlord"}</dt>
        <dd className={figure}>{claim}</dd>
      </div>
      {item.tenant_amount_pence === null ? (
        <div className={`${cell} outline-2 -outline-offset-2 outline-ink outline-dashed`}>
          <dt className="text-sm">{viewer === "tenant" ? "You" : "Tenant"}</dt>
          <dd className="leading-7 font-semibold">{viewer === "tenant" ? "Your answer" : "No answer yet"}</dd>
        </div>
      ) : (
        <div className={`${cell} bg-tenant`}>
          <dt className="text-sm">{viewer === "tenant" ? "You" : "Tenant"}</dt>
          <dd className={figure}>{formatPence(item.tenant_amount_pence)}</dd>
        </div>
      )}
    </dl>
  );
}
