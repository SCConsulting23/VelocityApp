import Link from "next/link";

export const metadata = { title: "Sign up" };

export default function SignupChooser() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-2 text-center text-3xl font-bold text-brand-900">Join Velocity</h1>
      <p className="mb-8 text-center text-slate-600">Tell us who you are to get started.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/signup/customer" className="card block transition hover:border-brand-600 hover:shadow-md">
          <div className="mb-2 text-3xl">🏢</div>
          <h2 className="text-lg font-semibold text-brand-900">I need vehicles moved</h2>
          <p className="mt-1 text-sm text-slate-600">
            Logistics, trucking, utilities, car dealers, or a private one-off move. Post transfer jobs anywhere in Canada and choose from sealed driver bids.
          </p>
        </Link>
        <Link href="/signup/driver" className="card block transition hover:border-accent-500 hover:shadow-md">
          <div className="mb-2 text-3xl">🚚</div>
          <h2 className="text-lg font-semibold text-brand-900">I want to drive</h2>
          <p className="mt-1 text-sm text-slate-600">
            Professional drivers from across Canada. Sign up, finish your registration, get approved, then bid on transfer jobs near you.
          </p>
        </Link>
      </div>
    </div>
  );
}
