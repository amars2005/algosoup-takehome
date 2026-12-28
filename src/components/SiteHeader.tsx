import Link from "next/link";
import { signOut } from "@/lib/actions";

export function SiteHeader({ signedInAs }: { signedInAs?: string }) {
  return (
    <header className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-6 px-4 py-3">
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold no-underline">Deposit disputes</Link>
      {signedInAs ? (
        <nav className="flex flex-wrap items-center gap-x-6">
          <Link href="/cases" className="inline-flex min-h-11 items-center">My cases</Link>
          <span className="hidden text-soft sm:inline">{signedInAs}</span>
          <form action={signOut}><button className="text-button">Sign out</button></form>
        </nav>
      ) : (
        <nav><Link href="/sign-in" className="inline-flex min-h-11 items-center">Sign in</Link></nav>
      )}
    </header>
  );
}
