import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Case, CaseSummary } from "./case";
import { createClient } from "./supabase";

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  return { id: data.claims.sub, email: String(data.claims.email ?? "") };
});

export async function requireUser(next: string) {
  return (await getUser()) ?? redirect(`/sign-in?next=${encodeURIComponent(next)}`);
}

const PARTIES =
  "landlord:profiles!cases_landlord_id_fkey(full_name), tenant:profiles!cases_tenant_id_fkey(full_name)";

// Row level security limits both reads to the two parties.
export async function getCases(): Promise<CaseSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select(`*, ${PARTIES}, deductions(*)`)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data as unknown as CaseSummary[];
}

export async function getCase(id: string): Promise<Case> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select(`*, ${PARTIES}, deductions(*), messages(*), events(*)`)
    .eq("id", id)
    .order("position", { referencedTable: "deductions" })
    .order("id", { referencedTable: "messages" })
    .order("id", { referencedTable: "events" })
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return data as unknown as Case;
}
