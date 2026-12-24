import Image from "next/image";
import { initials } from "@/lib/utils";

/** Avatars uploaded through the profile page live in our own Supabase bucket. */
function isOwnAvatarUrl(url: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.hostname === new URL(base).hostname &&
      u.pathname.startsWith("/storage/v1/object/public/avatars/")
    );
  } catch {
    return false;
  }
}

/** Colours for people without a photo; white reads on all of them. */
const PEOPLE = ["#b5442a", "#2f6fa8", "#8a5a2b", "#8a4c9e", "#3c7a57", "#6e5aa8"];

/** From the first name, so "Priya" and "Priya Nair" match. */
function personColor(name?: string | null): string {
  let sum = 0;
  for (const letter of name?.trim().split(/\s+/)[0] ?? "") sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return PEOPLE[sum % PEOPLE.length];
}

export function Avatar({
  url,
  name,
  size = 32,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (url) {
    if (isOwnAvatarUrl(url)) {
      return (
        <Image
          src={url}
          alt={name ?? "avatar"}
          width={size}
          height={size}
          style={style}
          className="shrink-0 rounded-full object-cover"
        />
      );
    }
    return (
      <img
        src={url}
        alt={name ?? "avatar"}
        style={style}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  // Spans, because avatars also sit inside paragraphs, where a <div> isn't allowed.
  return (
    <span
      style={{ ...style, background: personColor(name) }}
      className="flex shrink-0 items-center justify-center rounded-full font-semibold tracking-normal text-white"
    >
      <span style={{ fontSize: size * 0.38 }}>{initials(name)}</span>
    </span>
  );
}
