import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { Badge, Empty, PageHeader, formatDate } from "@/components/ui";

export const metadata = { title: "Texts & emails" };

export default async function NotificationLog() {
  await requireRole("admin");
  const { data } = await db().from("notification_log").select("*").order("created_at", { ascending: false }).limit(200);
  return (
    <div>
      <PageHeader title="Texts & emails sent" subtitle="The latest 200 messages. Turn events on or off in Settings." />
      {!data?.length ? <Empty>Nothing sent yet.</Empty> : (
        <ul className="space-y-2">
          {data.map((n) => (
            <li key={n.id} className="card text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge color={n.status === "sent" ? "green" : n.status === "failed" ? "red" : "gray"}>{n.status}</Badge>
                <span className="font-medium">{n.channel.toUpperCase()} · {n.event}</span>
                <span className="text-slate-500">to {n.recipient}</span>
                <span className="ml-auto text-xs text-slate-500">{formatDate(n.created_at, true)}</span>
              </div>
              <p className="mt-1 text-slate-700">{n.body}</p>
              {n.error && <p className="text-xs text-red-700">{n.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
