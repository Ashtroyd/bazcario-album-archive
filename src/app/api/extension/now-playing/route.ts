import { authenticateExtensionRequest } from "@/lib/extension/auth";
import {
  extensionJson,
  extensionOptions,
  extensionUnauthorized,
} from "@/lib/extension/http";
import { parseNowPlaying } from "@/lib/now-playing";

export function OPTIONS() {
  return extensionOptions();
}

/** The track that just started. Nothing is saved unless the listener shares. */
export async function PUT(request: Request) {
  const auth = await authenticateExtensionRequest(request);
  if (!auth) return extensionUnauthorized();

  const row = parseNowPlaying(await request.json().catch(() => null), Date.now());
  if (!row) return extensionJson({ error: "A valid Spotify track is required." }, { status: 400 });

  const { data: profile } = await auth.admin
    .from("profiles")
    .select("share_listening, hide_activity")
    .eq("id", auth.userId)
    .maybeSingle();
  if (!profile?.share_listening || profile.hide_activity) return extensionJson({ sharing: false });

  const { error } = await auth.admin
    .from("now_playing")
    .upsert({ user_id: auth.userId, ...row }, { onConflict: "user_id" });
  if (error) return extensionJson({ error: "Could not share this track." }, { status: 500 });
  return extensionJson({ sharing: true });
}

/** Paused or stopped: the track becomes "played just now". */
export async function DELETE(request: Request) {
  const auth = await authenticateExtensionRequest(request);
  if (!auth) return extensionUnauthorized();

  const now = new Date().toISOString();
  const { error } = await auth.admin
    .from("now_playing")
    .update({ playing_until: now })
    .eq("user_id", auth.userId)
    .gt("playing_until", now);
  if (error) return extensionJson({ error: "Could not update this track." }, { status: 500 });
  return extensionJson({ ok: true });
}
