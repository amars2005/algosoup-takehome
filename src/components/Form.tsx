"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/actions";

type FieldProps = {
  label: string;
  name: string;
  state: FormState;
  initial?: string;
  hint?: string;
  type?: string;
  money?: boolean;
  multiline?: boolean;
  options?: [value: string, label: string][];
  autoComplete?: string;
  maxLength?: number;
};

/** A labelled field that shows its own error and takes focus when it has one. */
export function Field({
  label, name, state, initial = "", hint, type = "text", money, multiline, options, autoComplete, maxLength,
}: FieldProps) {
  const id = useId(); // several items can have the same form open
  const ref = useRef<HTMLElement>(null);
  const error = state?.field === name ? state.error : undefined;
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error, state]);

  const value = state?.values?.[name] ?? initial;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  const shared = {
    id,
    name,
    defaultValue: value,
    className: "input",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {hint && <p id={`${id}-hint`} className="mb-1 text-sm text-soft">{hint}</p>}
      {options ? (
        // The key makes React apply the refilled value after a failed save.
        <select {...shared} key={value} ref={ref as React.Ref<HTMLSelectElement>}>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      ) : multiline ? (
        <textarea {...shared} rows={3} maxLength={maxLength} ref={ref as React.Ref<HTMLTextAreaElement>} />
      ) : (
        <div className={money ? "flex max-w-48 items-center gap-2" : undefined}>
          {money && <span aria-hidden className="font-semibold">£</span>}
          <input
            {...shared}
            type={type}
            inputMode={money ? "decimal" : undefined}
            autoComplete={autoComplete ?? "off"}
            maxLength={maxLength}
            ref={ref as React.Ref<HTMLInputElement>}
          />
        </div>
      )}
      {error && <p id={`${id}-error`} className="mt-1 font-semibold text-alert">{error}</p>}
    </div>
  );
}

export function SubmitButton({ children, main = true }: { children: ReactNode; main?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={`button ${main ? "button-main" : ""}`} disabled={pending}>
      {pending ? "Please wait" : children}
    </button>
  );
}

/** Results that don't belong to one field, announced to screen readers. */
export function FormResult({ state }: { state: FormState }) {
  return (
    <div role="status">
      {state?.error && !state.field && <p className="font-semibold text-alert">{state.error}</p>}
      {state?.ok && <p className="font-semibold">{state.ok}</p>}
    </div>
  );
}
