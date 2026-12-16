import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(homeFor(user.role));
  return (
    <div className="space-y-16">
      <section className="-mx-4 -mt-6 bg-gradient-to-br from-brand-900 to-brand-700 px-4 py-16 text-white sm:-mt-10 sm:rounded-b-3xl sm:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-accent-500">Velocity Transfer App</p>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Move any vehicle, anywhere in Canada.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-200">
            Post a transfer job, get sealed bids from vetted professional drivers, and pay securely. Your money is held until
            Velocity confirms delivery.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/signup/customer" className="btn-accent px-6 py-3 text-base">Post a transfer job</Link>
            <Link href="/signup/driver" className="btn border border-white/30 px-6 py-3 text-base text-white hover:bg-white/10">Drive for Velocity</Link>
          </div>
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        {[
          ["1. Post your job", "Pickup, drop-off, VIN and dates. We show a suggested price based on 20+ years of Velocity transfer data."],
          ["2. Pick a sealed bid", "Approved drivers bid privately, so you get honest prices. Choose the bid that suits you and pay by card."],
          ["3. Track and confirm", "Drivers complete photo inspections at pickup and drop-off. We release payment once delivery is confirmed."],
        ].map(([t, d]) => (
          <div key={t} className="card">
            <h3 className="text-lg font-semibold text-brand-900">{t}</h3>
            <p className="mt-2 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section className="card text-center">
        <h2 className="text-xl font-semibold text-brand-900">Trusted by fleets across Ontario</h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
          Velocity Vehicle Transfers has moved light, medium and heavy-duty vehicles for utilities, waste management, truck dealers
          and leasing companies for over two decades, with digital safety inspections on every trip.
        </p>
      </section>
    </div>
  );
}
