import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { Avatar } from "@/components/Avatar";
import type { AlbumFriend } from "@/lib/album-page-data";
import { listNames } from "@/lib/albumStory";
import { averageScore, scoreTier } from "@/lib/scoreTier";
import { BigScore } from "./AlbumTop";
import type { Viewer } from "./types";

const word = (score: number) => scoreTier(score)?.toLowerCase() ?? null;

/** A score with its owner's picture above it. */
const Person = ({ name, avatar, children }: { name: string | null; avatar: string | null; children: ReactNode }) => (
  <div className="min-w-0">
    <span aria-hidden="true" className="mb-3 flex justify-center"><Avatar url={avatar} name={name} size={44} /></span>
    {children}
  </div>
);

/** Shown once every track has a score. `revealed` are friends whose scores the server has just opened up. */
export function FinishedCard({ ref, albumId, viewer, overall, friends, friendsLabel, revealed, waiting, story }: {
  ref: Ref<HTMLElement>;
  albumId: string;
  viewer: Viewer;
  overall: number;
  /** Other friends' average, or null while it's kept back. */
  friends: number | null;
  friendsLabel: string;
  revealed: AlbumFriend[];
  /** What is still hidden, and who for. */
  waiting: string | null;
  story: string;
}) {
  const reveal = averageScore(revealed.map((f) => f.overall));
  const beside = reveal ?? friends;
  const one = revealed.length === 1 ? revealed[0] : null;
  const mine = <BigScore score={overall} who="You" detail={word(overall)} />;
  const theirs = beside != null ? (
    <BigScore key={reveal != null ? "revealed" : "friends"} score={beside} who={reveal == null ? friendsLabel : listNames(revealed.map((f) => f.name))} detail={word(beside)} quiet={reveal == null} late />
  ) : null;

  return (
    <section ref={ref} tabIndex={-1} aria-label={reveal != null ? "Scores Revealed" : "Finished"} className="card py-7 text-center outline-none sm:py-8">
      {reveal != null ? <h2 className="mb-4 text-center">Scores Revealed</h2> : null}
      <div className="mx-auto flex max-w-md justify-center gap-4 [&>*]:flex-1">
        {one ? (
          <>
            <Person name={viewer.name} avatar={viewer.avatar}>{mine}</Person>
            <Person name={one.name} avatar={one.avatar}>{theirs}</Person>
          </>
        ) : <>{mine}{theirs}</>}
      </div>
      {reveal == null && waiting ? <p className="mx-auto mt-4 max-w-[44ch] text-sm text-balance text-muted md:text-base">{waiting}</p> : null}
      {story ? <p className="mx-auto mt-5 max-w-[44ch] text-sm text-balance text-ink md:text-base">{story}</p> : null}
      {reveal != null ? (
        <Link href={one ? `/album/${albumId}/compare/${one.id}` : `/album/${albumId}/group`} className="btn btn-primary btn-lg mt-6 max-w-full wrap-anywhere">
          {one ? `Compare with ${one.name}` : "Compare Everyone"}
        </Link>
      ) : null}
    </section>
  );
}
