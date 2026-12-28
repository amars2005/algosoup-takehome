import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { DemoButtons } from "@/components/DemoButtons";
import { SiteHeader } from "@/components/SiteHeader";
import { getUser } from "@/lib/queries";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const { next, error } = await searchParams;
  if (await getUser()) redirect("/cases");
  const path = typeof next === "string" ? next : undefined;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1120px] px-4 pt-6">
        <h1 className="mb-6 text-[32px]">
          {path === "/cases/new" ? "Create an account to start a case" : "Sign in or create an account"}
        </h1>
        {error === "demo" && (
          <p role="alert" className="mb-6 font-semibold text-alert">The demo didn&apos;t open. Try again, or create an account.</p>
        )}
        <div className="grid gap-12 md:grid-cols-2">
          <AuthForm initialMode={path === "/cases/new" ? "sign-up" : "sign-in"} next={path} />
          <DemoButtons />
        </div>
      </main>
    </>
  );
}
