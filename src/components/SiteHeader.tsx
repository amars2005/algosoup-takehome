import Link from "next/link";
import { Logo } from "@/components/Logo";
import { signOut } from "@/lib/actions";

export function SiteHeader({ signedInAs }: { signedInAs?: string }) {
  return (
    <header className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-4 px-4 py-3 sm:gap-x-6">
      <Logo />
      {signedInAs ? (
        <nav className="flex items-center gap-x-4 whitespace-nowrap sm:gap-x-6">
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
