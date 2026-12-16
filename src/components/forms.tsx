"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export type ActionState = { error?: string; success?: string } | null;
export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** A form that runs a server action and shows its error or success message. */
export function ActionForm({
  action,
  children,
  className = "space-y-4",
  resetOnSuccess = false,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.success) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {state?.error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{state.error}</div>}
      {state?.success && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{state.success}</div>}
      {children}
    </form>
  );
}

// Written out in full so Tailwind can see each class name.
const VARIANTS = { primary: "btn-primary", accent: "btn-accent", secondary: "btn-secondary", danger: "btn-danger" } as const;

export function SubmitButton({
  children,
  variant = "primary",
  className = "",
  confirm,
  name,
  value,
}: {
  children: ReactNode;
  variant?: "primary" | "accent" | "secondary" | "danger";
  className?: string;
  confirm?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={`${VARIANTS[variant]} ${className}`}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
