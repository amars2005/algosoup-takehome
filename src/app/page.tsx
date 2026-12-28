import Link from "next/link";
import { DemoButtons } from "@/components/DemoButtons";
import { FigurePair } from "@/components/FigurePair";
import { SiteHeader } from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-[1120px] gap-12 px-4 pt-10 lg:grid-cols-[1fr_26rem] lg:gap-16 lg:pt-20">
        <div>
          <h1 className="max-w-[24ch] text-[32px] sm:text-5xl">Get deposit deductions agreed quickly, one item at a time</h1>
          <div className="mt-6 grid max-w-[60ch] gap-3 text-lg">
            <p>
              Landlords list each deduction with a reason. Tenants see every one, and can accept it, dispute it or
              offer less.
            </p>
            <p>If you can&apos;t agree and it goes to the scheme, you both have a clear record of every item, answer and message.</p>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/cases/new" className="button button-main">Start a case</Link>
            <Link href="/sign-in" className="button">Sign in</Link>
          </div>
          <p className="mt-4">£15 per case for landlords, free for tenants. This is planned pricing, so nothing is charged yet.</p>
          <p className="mt-2 text-soft">Renting? Your landlord needs to send you a link to your case.</p>
          <div className="mt-10"><DemoButtons /></div>
        </div>
        <section className="sheet self-start" aria-labelledby="example">
          <h2 id="example" className="text-[22px]">Example: one item, start to finish</h2>
          <h3 className="mt-5 text-lg">Carpet clean, living room</h3>
          <p className="mt-1 mb-3">The landlord claims £180. The tenant says one stain was there at check-in and offers £60.</p>
          <FigurePair item={{ status: "disputed", amount_pence: 18000, tenant_amount_pence: 6000 }} />
          <p className="mt-6 mb-3">The landlord replies with £90. The tenant accepts, and the item is final.</p>
          <FigurePair item={{ status: "agreed", amount_pence: 9000, tenant_amount_pence: null }} />
        </section>
      </main>
    </>
  );
}
