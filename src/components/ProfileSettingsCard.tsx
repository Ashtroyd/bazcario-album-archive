"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProfile } from "@/app/actions/profile";
import { Avatar } from "@/components/Avatar";
import type { Visibility } from "@/lib/types";

const visibilityLabels = { friends: "Friends Only", public: "Public", private: "Private" };

/** The profile's avatar/name/email settings, collapsed to a view with an Edit button. */
export function ProfileSettingsCard({
  avatarUrl,
  displayName,
  email,
  visibility,
  hideActivity,
}: {
  avatarUrl: string | null;
  displayName: string | null;
  email: string | null;
  visibility: Visibility;
  hideActivity: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(formData: FormData) {
    setSaving(true);
    setError(null);
    try {
      const result = await updateProfile(formData);
      if (result.error) { setError(result.error); return; }
      setEditing(false); router.refresh();
    } catch { setError("Couldn't save your profile. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  if (!editing) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col items-center text-center">
          <Avatar url={avatarUrl} name={displayName} size={96} />
          <h2 className="mt-3 max-w-full section-title wrap-anywhere">{displayName || "No name yet"}</h2>
          <p className="max-w-full text-sm text-muted wrap-anywhere">{email}</p>
          <button type="button" onClick={() => setEditing(true)} className="btn btn-outline mt-3 bg-surface">Edit Profile</button>
        </div>
        <div>
          <dl className="list-group">
            <div className="list-row justify-between"><dt>Who Sees Your Ratings</dt><dd className="text-muted">{visibilityLabels[visibility]}</dd></div>
            <div className="list-row justify-between"><dt>Hide My Activity</dt><dd className="text-muted">{hideActivity ? "On" : "Off"}</dd></div>
          </dl>
          <p className="mt-2 px-4 text-xs text-muted">
            {visibility === "private" ? "Your ratings are visible only to you." : visibility === "public" ? "Your ratings are public." : "Your ratings are visible to you and your accepted friends."}
            {hideActivity ? " Your ratings and listens stay out of friends’ feeds." : ""}
          </p>
        </div>
      </div>
    );
  }

  return (
    <form action={handleSubmit} className="card space-y-4">
      {error && <p role="alert" data-tone="bad" className="notice">{error}</p>}
      <div className="flex items-center gap-4">
        <Avatar url={avatarUrl} name={displayName} size={64} />
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor="avatar">
            Picture
          </label>
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept="image/*"
            className="block w-full max-w-full text-sm text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-ivory file:px-4 file:font-semibold file:text-ink"
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="display_name">
          Display name
        </label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          defaultValue={displayName ?? ""}
          className="input"
        />
      </div>

      <div>
        <label className="label" htmlFor="profile-email">Email</label>
        <input
          id="profile-email"
          type="email"
          value={email ?? ""}
          disabled
          className="input opacity-60"
        />
      </div>

      <div>
        <label className="label" htmlFor="visibility">Who sees your ratings</label>
        <select id="visibility" name="visibility" defaultValue={visibility} className="input">
          <option value="friends">Friends Only</option>
          <option value="public">Public</option>
          <option value="private">Private, only me</option>
        </select>
        <p className="mt-1.5 px-4 text-xs text-muted">
          Controls ratings, reviews and monthly favourites. Your name remains discoverable to signed-in users for friend requests.
        </p>
      </div>

      <div>
        <input type="hidden" name="hide_activity_field" value="1" />
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 px-4">
          <span>
            <span className="block text-ink">Hide My Activity</span>
            <span className="block text-xs text-muted">
              Your ratings, listens and added albums won&apos;t appear in friends&apos; feeds or notifications. Friends can still open your profile.
            </span>
          </span>
          <input type="checkbox" role="switch" name="hide_activity" defaultChecked={hideActivity} className="switch" />
        </label>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={saving}
          className="btn btn-outline"
        >
          Cancel
        </button>
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
