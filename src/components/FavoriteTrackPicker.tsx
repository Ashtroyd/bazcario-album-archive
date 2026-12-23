"use client";

import { setFavoriteTrack } from "@/app/actions/profile";
import { ActionForm } from "@/components/ui/ActionForm";

type T = { id: string; name: string; album: string | null };

export function FavoriteTrackPicker({
  tracks,
  current,
  album,
}: {
  tracks: T[];
  current: string | null;
  /** The album the chosen track is on. */
  album: string | null;
}) {
  const groups = new Map<string, T[]>();
  for (const t of tracks) {
    const key = t.album ?? "Other";
    const arr = groups.get(key) ?? [];
    arr.push(t);
    groups.set(key, arr);
  }

  return (
    <ActionForm latest action={setFavoriteTrack} problem="Your favourite track wasn’t saved." className="[&>.form-foot]:mt-0 [&>.form-foot]:pb-3">
      <label className="form-row py-1.5">
        <span className="form-label max-w-1/2">
          Favourite Track
          {album ? <span className="block truncate text-xs text-muted">{album}</span> : null}
        </span>
        <select
          name="favorite_track_id"
          defaultValue={current ?? ""}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="form-value"
        >
          <option value="">None</option>
          {[...groups.entries()].map(([album, ts]) => (
            <optgroup key={album} label={album}>
              {ts.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
