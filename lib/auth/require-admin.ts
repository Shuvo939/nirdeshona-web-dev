import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/auth/session";

// Call at the top of any admin Server Component / Server Action.
// Redirects to /login if not logged in, or / if logged in but not an admin.
export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/");
  return { userId: user.id, fullName: user.fullName };
}
