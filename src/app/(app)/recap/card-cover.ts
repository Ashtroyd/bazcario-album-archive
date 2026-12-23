import { getImageProps } from "next/image";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";

/** Served from our own address where possible: a browser won't save a picture drawn from someone else's. */
export function cardCover(url: string | null): string | null {
  return url && normalizeTrustedCoverUrl(url) ? getImageProps({ src: url, alt: "", width: 640, height: 640 }).props.src : url;
}
