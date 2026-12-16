import { redirect } from "next/navigation";
import { homeFor, requireRole } from "@/lib/auth";

export default async function Dashboard() {
  const user = await requireRole();
  redirect(homeFor(user.role));
}
