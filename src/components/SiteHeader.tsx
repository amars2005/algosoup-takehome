import Link from "next/link";
import { signOut } from "@/lib/actions";

export function SiteHeader({ signedInAs }: { signedInAs?: string }) {
  return (
    <header className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-6 px-4 py-3">
      <Link href="/" className="py-2 font-semibold no-underline">Deposit disputes</Link>
      {signedInAs ? (
        <nav className="flex flex-wrap items-center gap-x-6">
          <Link href="/cases" className="py-2">My cases</Link>
          <span className="hidden text-soft sm:inline">{signedInAs}</span>
          <form action={signOut}><button className="text-button">Sign out</button></form>
        </nav>
      ) : (
        <nav><Link href="/sign-in" className="py-2">Sign in</Link></nav>
      )}
    </header>
  );
}
