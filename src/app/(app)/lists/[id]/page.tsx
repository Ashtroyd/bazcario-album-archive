import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { ListEditor, type ListEditorItem } from "@/components/lists/ListEditor";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "List" };

type ItemRow = {
  id: string;
  position: number;
  note: string | null;
  album: { id: string; title: string; artist: string; release_year: number | null; cover_image_url: string | null } | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS returns the list only to its owner and people allowed to see their profile.
  const { data: list } = await supabase
    .from("album_lists")
    .select("id, user_id, title, description, ranked, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (!list) notFound();
  const isOwner = list.user_id === user.id;

  const [{ data: itemData }, { data: owner }] = await Promise.all([
    supabase
      .from("album_list_items")
      .select("id, position, note, album:albums(id, title, artist, release_year, cover_image_url)")
      .eq("list_id", id)
      .order("position")
      .limit(500),
    supabase.from("profiles").select("display_name, avatar_url").eq("id", list.user_id).maybeSingle(),
  ]);
  const rows = ((itemData ?? []) as unknown as ItemRow[]).filter((row) => row.album);

  // The owner's score for each album, shown beside it.
  const albumIds = rows.map((row) => row.album!.id);
  const scores = new Map<string, number>();
  if (albumIds.length > 0) {
    const { data: ratingData } = await supabase
      .from("ratings")
      .select("album_id, overall_rating")
      .eq("user_id", list.user_id)
      .in("album_id", albumIds);
    for (const r of ratingData ?? []) if (r.overall_rating != null) scores.set(r.album_id as string, Number(r.overall_rating));
  }

  const items: ListEditorItem[] = rows.map((row) => ({
    id: row.id,
    note: row.note,
    album: row.album!,
    score: scores.get(row.album!.id) ?? null,
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/lists" className="text-xs text-accent hover:underline">← Lists</Link>
        {!isOwner ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <Avatar url={(owner?.avatar_url as string | null) ?? null} name={(owner?.display_name as string | null) ?? null} size={22} />
            A list by {(owner?.display_name as string | null)?.trim() || "a friend"}
          </p>
        ) : null}
      </div>
      <ListEditor
        isOwner={isOwner}
        list={{ id: list.id, title: list.title, description: list.description, ranked: list.ranked }}
        items={items}
        scoreLabel={isOwner ? "Your score" : "Their score"}
      />
    </div>
  );
}
