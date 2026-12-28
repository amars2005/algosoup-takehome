"use client";

import { useActionState, useState } from "react";
import { authenticate } from "@/lib/actions";
import { Field, FormResult, SubmitButton } from "./Form";

type Mode = "sign-in" | "sign-up";

export function AuthForm({
  initialMode, next, token, email,
}: { initialMode: Mode; next?: string; token?: string; email?: string }) {
  const [state, action] = useActionState(authenticate, null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const signUp = mode === "sign-up";
  const button = `${signUp ? "Create account" : "Sign in"}${token ? " and open the case" : ""}`;
  return (
    <div className="max-w-md">
      <form action={action} noValidate className="grid gap-4">
        <input type="hidden" name="mode" value={mode} />
        {next && <input type="hidden" name="next" value={next} />}
        {token && <input type="hidden" name="token" value={token} />}
        {signUp && (
          <Field label="Your name" name="full_name" state={state} autoComplete="name" maxLength={100}
            hint="The other person on your case will see this." />
        )}
        <Field label="Email" name="email" type="email" state={state} initial={email} autoComplete="email" />
        <Field label="Password" name="password" type="password" state={state}
          hint={signUp ? "At least 8 characters." : undefined}
          autoComplete={signUp ? "new-password" : "current-password"} />
        <FormResult state={state} />
        <div><SubmitButton>{button}</SubmitButton></div>
      </form>
      <button type="button" className="text-button mt-3" onClick={() => setMode(signUp ? "sign-in" : "sign-up")}>
        {signUp ? "I already have an account" : "Create an account"}
      </button>
    </div>
  );
}
