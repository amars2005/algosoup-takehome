"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid w-full max-w-[1120px] justify-items-start gap-4 px-4 pt-20">
      <h1 className="text-[32px]">This page didn&apos;t load</h1>
      <p>Nothing you saved has been lost.</p>
      <button className="button" onClick={reset}>Try again</button>
    </main>
  );
}
