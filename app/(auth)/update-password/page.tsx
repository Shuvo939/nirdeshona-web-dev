import { redirect } from "next/navigation";

import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";

// Was the landing page of Supabase's reset link. Resets now use an emailed code.
export default async function UpdatePasswordPage() {
  redirect(localizePath(await getLocale(), "/forgot-password"));
}
