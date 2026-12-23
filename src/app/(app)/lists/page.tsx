import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createList } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { IconChevronDown, IconPlus } from "@/components/icons";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { ActionForm } from "@/components/ui/ActionForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn, timeAgo } from "@/lib/utils";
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
    <div className="space-y-4 lg:space-y-5">
      <PageHeader title="Lists" subtitle="Rank a discography, gather a mood, keep notes on why each one belongs." />
      <LibraryModeSwitch active="lists" />

      {error ? (
        <p role="status" className="notice" data-tone="bad">Your lists couldn’t load. Reload to try again.</p>
      ) : lists.length === 0 ? null : (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {lists.map((list) => {
            const covers = [...list.items].sort((a, b) => a.position - b.position).slice(0, 4);
            return (
              <li key={list.id}>
                <Link href={`/lists/${list.id}`} className="surface-panel flex h-full items-center gap-4 p-4 transition-colors hover:bg-ivory">
                  <div className="grid size-24 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-cover bg-ivory">
                    {covers.map((item, i) => (
                      <CoverImage
                        key={i}
                        url={item.album?.cover_image_url ?? null}
                        alt=""
                        className={cn("size-full rounded-none", covers.length === 1 && "col-span-2 row-span-2")}
                      />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="line-clamp-2 card-title break-words">{list.title}</h2>
                    <p className="text-sm text-muted">
                      {list.items.length} {list.items.length === 1 ? "album" : "albums"}, {list.ranked ? "ranked" : "unranked"}
                    </p>
                    {list.description ? <p className="mt-0.5 line-clamp-2 text-xs text-body">{list.description}</p> : null}
                    <p className="mt-0.5 text-xs text-muted">Updated {timeAgo(list.updated_at)}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <details className="group max-w-2xl" open={Boolean(formError) || lists.length === 0}>
        <summary className="form-row cursor-pointer list-none rounded-card bg-surface font-semibold transition-colors [&::-webkit-details-marker]:hidden">
          <IconPlus size={22} className="shrink-0 text-accent-ink" />
          <h2 className="flex-1">New List</h2>
          <IconChevronDown size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ActionForm action={createList} problem="The list wasn’t created." className="space-y-5 pt-5">
          {lists.length === 0 && !error ? <p className="px-4 text-sm text-muted">Make your first list here, then add albums to it.</p> : null}
          <div className="list-group">
            <label className="form-row" data-text>
              <span className="form-label w-14!">Title</span>
              <input name="title" required maxLength={120} placeholder="Debut albums, ranked" aria-describedby={formError ? "list-error" : undefined} className="form-value" />
            </label>
            <label className="form-row cursor-pointer justify-between">
              Ranked
              <input type="checkbox" role="switch" name="ranked" value="on" defaultChecked className="switch" />
            </label>
          </div>
          {/* The action reads the first "ranked" it finds: the switch when it's on, this when it's off. */}
          <input type="hidden" name="ranked" value="off" />
          <div className="list-group">
            <textarea name="description" maxLength={2000} rows={2} aria-label="Description (optional)" placeholder="Description" className="form-area" />
          </div>
          {formError ? <p id="list-error" role="status" className="form-foot text-danger">{formError}</p> : null}
          <div className="flex lg:justify-end">
            <button type="submit" className="btn btn-lg btn-primary w-full lg:w-auto">Create List</button>
          </div>
        </ActionForm>
      </details>
    </div>
  );
}
