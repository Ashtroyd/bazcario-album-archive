import type { Metadata } from "next";
import { getProfileName, monthTitle, titled } from "@/lib/page-metadata";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  formatMonthLabel,
  getMonthlyFavorites,
  monthParamToKey,
} from "@/lib/monthlyFavorites";
import type { Profile } from "@/lib/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; month: string }>;
}): Promise<Metadata> {
  const { id, month } = await params;
  const [name, label] = [await getProfileName(id), monthTitle(month)];
  return titled(
    `${name ?? "Friend"}'s ${label ? `${label} ` : ""}favourites`,
  );
}

export default async function FriendFavouritesMonthPage({
  params,
}: {
  params: Promise<{ id: string; month: string }>;
}) {
  const { id, month: monthParamValue } = await params;
  const month = monthParamToKey(monthParamValue);
  if (!month) notFound();

  const user = await requireUser();
  const supabase = await createClient();

  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url")
    .eq("id", id)
    .maybeSingle();
  if (!profileData) notFound();
  const profile = profileData as Pick<
    Profile,
    "id" | "display_name" | "avatar_url"
  >;

  const { data: friendship } = await supabase
    .from("friendships")
    .select("status")
    .or(
      `and(user_id.eq.${user.id},friend_id.eq.${id}),and(user_id.eq.${id},friend_id.eq.${user.id})`,
    )
    .maybeSingle();
  if (friendship?.status !== "accepted") notFound();

  const picks = await getMonthlyFavorites(supabase, id, month);

  const name = profile.display_name ?? "Friend";
  return (
    <div className="mx-auto max-w-2xl lg:mx-0 space-y-6">
      <PageHeader
        title={formatMonthLabel(month)}
        actions={<Avatar url={profile.avatar_url} name={profile.display_name} size={38} />}
        subtitle={`${name}’s favourite songs`}
        back={{ href: `/friends/${id}`, label: name }}
      />
      {picks.length === 0 ? (
        <p className="card text-sm text-muted">No favourites saved for this month.</p>
      ) : (
        <ol className="list-group [--row-inset:7rem]">
          {picks.map((pick) => (
            <li key={pick.id} className="list-row">
              <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted tabular-nums">{pick.position}</span>
              <CoverImage url={pick.cover_url} alt="" className="size-12 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{pick.title}</span>
                <span className="block truncate text-sm text-muted">{pick.artist}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
