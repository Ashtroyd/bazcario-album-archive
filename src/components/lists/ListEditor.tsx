"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deleteList, removeListItem, reorderList, setListItemNote, updateList } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { Avatar } from "@/components/Avatar";
import { IconChevronDown, IconChevronUp, IconTrash } from "@/components/icons";
import { ScoreStack } from "@/components/ScoreBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { AlbumAdder } from "@/components/lists/AlbumAdder";
import { moveItem } from "@/lib/lists";
import { lostConnection } from "@/lib/lostConnection";
import { scoreTier } from "@/lib/scoreTier";
import { cn } from "@/lib/utils";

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
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const [, startTransition] = useTransition();

  function save() {
    if (value.trim() === saved.trim()) return;
    setStatus({ text: "Saving…" });
    startTransition(async () => {
      const result = await setListItemNote(listId, item.id, value).catch(lostConnection("Your note wasn’t saved."));
      if (result.ok) setSaved(value);
      setStatus(result.ok ? { text: "Saved" } : { text: result.error, bad: true });
    });
  }

  return (
    <div>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        maxLength={500}
        rows={1}
        aria-label={`Note for ${item.album.title}`}
        placeholder="Add a note"
        className="form-area -mx-2.5 min-h-0! w-[calc(100%+1.25rem)] rounded-lg px-2.5 py-[11px] text-sm dense:py-2.5"
      />
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span ref={statusRef} role="status" tabIndex={-1} className={cn("outline-none", status && "pt-1", status?.bad && "text-danger")}>{status?.text}</span>
        {status?.bad ? (
          <button
            type="button"
            onClick={() => {
              save();
              // This button goes while it saves.
              statusRef.current?.focus({ preventScroll: true });
            }}
            className="min-h-11 cursor-pointer font-semibold text-danger underline underline-offset-2 dense:min-h-6"
          >
            Try Again
          </button>
        ) : null}
      </p>
    </div>
  );
}

export function ListEditor({
  isOwner,
  list,
  items,
  owner,
}: {
  isOwner: boolean;
  list: ListInfo;
  items: ListEditorItem[];
  /** Whose list and whose scores, when it isn't yours. */
  owner: { id: string; name: string; avatar: string | null };
}) {
  const router = useRouter();
  const [order, setOrder] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(list.title);
  const [description, setDescription] = useState(list.description ?? "");
  const [ranked, setRanked] = useState(list.ranked);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const titleField = useRef<HTMLInputElement>(null);
  /** The form has been closed, so Edit takes the focus as it comes back. */
  const [closed, setClosed] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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
      const result = await reorderList(list.id, next).catch(lostConnection("The new order wasn’t saved."));
      if (!result.ok) {
        setOrder(null);
        setMessage({ text: result.error, bad: true });
      }
    });
  }

  function remove(item: ListEditorItem) {
    setMessage(null);
    startTransition(async () => {
      const result = await removeListItem(list.id, item.id).catch(lostConnection("That album wasn’t removed."));
      setMessage(result.ok ? { text: `Removed ${item.album.title}` } : { text: result.error, bad: true });
      if (result.ok) setOrder(null);
    });
  }

  /** Always starts from the saved list, so Cancel drops what was typed. */
  function edit() {
    setTitle(list.title);
    setDescription(list.description ?? "");
    setRanked(list.ranked);
    setMessage(null);
    setTitleError(null);
    setSaveError(null);
    setDeleteError(null);
    setEditing(true);
  }

  function closeForm() {
    setClosed(true);
    setEditing(false);
  }

  function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setSaveError(null);
    if (!title.trim()) {
      setTitleError("Give the list a title (up to 120 characters).");
      titleField.current?.focus();
      return;
    }
    startTransition(async () => {
      const result = await updateList(list.id, { title, description: description || null, ranked }).catch(lostConnection("Your changes weren’t saved."));
      if (!result.ok) return setSaveError(result.error);
      setMessage({ text: "List saved" });
      closeForm();
    });
  }

  function destroy() {
    if (!window.confirm(`Delete “${list.title}”? The albums and your ratings stay.`)) return;
    setDeleteError(null);
    startTransition(async () => {
      const result = await deleteList(list.id).catch(lostConnection("The list wasn’t deleted."));
      if (result.ok) router.push("/lists");
      else setDeleteError(result.error);
    });
  }

  const kind = `${items.length} ${items.length === 1 ? "album" : "albums"}, ${list.ranked ? "ranked" : "unranked"}`;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: isOwner ? "/lists" : `/friends/${owner.id}`, label: isOwner ? "Lists" : owner.name }}
        title={editing ? "Edit List" : list.title}
        subtitle={editing ? undefined : kind}
        actions={isOwner && !editing ? <button type="button" autoFocus={closed} onClick={edit} className="btn btn-outline">Edit</button> : undefined}
      />
      {!isOwner ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Avatar url={owner.avatar} name={owner.name} size={26} />
          A list by {owner.name}, with their scores
        </p>
      ) : null}

      {editing ? (
        <form onSubmit={saveDetails} className="space-y-5">
          <div className="list-group">
            <label className="form-row" data-text>
              <span className="form-label w-14!">Title</span>
              <input
                ref={titleField}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleError(null);
                }}
                required
                maxLength={120}
                autoFocus
                placeholder="Required"
                aria-invalid={titleError ? true : undefined}
                aria-describedby={titleError ? "list-title-error" : undefined}
                className="form-value"
              />
            </label>
            {titleError ? <p id="list-title-error" role="alert" className="px-4 pt-1 pb-2.5 text-xs text-danger before:hidden">{titleError}</p> : null}
            <label className="form-row cursor-pointer justify-between">
              Show Ranking Numbers
              <input type="checkbox" role="switch" checked={ranked} onChange={(e) => setRanked(e.target.checked)} className="switch" />
            </label>
          </div>
          <div className="list-group">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={3} aria-label="Description" placeholder="Description" className="form-area" />
          </div>
          {saveError ? <p role="alert" className="form-foot text-danger">{saveError}</p> : null}
          <div className="form-buttons">
            <button type="button" onClick={closeForm} className="btn btn-outline">Cancel</button>
            <button type="submit" aria-disabled={pending} className="btn btn-primary">Save</button>
          </div>
        </form>
      ) : list.description ? (
        <p className="text-base whitespace-pre-line text-body">{list.description}</p>
      ) : null}

      {isOwner ? <AlbumAdder listId={list.id} existingAlbumIds={items.map((i) => i.album.id)} /> : null}
      <p role="status" className={message ? cn("px-4 text-sm", message.bad ? "text-danger" : "text-muted") : "sr-only"}>{message?.text}</p>

      {shown.length === 0 ? (
        <section className="surface-panel px-6 py-9 text-center">
          <h2 className="section-title">Nothing Here Yet</h2>
          <p className="mt-1.5 text-sm text-muted">{isOwner ? "Search above to add the first album." : "This list is empty."}</p>
        </section>
      ) : (
        <ol className={cn("list-group", list.ranked ? "[--row-inset:7.75rem]" : "[--row-inset:5.25rem]")}>
          {shown.map((item, index) => (
            <li key={item.id} className="px-4 py-3">
              <Link href={`/album/${item.album.id}`} className="group flex items-center gap-3 rounded-thumb">
                {list.ranked ? (
                  <span className="w-7 shrink-0 text-center text-xl font-semibold text-ink tabular-nums">{index + 1}</span>
                ) : null}
                <CoverImage url={item.album.cover_image_url} alt="" className="size-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="album-name line-clamp-2 text-base break-words group-hover:underline lg:text-sm">{item.album.title}</span>
                  <span className="block truncate text-sm text-muted lg:text-xs">
                    {[item.album.artist, item.album.release_year].filter(Boolean).join(", ")}
                  </span>
                </span>
                <ScoreStack score={item.score} note={item.score == null ? "Not scored" : scoreTier(item.score)} />
              </Link>
              {isOwner ? (
                // Under the title, so the ranking and the covers keep their own columns.
                <div className={cn("mt-2 flex items-start justify-end gap-1 max-[374px]:flex-wrap", item.note && "max-sm:flex-wrap", list.ranked ? "sm:pl-[6.75rem]" : "sm:pl-[4.25rem]")}>
                  <div className={cn("min-w-0 flex-1 max-[374px]:basis-full", item.note && "max-sm:basis-full")}><ItemNote listId={list.id} item={item} /></div>
                  {list.ranked ? (
                    <>
                      <button type="button" onClick={() => move(item.id, "up")} disabled={pending || index === 0} aria-label={`Move ${item.album.title} up`} className={tool}>
                        <IconChevronUp size={20} />
                      </button>
                      <button type="button" onClick={() => move(item.id, "down")} disabled={pending || index === shown.length - 1} aria-label={`Move ${item.album.title} down`} className={tool}>
                        <IconChevronDown size={20} />
                      </button>
                    </>
                  ) : null}
                  <button type="button" onClick={() => remove(item)} disabled={pending} aria-label={`Remove ${item.album.title} from the list`} title="Remove" className={cn(tool, "text-danger")}>
                    <IconTrash size={18} />
                  </button>
                </div>
              ) : item.note ? (
                <p className={cn("mt-1.5 text-sm whitespace-pre-line text-body", list.ranked ? "pl-[6.75rem]" : "pl-[4.25rem]")}>{item.note}</p>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      {editing ? (
        <div>
          <div className="list-group">
            <button type="button" onClick={destroy} disabled={pending} className="form-action justify-center text-danger">Delete List</button>
          </div>
          {deleteError ? <p role="alert" className="form-foot text-danger">{deleteError}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

const tool = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-ivory disabled:cursor-default disabled:opacity-30";
