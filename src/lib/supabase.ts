import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export async function createClient() {
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server components can't set cookies. proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

type Client = Awaited<ReturnType<typeof createClient>>;
export type FunctionResult<T> =
  | { data: T; error: null }
  | { data: null; error: { code: string; message: string } };

/** Every state change goes through an Edge Function, called as the signed-in user. */
export async function callFunction<T>(
  supabase: Client,
  name: string,
  body: object,
): Promise<FunctionResult<T>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  try {
    const response = await fetch(`${url}/functions/v1/${name}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (response.status === 401) {
      return { data: null, error: { code: "unauthenticated", message: "" } };
    }
    const json = await response.json();
    if (!response.ok) {
      return {
        data: null,
        error: { code: json.error?.code ?? "server_error", message: json.error?.message ?? "" },
      };
    }
    return { data: json as T, error: null };
  } catch {
    return { data: null, error: { code: "server_error", message: "" } };
  }
}
