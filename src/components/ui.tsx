import Link from "next/link";
import type { ReactNode } from "react";
import { DRIVER_STATUS_LABELS, JOB_STATUS_LABELS } from "@/lib/constants";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, children, className = "", action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-lg font-semibold text-brand-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const tone: Record<string, string> = {
  gray: "bg-slate-100 text-slate-700",
  blue: "bg-blue-100 text-blue-800",
  green: "bg-green-100 text-green-800",
  yellow: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  orange: "bg-orange-100 text-orange-800",
};

export function Badge({ children, color = "gray" }: { children: ReactNode; color?: keyof typeof tone }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tone[color]}`}>{children}</span>;
}

const jobColors: Record<string, keyof typeof tone> = {
  open: "blue",
  awaiting_payment: "yellow",
  assigned: "orange",
  in_transit: "orange",
  delivered: "yellow",
  completed: "green",
  disputed: "red",
  cancelled: "gray",
};

export function JobStatusBadge({ status }: { status: string }) {
  return <Badge color={jobColors[status] ?? "gray"}>{JOB_STATUS_LABELS[status] ?? status}</Badge>;
}

const driverColors: Record<string, keyof typeof tone> = {
  pending_registration: "yellow",
  pending_review: "orange",
  approved: "green",
  rejected: "red",
  suspended: "red",
};

export function DriverStatusBadge({ status }: { status: string }) {
  return <Badge color={driverColors[status] ?? "gray"}>{DRIVER_STATUS_LABELS[status] ?? status}</Badge>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function Notice({ children, color = "blue" }: { children: ReactNode; color?: "blue" | "yellow" | "red" | "green" }) {
  const c = {
    blue: "border-blue-200 bg-blue-50 text-blue-900",
    yellow: "border-amber-200 bg-amber-50 text-amber-900",
    red: "border-red-200 bg-red-50 text-red-900",
    green: "border-green-200 bg-green-50 text-green-900",
  }[color];
  return <div className={`mb-4 rounded-lg border p-3 text-sm ${c}`}>{children}</div>;
}

export function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  placeholder,
  hint,
  className = "",
  ...rest
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number | null;
  placeholder?: string;
  hint?: string;
  className?: string;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "email";
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      <input className="input" name={name} type={type} required={required} defaultValue={defaultValue ?? undefined} placeholder={placeholder} {...rest} />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function SelectField({
  label,
  name,
  options,
  defaultValue,
  required,
  className = "",
}: {
  label: string;
  name: string;
  options: readonly (readonly [string | number, string])[];
  defaultValue?: string | number | null;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      <select className="input" name={name} defaultValue={defaultValue ?? undefined} required={required}>
        {options.map(([v, l]) => (
          <option key={String(v)} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TextArea({ label, name, defaultValue, rows = 3, placeholder, required }: { label: string; name: string; defaultValue?: string | null; rows?: number; placeholder?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      <textarea className="input" name={name} rows={rows} defaultValue={defaultValue ?? undefined} placeholder={placeholder} required={required} />
    </label>
  );
}

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children || "—"}</dd>
    </div>
  );
}

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-md px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white">
      {children}
    </Link>
  );
}

export function formatDate(d: string | null | undefined, withTime = false) {
  if (!d) return "—";
  const date = d.length === 10 ? new Date(`${d}T12:00:00`) : new Date(d);
  return date.toLocaleString("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}
