"use client";

import { useRef, useState } from "react";
import { saveRatingMeta, type RatingMetaSaveState } from "@/app/actions/ratings";
import type { Rating, Track } from "@/lib/types";

const INITIAL_STATE: RatingMetaSaveState = { status: "idle", message: "" };

type Field = "first_listen_date" | "favorite_track_id" | "least_favorite_track_id" | "notes";
type Snapshot = Record<Field, string>;
type FieldFeedback = Partial<Record<Field, { status: "saving" | "saved" | "error"; message?: string }>>;

export function RatingMetaForm({
  albumId,
  tracks,
  rating,
}: {
  albumId: string;
  tracks: Track[];
  rating: Rating | null;
}) {
  const [values, setValues] = useState<Snapshot>({
    first_listen_date: rating?.first_listen_date ?? "",
    favorite_track_id: rating?.favorite_track_id ?? "",
    least_favorite_track_id: rating?.least_favorite_track_id ?? "",
    notes: rating?.notes ?? "",
  });
  const [feedback, setFeedback] = useState<FieldFeedback>({});
  const queueRef = useRef(Promise.resolve());
  const latestTargetRef = useRef(JSON.stringify(values));
  const statusRef = useRef<HTMLSpanElement>(null);
  const requestIdsRef = useRef<Partial<Record<Field, number>>>({});

  function enqueueSave(field: Field, next: Snapshot, force = false) {
    const serialized = JSON.stringify(next);
    if (!force && serialized === latestTargetRef.current) return;
    latestTargetRef.current = serialized;

    const requestId = (requestIdsRef.current[field] ?? 0) + 1;
    requestIdsRef.current[field] = requestId;
    setFeedback((current) => ({ ...current, [field]: { status: "saving" } }));

    const formData = new FormData();
    formData.set("album_id", albumId);
    for (const [name, value] of Object.entries(next)) formData.set(name, value);

    queueRef.current = queueRef.current.then(async () => {
      try {
        const result = await saveRatingMeta(INITIAL_STATE, formData);
        if (requestIdsRef.current[field] !== requestId) return;
        setFeedback((current) => {
          if (result.status !== "success") return { ...current, [field]: { status: "error", message: result.message } };
          // Each save sends the whole form, so this one also mended any that failed before it.
          const waiting = Object.entries(current).filter(([, state]) => state.status === "saving");
          return { ...Object.fromEntries(waiting), [field]: { status: "saved" } };
        });
        if (result.status !== "success" && latestTargetRef.current === serialized) {
          latestTargetRef.current = "";
        }
      } catch {
        if (requestIdsRef.current[field] !== requestId) return;
        setFeedback((current) => ({
          ...current,
          [field]: { status: "error", message: "Not saved. Check your connection." },
        }));
        if (latestTargetRef.current === serialized) latestTargetRef.current = "";
      }
    });
  }

  function update(field: Field, value: string, saveNow: boolean) {
    const next = { ...values, [field]: value };
    setValues(next);
    if (saveNow) enqueueSave(field, next);
  }

  const states = Object.entries(feedback) as [Field, NonNullable<FieldFeedback[Field]>][];
  const failed = states.find(([, state]) => state.status === "error");
  const saving = states.some(([, state]) => state.status === "saving");

  return (
    <div className="space-y-5">
      <div className="list-group">
        <label className="form-row">
          <span className="form-label">First Listen</span>
          <input
            type="date"
            name="first_listen_date"
            value={values.first_listen_date}
            onChange={(event) => update("first_listen_date", event.target.value, true)}
            autoComplete="off"
            className="form-date"
          />
        </label>
        <label className="form-row">
          <span className="form-label">Favourite Track</span>
          <select
            name="favorite_track_id"
            value={values.favorite_track_id}
            onChange={(event) => update("favorite_track_id", event.target.value, true)}
            autoComplete="off"
            className="form-value"
          >
            <option value="">None</option>
            {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
          </select>
        </label>
        <label className="form-row">
          <span className="form-label">Least Favourite</span>
          <select
            name="least_favorite_track_id"
            value={values.least_favorite_track_id}
            onChange={(event) => update("least_favorite_track_id", event.target.value, true)}
            autoComplete="off"
            className="form-value"
          >
            <option value="">None</option>
            {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
          </select>
        </label>
      </div>

      <div>
        <div className="list-group">
          <textarea
            name="notes"
            value={values.notes}
            onChange={(event) => update("notes", event.target.value, false)}
            onBlur={() => enqueueSave("notes", values)}
            placeholder="Album notes"
            aria-label="Album notes"
            autoComplete="off"
            className="form-area"
          />
        </div>
        <p className="form-foot flex flex-wrap items-center gap-x-2">
          <span ref={statusRef} role="status" tabIndex={-1} className={failed ? "text-danger outline-none" : "outline-none"}>
            {saving ? "Saving…" : failed ? (failed[1].message ?? "Not saved.") : states.length ? "Saved" : "Changes save automatically."}
          </span>
          {failed && !saving ? (
            <button type="button" onClick={() => {
                enqueueSave(failed[0], values, true);
                // This button goes while it saves.
                statusRef.current?.focus({ preventScroll: true });
              }} className="min-h-11 cursor-pointer font-semibold text-danger underline underline-offset-2 dense:min-h-6">
              Try Again
            </button>
          ) : null}
        </p>
      </div>
    </div>
  );
}
