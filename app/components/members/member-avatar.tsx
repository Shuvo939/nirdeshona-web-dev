/** Round member photo, or initials on a dark disc when there is none. */
export default function MemberAvatar({
  name,
  url,
  className = "h-12 w-12 text-sm",
}: {
  name: string | null;
  url: string | null;
  className?: string;
}) {
  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-950 font-semibold text-white ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}
