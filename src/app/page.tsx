import Image from "next/image";
import Link from "next/link";
import { DemoButtons } from "@/components/DemoButtons";
import { FigurePair } from "@/components/FigurePair";
import { ProductShot } from "@/components/ProductShot";
import { SiteHeader } from "@/components/SiteHeader";

const steps = [
  {
    title: "The landlord lists each deduction",
    text: "Carpet clean, living room: £180, with the reason. The tenant opens the case from a link.",
    item: { status: "proposed", amount_pence: 18000, tenant_amount_pence: null },
  },
  {
    title: "The tenant answers each one",
    text: "One stain was there at check-in, so the tenant offers £60. They could also accept or dispute it.",
    item: { status: "disputed", amount_pence: 18000, tenant_amount_pence: 6000 },
  },
  {
    title: "You settle on a figure",
    text: "The landlord replies with £90 and the tenant accepts. That item is now final.",
    item: { status: "agreed", amount_pence: 9000, tenant_amount_pence: null },
  },
] as const;

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-[1120px] gap-16 px-4 pt-6 sm:gap-24 lg:pt-12">
        <section className="grid gap-10 lg:grid-cols-[1fr_37rem] lg:items-center lg:gap-12">
          <div>
            <h1 className="text-[34px] sm:text-5xl">Agree deposit deductions with your tenant, item by item</h1>
            <p className="mt-5 max-w-[46ch] text-lg">
              List what you want to deduct and why. Your tenant accepts each item, disputes it or offers less, and you
              both see the same figures throughout.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/cases/new" className="button button-main">Start a case</Link>
              <Link href="/sign-in" className="button">Sign in</Link>
            </div>
            <p className="mt-4 max-w-[46ch]">
              <strong className="font-semibold">£15 per case for landlords, free for tenants.</strong> This is planned
              pricing, so nothing is charged yet.
            </p>
            <div className="mt-8"><DemoButtons /></div>
          </div>
          <ProductShot
            eager
            wide={{ src: "/landing/case-landlord.png", width: 1382, height: 1210 }}
            phone={{ src: "/landing/case-landlord-phone.png", width: 716, height: 960 }}
            sizes="(min-width: 1024px) 592px, 100vw"
            alt="A landlord's view of a case. For the back lawn, the landlord claims £310 and the tenant offers £100, with buttons to accept, reply with an amount or withdraw."
          />
        </section>

        <section aria-labelledby="how">
          <h2 id="how" className="text-[28px] sm:text-4xl">How one item gets settled</h2>
          <ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-8">
            {steps.map(({ title, text, item }, i) => (
              <li key={title} className="grid content-start gap-4 md:row-span-2 md:grid-rows-subgrid">
                <div>
                  <h3 className="text-xl">{i + 1}. {title}</h3>
                  <p className="mt-2">{text}</p>
                </div>
                <div className="rounded-xs bg-sheet"><FigurePair item={item} /></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-10 md:grid-cols-[1fr_20rem] md:items-center md:gap-16" aria-labelledby="both">
          <div>
            <h2 id="both" className="max-w-[22ch] text-[28px] sm:text-4xl">The same case, from both sides</h2>
            <h3 className="mt-8 text-xl">For landlords</h3>
            <ul className="mt-3 grid max-w-[56ch] list-disc gap-2 pl-5 md:text-lg">
              <li>Each item has its own answer, so a disagreement about the lawn doesn&apos;t reopen the oven clean.</li>
              <li>Accept an offer, reply with a new amount or withdraw the item.</li>
              <li>If an item goes to your deposit scheme, you both have one record of every answer and message.</li>
            </ul>
            <h3 className="mt-8 text-xl">For tenants</h3>
            <ul className="mt-3 grid max-w-[56ch] list-disc gap-2 pl-5 md:text-lg">
              <li>See the amount and the reason for every deduction before you answer.</li>
              <li>Offer less and say why. Once a case is sent, an amount can go down but never up.</li>
              <li>It&apos;s free. Your landlord needs to send you a link to your case.</li>
            </ul>
          </div>
          <Image
            src="/landing/case-tenant-phone.png"
            width={780}
            height={1920}
            sizes="320px"
            alt="The tenant's view of the same case on a phone, showing how much comes back to them and buttons to accept £46, offer a lower amount or dispute the item."
            className="landing-shot mx-auto max-w-80"
          />
        </section>

        <section className="grid gap-8 lg:grid-cols-[1fr_40rem] lg:items-center lg:gap-16" aria-labelledby="split">
          <div>
            <h2 id="split" className="text-[28px] sm:text-4xl">Finish with one split you both agreed</h2>
            <p className="mt-4 max-w-[50ch] text-lg">
              When the last item is settled, you both see what goes back to the tenant, what the landlord keeps and
              what to do next.
            </p>
          </div>
          <ProductShot
            wide={{ src: "/landing/case-settled.png", width: 1440, height: 1060 }}
            phone={{ src: "/landing/case-settled-phone.png", width: 780, height: 1429 }}
            sizes="(min-width: 1024px) 640px, 100vw"
            alt="A settled case: £866 goes back to the tenant and the landlord keeps £284, with the next steps underneath."
          />
        </section>

        <section className="sheet grid gap-8 md:grid-cols-2 md:gap-16" aria-labelledby="price">
          <div>
            <h2 id="price" className="text-[28px] sm:text-4xl">£15 per case for landlords, free for tenants</h2>
            <p className="mt-4 max-w-[50ch]">
              One case covers one tenancy&apos;s deposit, from the first deduction to the final split. This is planned
              pricing, so nothing is charged yet.
            </p>
            <Link href="/cases/new" className="button button-main mt-6">Start a case</Link>
          </div>
          <div className="self-end">
            <h3 className="mb-2 text-xl">Look around first</h3>
            <DemoButtons />
          </div>
        </section>
      </main>
    </>
  );
}
