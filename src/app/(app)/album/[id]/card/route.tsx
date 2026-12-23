import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";
import { scoreTier } from "@/lib/scoreTier";
import { formatScore } from "@/lib/utils";
import type { CoverColors } from "@/lib/types";
import { panelColors } from "@/lib/coverColors";

/** A shareable rating card (PNG) for the signed-in user's rating of an album. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: album } = await supabase
    .from("albums")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!album) return new Response("Not found", { status: 404 });

  let overall: number | null = null;
  let favName: string | null = null;
  if (user) {
    const { data: r } = await supabase
      .from("ratings")
      .select("overall_rating, favorite_track_id")
      .eq("album_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    overall = r?.overall_rating != null ? Number(r.overall_rating) : null;
    if (r?.favorite_track_id) {
      const { data: t } = await supabase
        .from("tracks")
        .select("name")
        .eq("id", r.favorite_track_id)
        .maybeSingle();
      favName = t?.name ?? null;
    }
  }

  const { bg, accent, muted } = panelColors(album.cover_colors as CoverColors | null);
  const scoreText = formatScore(overall);
  const coverUrl = normalizeTrustedCoverUrl(album.cover_image_url);

  const title = String(album.title);
  const word = scoreTier(overall);
  // The system font only exists on people's own devices, so this uses the one next/og
  // carries (Geist). It has a single weight: size and colour do the work of bold.
  return new ImageResponse(
    (
      <div style={{ width: "1200px", height: "630px", display: "flex", alignItems: "center", gap: "64px", padding: "72px", background: bg, color: "#ffffff" }}>
        {coverUrl ? (
          <img src={coverUrl} alt="" width={440} height={440} style={{ objectFit: "cover", borderRadius: 36, boxShadow: "0 28px 70px rgba(0,0,0,0.45)" }} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "block", lineClamp: 3, fontSize: title.length > 60 ? 40 : title.length > 28 ? 48 : 60, lineHeight: 1.12, letterSpacing: "-0.03em", wordBreak: "break-word" }}>{title}</div>
          <div style={{ display: "block", lineClamp: 1, fontSize: 34, color: accent, marginTop: 10 }}>{String(album.artist)}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 30 }}>
            {overall != null ? <div style={{ fontSize: 150, lineHeight: 1, letterSpacing: "-0.01em" }}>{scoreText}</div> : null}
            <div style={{ fontSize: 32, color: muted }}>{word ? `out of 10, ${word.toLowerCase()}` : "Not rated yet"}</div>
          </div>
          {favName ? <div style={{ display: "block", lineClamp: 1, fontSize: 28, color: muted, marginTop: 22 }}>{`Favourite: ${favName}`}</div> : null}
          <div style={{ fontSize: 24, color: muted, marginTop: 36 }}>Bazcario&apos;s Album Archive</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
