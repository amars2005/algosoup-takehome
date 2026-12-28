import { openDemo } from "@/lib/actions";
import { demoEnabled } from "@/lib/demo";

export function DemoButtons() {
  if (!demoEnabled) return null;
  return (
    <div>
      <p className="mb-3">See a made-up case from either side. You don&apos;t need an account.</p>
      <form action={openDemo} className="flex flex-wrap gap-3">
        <button className="button" name="role" value="landlord">Try as landlord</button>
        <button className="button" name="role" value="tenant">Try as tenant</button>
      </form>
    </div>
  );
}

/** Switches demo account and stays on the same case. */
export function DemoSwitch({ caseId, to }: { caseId: string; to: "landlord" | "tenant" }) {
  return (
    <form action={openDemo} className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-6">
      <input type="hidden" name="case_id" value={caseId} />
      <p>This is a demo with made-up data.</p>
      <button className="button" name="role" value={to}>See this as the {to}</button>
    </form>
  );
}
