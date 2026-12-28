import Link from "next/link";

/** The landlord's blue and the tenant's yellow overlap in green, the colour of an agreed figure. Keep in step with app/icon.svg. */
export function Logo() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-semibold whitespace-nowrap no-underline sm:gap-2.5 sm:text-lg">
      <svg viewBox="0 0 32 32" className="size-6 shrink-0 stroke-ink stroke-2 sm:size-7" aria-hidden="true">
        <rect x="1" y="1" width="21" height="21" rx="2" className="fill-landlord" />
        <rect x="10" y="10" width="21" height="21" rx="2" className="fill-tenant" />
        {/* Stronger than the agreed green in the app, so it still shows at 16px. */}
        <path d="M10 10h12v12H10z" fill="#7cc583" />
      </svg>
      Deposit Disputes
    </Link>
  );
}
