import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { MobileMenu } from "@/components/mobile-menu";

const LINKS = {
  customer: [
    ["/customer", "My jobs"],
    ["/customer/jobs/new", "Post a job"],
    ["/customer/company", "Company"],
    ["/account", "Account"],
  ],
  driver: [
    ["/driver", "Dashboard"],
    ["/driver/jobs", "Find jobs"],
    ["/driver/payouts", "Payouts"],
    ["/account", "Account"],
  ],
  admin: [
    ["/admin", "Overview"],
    ["/admin/jobs", "Jobs"],
    ["/admin/drivers", "Drivers"],
    ["/admin/customers", "Customers"],
    ["/admin/disputes", "Disputes"],
    ["/admin/settings", "Settings"],
    ["/admin/notifications", "Texts"],
  ],
} as const;

export async function SiteHeader() {
  const user = await getCurrentUser().catch(() => null);
  const links: readonly (readonly [string, string])[] = user ? LINKS[user.role] : [["/login", "Log in"], ["/signup", "Sign up"]];
  return (
    <header className="sticky top-0 z-30 bg-brand-900 text-white shadow">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 font-bold tracking-tight">
          <span className="rounded bg-accent-500 px-1.5 py-0.5 text-sm">V</span>
          <span>Velocity Transfers</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-md px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white">
              {label}
            </Link>
          ))}
          {user && (
            <form action="/auth/signout" method="post">
              <button className="ml-2 rounded-md border border-white/20 px-3 py-1.5 text-sm hover:bg-white/10">Log out</button>
            </form>
          )}
        </nav>
        <MobileMenu links={links.map(([h, l]) => ({ href: h, label: l }))} loggedIn={Boolean(user)} />
      </div>
    </header>
  );
}
