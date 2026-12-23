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
  const [picture, setPicture] = useState<string | null>(null);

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
          <button type="button" onClick={() => { setPicture(null); setError(null); setEditing(true); }} className="btn btn-outline mt-3 bg-surface">Edit Profile</button>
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
    <form action={handleSubmit} className="space-y-5" aria-describedby={error ? "profile-error" : undefined}>
      <div className="flex flex-col items-center text-center">
        <Avatar url={avatarUrl} name={displayName} size={96} />
        <label className="btn btn-ghost relative mt-2 text-base font-medium has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent">
          Change Picture
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept="image/*"
            onChange={(e) => setPicture(e.target.files?.[0]?.name ?? null)}
            className="sr-only"
          />
        </label>
        <p aria-live="polite" className="max-w-full px-4 text-xs text-muted wrap-anywhere">{picture}</p>
      </div>

      <div className="list-group">
        <label className="form-row" data-text>
          <span className="form-label">Name</span>
          <input
            id="display_name"
            name="display_name"
            type="text"
            aria-label="Display name"
            defaultValue={displayName ?? ""}
            placeholder="Your name"
            className="form-value"
          />
        </label>
        <label className="form-row" data-text>
          <span className="form-label">Email</span>
          <input id="profile-email" type="email" value={email ?? ""} disabled className="form-value text-muted" />
        </label>
      </div>

      <div>
        <div className="list-group">
          <label className="form-row">
            <span className="form-label">Who Sees Your Ratings</span>
            <select id="visibility" name="visibility" defaultValue={visibility} aria-describedby="visibility-help" className="form-value">
              <option value="friends">Friends Only</option>
              <option value="public">Public</option>
              <option value="private">Private, only me</option>
            </select>
          </label>
        </div>
        <p id="visibility-help" className="form-foot">
          Controls ratings, reviews and monthly favourites. Your name remains discoverable to signed-in users for friend requests.
        </p>
      </div>

      <div>
        <input type="hidden" name="hide_activity_field" value="1" />
        <div className="list-group">
          <label className="form-row cursor-pointer justify-between">
            Hide My Activity
            <input type="checkbox" role="switch" name="hide_activity" defaultChecked={hideActivity} aria-describedby="hide-activity-help" className="switch" />
          </label>
        </div>
        <p id="hide-activity-help" className="form-foot">
          Your ratings, listens and added albums won&apos;t appear in friends&apos; feeds or notifications. Friends can still open your profile.
        </p>
      </div>

      {error && <p id="profile-error" role="alert" className="form-foot text-danger">{error}</p>}

      <div className="flex gap-2 pt-1 [&>*]:flex-1 lg:justify-end lg:[&>*]:flex-none">
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className="btn btn-outline">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
