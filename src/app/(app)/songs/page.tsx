import type { Metadata } from "next";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { PageHeader } from "@/components/ui/PageHeader";
import { SongRatingsManager } from "@/components/SongRatingsManager";
import { createClient } from "@/lib/supabase/server";
import { getMySongRatings } from "@/lib/songRatings";

export const metadata: Metadata = { title: "Songs" };

export default async function SongsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const ratings = await getMySongRatings(supabase, user!.id);

  return (
    <div className="mx-auto max-w-3xl lg:mx-0 space-y-4 lg:space-y-5">
      <PageHeader title="Songs" subtitle="Score single songs without changing an album’s average." />
      <LibraryModeSwitch active="songs" />
      <SongRatingsManager ratings={ratings} />
    </div>
  );
}
