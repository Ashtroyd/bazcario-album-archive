import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createList } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { timeAgo } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lists" };

type ListRow = {
  id: string;
  title: string;
  description: string | null;
  ranked: boolean;
  updated_at: string;
  items: { position: number; album: { cover_image_url: string | null } | null }[];
};

export default async function ListsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: formError } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("album_lists")
    .select("id, title, description, ranked, updated_at, items:album_list_items(position, album:albums(cover_image_url))")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(100);
  const lists = (data ?? []) as unknown as ListRow[];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your collections</p>
          <h1 className="font-serif text-3xl font-bold text-ink">Lists</h1>
          <p className="mt-1 text-sm text-muted">Rank a discography, gather a mood, keep notes on why each one belongs.</p>
        </div>
        <LibraryModeSwitch active="lists" />
      </header>

      <form action={createList} className="surface-panel space-y-3 p-4 sm:p-5">
        <h2 className="font-serif text-lg font-semibold text-ink">New list</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="label">Title</span>
            <input name="title" required maxLength={120} placeholder="e.g. aespa albums, ranked" className="input" />
          </label>
          <label className="block">
            <span className="label">Type</span>
            <select name="ranked" defaultValue="on" className="input">
              <option value="on">Ranked (numbered)</option>
              <option value="off">Unranked collection</option>
            </select>
          </label>
        </div>
        <label className="block">
          <span className="label">Description (optional)</span>
          <textarea name="description" maxLength={2000} rows={2} className="input" />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary">Create list</button>
          {formError ? <p role="status" className="text-xs text-accent">{formError}</p> : null}
        </div>
      </form>

      {error ? (
        <p role="status" className="rounded-xl bg-accent-soft p-5 text-sm text-accent">Your lists couldn’t load. Reload to try again.</p>
      ) : lists.length === 0 ? (
        <p className="text-sm text-muted">No lists yet. Create one above, then add albums to it.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {lists.map((list) => {
            const covers = [...list.items].sort((a, b) => a.position - b.position).slice(0, 4);
            return (
              <li key={list.id}>
                <Link href={`/lists/${list.id}`} className="card flex gap-4 transition-colors hover:bg-ivory">
                  <div className="grid h-20 w-20 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-lg bg-ivory">
                    {covers.map((item, i) => (
                      <CoverImage key={i} url={item.album?.cover_image_url ?? null} alt="" className="h-full w-full" />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-serif text-lg font-semibold text-ink">{list.title}</h2>
                    <p className="text-xs text-muted">
                      {list.items.length} {list.items.length === 1 ? "album" : "albums"} · {list.ranked ? "Ranked" : "Collection"} · updated{" "}
                      {timeAgo(list.updated_at)}
                    </p>
                    {list.description ? <p className="mt-1 line-clamp-2 text-xs text-body">{list.description}</p> : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
