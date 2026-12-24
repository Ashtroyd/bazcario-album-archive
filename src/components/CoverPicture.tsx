"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";
import { cn } from "@/lib/utils";

/** The picture inside CoverImage. A missing cover, or one that won't load, becomes a ♪ tile. */
export function CoverPicture({
  url,
  alt,
  className,
  priority,
  sizes,
}: {
  url?: string | null;
  alt: string;
  className: string;
  priority: boolean;
  sizes: string;
}) {
  const [failed, setFailed] = useState(false);
  // It may have failed before the page was ready to hear about it.
  const check = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.currentSrc && image.naturalWidth === 0) setFailed(true);
  }, []);

  if (!url || failed) {
    return (
      <div
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className={cn("flex items-center justify-center bg-ivory text-3xl text-muted", className)}
      >
        ♪
      </div>
    );
  }

  const shared = {
    ref: check,
    src: url,
    alt,
    "data-cover": "",
    width: 640,
    height: 640,
    onError: () => setFailed(true),
    className: cn("bg-ivory object-cover", className),
  };
  // Only hosts listed in next.config `images.remotePatterns` can be
  // optimized; anything else (e.g. a legacy URL) falls back to a plain img.
  if (normalizeTrustedCoverUrl(url)) {
    return <Image {...shared} alt={alt} sizes={sizes} preload={priority} loading={priority ? "eager" : "lazy"} />;
  }
  return <img {...shared} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} />;
}
