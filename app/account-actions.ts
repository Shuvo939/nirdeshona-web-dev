"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { FormState } from "@/app/(account)/client/actions";
import { endSession, getSessionUser } from "@/lib/auth/session";
import { sql } from "@/lib/db";
import { allowRequest } from "@/lib/rate-limit";
import { normalizeUsername, USERNAME_MESSAGE, usernameProblem } from "@/lib/usernames";

const ProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(100, "Name is too long"),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number is too long")
    .regex(/^[+\d\s()-]*$/, "Use digits, spaces and + only"),
  company: z.string().trim().max(120, "Organisation name is too long"),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters"),
  username: z.string().max(60).transform(normalizeUsername),
});

/** Is this username free for the signed-in person? Used by the live check in the form. */
export async function checkUsername(input: string): Promise<{ ok: boolean; name: string; error?: string }> {
  const user = await getSessionUser();
  const name = normalizeUsername(input);
  if (!user) return { ok: false, name, error: "Please sign in again." };
  if (!name) return { ok: true, name };
  const problem = usernameProblem(name, { isStaff: user.role === "ADMIN" });
  if (problem) return { ok: false, name, error: USERNAME_MESSAGE[problem].en };
  const [taken] = await sql`
    select 1 from profiles where username = ${name} and id <> ${user.id}
    union all
    select 1 from username_redirects where username = ${name} and user_id <> ${user.id}
    limit 1
  `;
  return taken ? { ok: false, name, error: USERNAME_MESSAGE.taken.en } : { ok: true, name };
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { error: "Please sign in again." };

  const parsed = ProfileSchema.safeParse({
    fullName: formData.get("fullName") ?? "",
    phone: formData.get("phone") ?? "",
    company: formData.get("company") ?? "",
    bio: formData.get("bio") ?? "",
    username: formData.get("username") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] ??= issue.message;
    }
    return { fieldErrors };
  }

  const { fullName, phone, company, bio, username } = parsed.data;

  const [current] = await sql`select username from profiles where id = ${user.id}`;
  const previous = (current?.username as string | null) ?? null;
  const nextUsername = username || null;
  if (nextUsername !== previous) {
    if (nextUsername) {
      const check = await checkUsername(nextUsername);
      if (!check.ok) return { fieldErrors: { username: check.error ?? USERNAME_MESSAGE.taken.en } };
    }
    if (!(await allowRequest("username", user.id, 5, 24 * 3600))) {
      return { fieldErrors: { username: "You've changed your username too often today. Try again tomorrow." } };
    }
  }

  try {
    await sql.begin(async (tx) => {
      await tx`
        update profiles
        set full_name = ${fullName}, phone = ${phone || null}, company = ${company || null}, bio = ${bio || null},
            username = ${nextUsername}
        where id = ${user.id}
      `;
      if (nextUsername !== previous) {
        // The old name keeps pointing here; taking back your own old name clears it.
        if (previous) {
          await tx`
            insert into username_redirects (username, user_id) values (${previous}, ${user.id})
            on conflict (username) do update set user_id = excluded.user_id, created_at = now()
          `;
        }
        if (nextUsername) await tx`delete from username_redirects where username = ${nextUsername} and user_id = ${user.id}`;
      }
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { fieldErrors: { username: USERNAME_MESSAGE.taken.en } };
    throw e;
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOutEverywhere() {
  await endSession({ everywhere: true });
  redirect("/login");
}
