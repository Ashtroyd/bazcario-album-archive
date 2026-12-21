import { authenticateExtensionRequest } from "@/lib/extension/auth";
import {
  extensionJson,
  extensionOptions,
  extensionUnauthorized,
} from "@/lib/extension/http";

export function OPTIONS() {
  return extensionOptions();
}

/** The "share what I'm playing" switch in the extension panel. */
export async function PUT(request: Request) {
  const auth = await authenticateExtensionRequest(request);
  if (!auth) return extensionUnauthorized();

  const body = (await request.json().catch(() => null)) as { share?: unknown } | null;
  if (typeof body?.share !== "boolean") {
    return extensionJson({ error: "Choose whether to share." }, { status: 400 });
  }
  const { data, error } = await auth.admin
    .from("profiles")
    .update({ share_listening: body.share })
    .eq("id", auth.userId)
    .select("share_listening, hide_activity")
    .maybeSingle();
  if (error || !data) return extensionJson({ error: "Could not change sharing. Try again." }, { status: 500 });
  return extensionJson({
    shareListening: data.share_listening === true,
    activityHidden: data.hide_activity === true,
  });
}
