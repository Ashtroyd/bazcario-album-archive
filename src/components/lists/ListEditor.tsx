"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteList, removeListItem, reorderList, setListItemNote, updateList } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { ScoreBadge } from "@/components/ScoreBadge";
import { AlbumAdder } from "@/components/lists/AlbumAdder";
import { moveItem } from "@/lib/lists";

export type ListEditorItem = {
  id: string;
  note: string | null;
  score: number | null;
  album: { id: string; title: string; artist: string; release_year: number | null; cover_image_url: string | null };
};

type ListInfo = { id: string; title: string; description: string | null; ranked: boolean };

function ItemNote({ listId, item }: { listId: string; item: ListEditorItem }) {
  const [value, setValue] = useState(item.note ?? "");
  const [saved, setSaved] = useState(item.note ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function save() {
    if (value.trim() === saved.trim()) return;
    setStatus("Saving…");
    startTransition(async () => {
      const result = await setListItemNote(listId, item.id, value);
      if (result.ok) setSaved(value);
      setStatus(result.ok ? "Saved" : result.error);
    });
  }

  return (
    <div className="mt-1">
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        maxLength={500}
        rows={2}
        aria-label={`Note for ${item.album.title}`}
        placeholder="Add a note…"
        className="input min-h-9 py-1.5 text-xs"
      />
      {status ? <span role="status" className="text-[11px] text-muted">{status}</span> : null}
    </div>
  );
}

export function ListEditor({
  isOwner,
  list,
  items,
  scoreLabel,
}: {
  isOwner: boolean;
  list: ListInfo;
  items: ListEditorItem[];
  scoreLabel: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(list.title);
  const [description, setDescription] = useState(list.description ?? "");
  const [ranked, setRanked] = useState(list.ranked);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byId = new Map(items.map((item) => [item.id, item]));
  // Use the local order only while it still matches the server's items.
  const ids = order && order.length === items.length && order.every((id) => byId.has(id)) ? order : items.map((i) => i.id);
  const shown = ids.map((id) => byId.get(id)!);

  function move(id: string, direction: "up" | "down") {
    const next = moveItem(ids, id, direction);
    if (next === ids) return;
    setOrder(next);
    setMessage(null);
    startTransition(async () => {
      const result = await reorderList(list.id, next);
      if (!result.ok) {
        setOrder(null);
        setMessage(result.error);
      }
    });
  }

  function remove(item: ListEditorItem) {
    setMessage(null);
    startTransition(async () => {
      const result = await removeListItem(list.id, item.id);
      setMessage(result.ok ? `Removed ${item.album.title}` : result.error);
      if (result.ok) setOrder(null);
    });
  }

  function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateList(list.id, { title, description: description || null, ranked });
      setMessage(result.ok ? "List saved" : result.error);
      if (result.ok) setEditing(false);
    });
  }

  function destroy() {
    if (!window.confirm(`Delete “${list.title}”? The albums and your ratings stay.`)) return;
    startTransition(async () => {
      const result = await deleteList(list.id);
      if (result.ok) router.push("/lists");
      else setMessage(result.error);
    });
  }

  return (
    <div className="space-y-5">
      {editing ? (
        <form onSubmit={saveDetails} className="surface-panel space-y-3 p-4">
          <label className="block">
            <span className="label">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} className="input" />
          </label>
          <label className="block">
            <span className="label">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={3} className="input" />
          </label>
          <label className="flex items-center gap-2 text-sm text-body">
            <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} />
            Ranked (show numbers)
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className="btn btn-primary">Save</button>
            <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost">Cancel</button>
            <button type="button" onClick={destroy} disabled={pending} className="btn btn-danger ml-auto">Delete list</button>
          </div>
        </form>
      ) : (
        <header className="space-y-2">
          <p className="eyebrow">{list.ranked ? "Ranked list" : "Collection"} · {items.length} {items.length === 1 ? "album" : "albums"}</p>
          <h1 className="font-serif text-3xl font-bold text-ink">{list.title}</h1>
          {list.description ? <p className="text-sm whitespace-pre-line text-body">{list.description}</p> : null}
          {isOwner ? (
            <button type="button" onClick={() => setEditing(true)} className="btn btn-outline text-xs">Edit details</button>
          ) : null}
        </header>
      )}

      {isOwner ? <AlbumAdder listId={list.id} existingAlbumIds={items.map((i) => i.album.id)} /> : null}
      {message ? <p role="status" className="text-xs text-muted">{message}</p> : null}

      {shown.length === 0 ? (
        <p className="surface-panel p-6 text-center text-sm text-muted">
          {isOwner ? "Search above to add the first album." : "This list is empty."}
        </p>
      ) : (
        <ol className="space-y-2">
          {shown.map((item, index) => (
            <li key={item.id} className="surface-item flex gap-3 p-3">
              {list.ranked ? (
                <span className="w-7 shrink-0 pt-3 text-center font-serif text-xl font-bold text-ink tabular-nums">{index + 1}</span>
              ) : null}
              <Link href={`/album/${item.album.id}`} className="shrink-0">
                <CoverImage url={item.album.cover_image_url} alt="" className="h-16 w-16 rounded-md" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/album/${item.album.id}`} className="block truncate text-sm font-medium text-ink hover:text-accent">
                  {item.album.title}
                </Link>
                <p className="truncate text-xs text-muted">
                  {item.album.artist}
                  {item.album.release_year ? ` · ${item.album.release_year}` : ""}
                </p>
                <p className="text-xs">
                  <span className="text-muted">{scoreLabel}: </span>
                  <ScoreBadge tier score={item.score} />
                </p>
                {isOwner ? (
                  <ItemNote listId={list.id} item={item} />
                ) : item.note ? (
                  <p className="mt-1 text-xs whitespace-pre-line text-body">{item.note}</p>
                ) : null}
              </div>
              {isOwner ? (
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {list.ranked ? (
                    <div className="flex gap-1">
                      <button type="button" onClick={() => move(item.id, "up")} disabled={pending || index === 0} aria-label={`Move ${item.album.title} up`} className="btn btn-ghost min-h-9 px-2 py-1">↑</button>
                      <button type="button" onClick={() => move(item.id, "down")} disabled={pending || index === shown.length - 1} aria-label={`Move ${item.album.title} down`} className="btn btn-ghost min-h-9 px-2 py-1">↓</button>
                    </div>
                  ) : null}
                  <button type="button" onClick={() => remove(item)} disabled={pending} className="text-xs text-muted hover:text-accent">Remove</button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
