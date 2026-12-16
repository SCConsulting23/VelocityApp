"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export function MobileMenu({ links, loggedIn }: { links: { href: string; label: string }[]; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the menu after navigating
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="md:hidden">
      <button aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-md p-2 hover:bg-white/10">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {open ? <path d="M6 6l12 12M6 18L18 6" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
        </svg>
      </button>
      {open && (
        <div className="absolute inset-x-0 top-14 border-t border-white/10 bg-brand-900 px-4 pb-4 shadow-lg">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="block rounded-md px-3 py-3 text-base text-slate-100 hover:bg-white/10">
              {l.label}
            </Link>
          ))}
          {loggedIn && (
            <form action="/auth/signout" method="post">
              <button className="mt-2 w-full rounded-md border border-white/20 px-3 py-3 text-left text-base">Log out</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
