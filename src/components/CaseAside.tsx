import type { Case } from "@/lib/case";
import { SCHEMES, describeEvent, formatTime } from "@/lib/copy";
import { MessageForm } from "./Messages";

const schemeName = (c: Case) => (c.scheme === "other" ? "your deposit scheme" : SCHEMES[c.scheme].name);

export function SettledNextSteps({ c }: { c: Case }) {
  return (
    <section className="mb-8 rounded-xs bg-agreed p-5">
      <h2 className="text-[22px]">What happens next</h2>
      <p className="mt-2 max-w-[70ch]">
        This is a record of the final figures. It doesn&apos;t move any money. If {schemeName(c)} is holding the
        deposit, give them these figures. If the landlord is holding it, they pay the tenant directly. In
        England and Wales, the landlord must return the money within 10 days of you both agreeing the amount.
      </p>
    </section>
  );
}

export function CaseAside({ c, userId }: { c: Case; userId: string }) {
  const url = SCHEMES[c.scheme].url;
  const name = schemeName(c);
  return (
    <aside className="grid content-start gap-8">
      <section id="messages">
        <h2 className="text-[22px]">Messages</h2>
        {c.messages.length === 0 && (
          <p className="mt-2">No messages yet. Messages here are seen by both of you and can&apos;t be deleted.</p>
        )}
        <ul className="mt-3 grid gap-3">
          {c.messages.map((m) => {
            const landlord = m.sender_id === c.landlord_id;
            return (
              <li key={m.id} className={`rounded-xs px-3 py-2 ${landlord ? "bg-landlord" : "bg-tenant"}`}>
                <p className="flex flex-wrap justify-between gap-x-3 text-sm">
                  <span className="font-semibold">
                    {m.sender_id === userId ? "You" : landlord ? c.landlord.full_name : c.tenant?.full_name}
                  </span>
                  <time dateTime={m.created_at}>{formatTime(m.created_at)}</time>
                </p>
                <p className="break-words whitespace-pre-line">{m.body}</p>
              </li>
            );
          })}
        </ul>
        <MessageForm caseId={c.id} />
      </section>
      <details>
        <summary className="min-h-11 py-2 font-semibold">History ({c.events.length})</summary>
        <ol className="mt-2 grid gap-3">
          {c.events.map((e) => (
            <li key={e.id}>
              <time dateTime={e.created_at} className="text-sm text-soft">{formatTime(e.created_at)}</time>
              <p className="break-words">{describeEvent(e, c)}</p>
              {e.note && <p className="text-sm break-words whitespace-pre-line text-soft">{e.note}</p>}
            </li>
          ))}
        </ol>
      </details>
      {c.status === "open" && (
        <section>
          <h2 className="text-[22px]">Can&apos;t agree?</h2>
          <p className="mt-2">
            If you can&apos;t settle an item here,{" "}
            {url ? <a href={url} rel="noreferrer">{name}</a> : name} has a free dispute service. You both have to
            agree to use it, and its decision is final. There may be a time limit, so contact them soon.
          </p>
        </section>
      )}
    </aside>
  );
}
