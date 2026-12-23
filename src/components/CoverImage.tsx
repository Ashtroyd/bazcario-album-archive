import Image from "next/image";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";
import { cn } from "@/lib/utils";

/** `sizes` presets for the common cover layouts. */
export const COVER_SIZES = {
  /** Small list thumbnails (~40–80px). The default. */
  thumb: "96px",
  /** Library / dashboard grids: 2 columns on phones, 3–4 on wider screens. */
  grid: "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px",
  /** Library covers with scores: 2 across on phones, 5 on computers. */
  tile: "(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 208px",
  /** Library covers only: 3 across on phones, 8 on computers. */
  wall: "(max-width: 639px) 32vw, (max-width: 1023px) 19vw, 140px",
  /** Hero covers such as the album page header. */
  hero: "(max-width: 899px) 208px, 384px",
  /** The same header while an album is still being scored. */
  compact: "(max-width: 639px) 128px, 208px",
} as const;

export function CoverImage({
  url,
  alt,
  className,
  priority = false,
  sizes = COVER_SIZES.thumb,
}: {
  url?: string | null;
  alt: string;
  /** Corners follow `sizes`: 8px for thumbnails, 14px for the rest. Any rounded-* class here replaces that. */
  className?: string;
  priority?: boolean;
  /** Rendered width hint so the optimizer serves a right-sized file. */
  sizes?: string;
}) {
  const corners = className?.includes("rounded") ? "" : sizes === COVER_SIZES.thumb ? "rounded-thumb" : "rounded-cover";
  if (url) {
    const classes = cn(corners, "bg-ivory object-cover", className);
    // Only hosts listed in next.config `images.remotePatterns` can be
    // optimized; anything else (e.g. a legacy URL) falls back to a plain img.
    if (normalizeTrustedCoverUrl(url)) {
      return (
        <Image
          src={url}
          alt={alt}
          width={640}
          height={640}
          sizes={sizes}
          preload={priority}
          loading={priority ? "eager" : "lazy"}
          className={classes}
        />
      );
    }
    return (
      <img
        src={url}
        alt={alt}
        width={640}
        height={640}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        className={classes}
      />
    );
  }
  return (
    <div
      className={cn(
        corners,
        "flex items-center justify-center bg-ivory text-3xl text-muted",
        className,
      )}
      aria-label={alt}
    >
      ♪
    </div>
  );
}
