"use client";

import { compressImage } from "@/lib/image-compress";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, CheckCircle2, Loader2, XCircle } from "lucide-react";

import ConfirmDialog from "@/app/components/confirm-dialog";
import Link from "@/app/components/locale-link";

import AvatarCropper from "@/app/components/avatar-cropper";
import { checkUsername, updateProfile } from "@/app/account-actions";
import { normalizeUsername, USERNAME_MAX } from "@/lib/usernames";
import type { FormState } from "@/app/(account)/client/actions";
import { useI18n } from "@/lib/i18n/client";

const inputClass =
  "w-full rounded-xl border border-neutral-200 bg-white px-3.5 text-sm text-neutral-900 outline-none transition focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10";

export default function ProfileForm({
  initial,
  between,
}: {
  between?: React.ReactNode;
  initial: { fullName: string; email: string; phone: string; company: string; bio: string; avatarUrl: string | null; username: string; userId: string; siteHost: string };
}) {
  const router = useRouter();
  const { L, num, tm, tfe } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, {});
  const [avatar, setAvatar] = useState(initial.avatarUrl);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [bioLength, setBioLength] = useState(initial.bio.length);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
  }, [cropSrc]);

  async function pick(original: File) {
    setAvatarError(null);
    if (!original.type.startsWith("image/")) {
      setAvatarError(L("Please choose an image file.", "একটি ছবির ফাইল বেছে নিন।"));
      return;
    }
    setUploading(true);
    try {
      // Shrink huge photos first so the editor stays smooth on phones.
      const file = await compressImage(original, { maxEdge: 2000, targetBytes: 1.5 * 1024 * 1024 });
      setCropSrc(URL.createObjectURL(file));
    } catch (e) {
      setAvatarError(e instanceof Error ? e.message : L("Couldn't open that image.", "ছবিটি খোলা যায়নি।"));
    } finally {
      setUploading(false);
    }
  }
  const errors = tfe(state.fieldErrors) ?? {};

  async function upload(file: File) {
    setAvatarError(null);
    setUploading(true);
    const data = new FormData();
    data.append("file", file);
    const res = await fetch("/api/account/avatar", { method: "POST", body: data });
    const json = await res.json().catch(() => ({}));
    setUploading(false);
    if (!res.ok) {
      throw new Error(tm(json.error) ?? L("Upload failed. Please try again.", "আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।"));
    }
    setAvatar(json.url);
    setCropSrc(null);
    router.refresh();
  }

  async function removeAvatar() {
    setUploading(true);
    await fetch("/api/account/avatar", { method: "DELETE" });
    setUploading(false);
    setAvatar(null);
    router.refresh();
  }

  const [confirmRemove, setConfirmRemove] = useState(false);
  const initials = (initial.fullName || initial.email).slice(0, 1).toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:gap-5 sm:p-6">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-100 text-2xl font-semibold text-neutral-600 sm:h-20 sm:w-20">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt={L("Your profile photo", "আপনার প্রোফাইল ছবি")} className="h-full w-full object-cover" />
          ) : (
            initials
          )}
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="h-5 w-5 animate-spin text-neutral-700" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-neutral-950">{L("Profile photo", "প্রোফাইল ছবি")}</p>
          <p className="mt-0.5 text-xs text-neutral-500">{L("JPG, PNG or WebP. You can crop it before saving.", "JPG, PNG বা WebP। সেভের আগে ক্রপ করে নিতে পারবেন।")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-9 items-center rounded-full border border-neutral-300 bg-white px-4 text-xs font-semibold text-neutral-900 transition hover:border-neutral-400 hover:bg-neutral-50 disabled:opacity-60"
            >
              {avatar ? L("Change photo", "ছবি বদলান") : L("Upload photo", "ছবি আপলোড করুন")}
            </button>
            {avatar && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => setConfirmRemove(true)}
                className="h-9 rounded-full px-2 text-xs font-semibold text-neutral-500 transition hover:text-red-600 disabled:opacity-60"
              >
                {L("Remove", "সরান")}
              </button>
            )}
          </div>
          {avatarError && <p className="mt-2 text-xs text-red-600">{avatarError}</p>}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) pick(file);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {confirmRemove && (
        <ConfirmDialog
          title={L("Remove profile photo?", "প্রোফাইল ছবি সরাবেন?")}
          description={L("Your initial will show instead. You can upload a new photo any time.", "ছবির জায়গায় আপনার নামের প্রথম অক্ষর দেখাবে। যেকোনো সময় নতুন ছবি দিতে পারবেন।")}
          confirmLabel={L("Remove", "সরান")}
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            setConfirmRemove(false);
            void removeAvatar();
          }}
        />
      )}

      {cropSrc && <AvatarCropper src={cropSrc} onCancel={() => setCropSrc(null)} onSave={upload} />}

      {between}

      <form action={action} className="flex flex-col gap-5 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label={L("Full name", "পুরো নাম")} error={errors.fullName}>
            <input name="fullName" defaultValue={initial.fullName} required maxLength={100} className={`${inputClass} h-11`} />
          </Field>
          <Field label={L("Email", "ইমেইল")} hint={L("Change it in Settings", "সেটিংসে গিয়ে বদলান")}>
            <input value={initial.email} disabled className={`${inputClass} h-11 bg-neutral-50 text-neutral-500`} />
          </Field>
          <Field label={L("Phone", "ফোন")} error={errors.phone} hint={L("Only visible to our team", "শুধু আমাদের টিম দেখতে পাবে")}>
            <input name="phone" type="tel" defaultValue={initial.phone} maxLength={30} placeholder="+880…" className={`${inputClass} h-11`} />
          </Field>
          <Field label={L("Organisation", "প্রতিষ্ঠান")} error={errors.company}>
            <input name="company" defaultValue={initial.company} maxLength={120} className={`${inputClass} h-11`} />
          </Field>
        </div>
        <UsernameField initial={initial.username} userId={initial.userId} siteHost={initial.siteHost} error={errors.username} saved={Boolean(state.ok && !pending)} />
        <Field label={L("About you", "আপনার সম্পর্কে")} error={errors.bio} hint={`${num(bioLength)}/${num(500)}`}>
          <textarea
            name="bio"
            rows={4}
            maxLength={500}
            defaultValue={initial.bio}
            onChange={(e) => setBioLength(e.target.value.length)}
            className={`${inputClass} py-3 leading-6`}
          />
        </Field>
        <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
          {state.ok && !pending && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {L("Profile saved", "প্রোফাইল সেভ হয়েছে")}
            </p>
          )}
          {state.error && <p className="text-sm text-red-600">{tm(state.error)}</p>}
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neutral-950 px-6 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60"
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {L("Save changes", "পরিবর্তন সেভ করুন")}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-2 flex items-center justify-between text-sm font-medium text-neutral-800">
          {label}
          {hint && <span className="text-xs font-normal text-neutral-400">{hint}</span>}
        </span>
        {children}
      </label>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Username with a live availability check and a preview of the public link.
 * Empty means the profile link keeps using the member id.
 */
function UsernameField({ initial, userId, siteHost, error, saved }: { initial: string; userId: string; siteHost: string; error?: string; saved: boolean }) {
  const { L, tm } = useI18n();
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<{ name: string; ok: boolean; error?: string } | null>(null);
  const name = normalizeUsername(value);
  const changed = name !== initial;

  useEffect(() => {
    if (!changed || !name) return;
    let live = true;
    const t = setTimeout(async () => {
      const res = await checkUsername(name).catch(() => null);
      if (live && res) setStatus({ name: res.name, ok: res.ok, error: res.error });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name, changed]);

  const current = status && status.name === name ? status : null;
  const shownError = error ?? (changed && current && !current.ok ? tm(current.error) ?? current.error : undefined);
  const path = `/members/${name || userId}`;

  return (
    <div>
      <label className="block">
        <span className="mb-2 flex items-center justify-between text-sm font-medium text-neutral-800">
          {L("Username", "ইউজারনেম")}
          <span className="text-xs font-normal text-neutral-400">{L("Optional", "ঐচ্ছিক")}</span>
        </span>
        <span
          className={`flex h-11 items-center rounded-xl border bg-white transition focus-within:ring-2 ${
            shownError ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/10" : "border-neutral-200 focus-within:border-neutral-950 focus-within:ring-neutral-950/10"
          }`}
        >
          <AtSign className="ml-3.5 h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
          <input
            name="username"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\s/g, "").toLowerCase().slice(0, USERNAME_MAX + 1))}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            placeholder={L("e.g. rahim.uddin", "যেমন rahim.uddin")}
            aria-invalid={Boolean(shownError)}
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm text-neutral-900 outline-none"
          />
          <span className="mr-3 flex w-5 shrink-0 justify-center" aria-live="polite">
            {changed && name && !current && <Loader2 className="h-4 w-4 animate-spin text-neutral-400" aria-label={L("Checking", "যাচাই হচ্ছে")} />}
            {changed && current?.ok && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label={L("Available", "পাওয়া যাবে")} />}
            {changed && current && !current.ok && <XCircle className="h-4 w-4 text-red-500" aria-hidden />}
          </span>
        </span>
      </label>
      {shownError ? (
        <p className="mt-1.5 text-xs text-red-600">{shownError}</p>
      ) : (
        <p className="mt-1.5 break-all text-xs text-neutral-500">
          {changed && current?.ok && name ? L("Available — save to use it. ", "পাওয়া যাবে — ব্যবহার করতে সেভ করুন। ") : null}
          {L("Your public profile: ", "আপনার পাবলিক প্রোফাইল: ")}
          {saved || !changed ? (
            <Link href={path} className="font-medium text-neutral-800 hover:underline">
              {siteHost}
              {path}
            </Link>
          ) : (
            <span className="font-medium text-neutral-800">
              {siteHost}
              {path}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
