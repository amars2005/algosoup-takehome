import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid w-full max-w-[1120px] justify-items-start gap-4 px-4 pt-20">
      <h1 className="text-[32px]">We couldn&apos;t find that page</h1>
      <p className="max-w-[60ch]">
        If you were opening a case, check you&apos;re signed in with the right account. Tenants need to open the
        landlord&apos;s link first.
      </p>
      <Link href="/cases" className="button">Go to my cases</Link>
    </main>
  );
}
