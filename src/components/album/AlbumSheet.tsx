"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import type { AlbumFriend } from "@/lib/album-page-data";
import { albumStory, trackScore } from "@/lib/albumStory";
import { albumChanges } from "@/lib/earlierScores";
import { averageScore, scoreTier, weightedAverage } from "@/lib/scoreTier";
import { cn, formatScore } from "@/lib/utils";
import { SaveToast } from "./SaveToast";
import { ScoreShape } from "./ScoreShape";
import { MAX_COLUMNS, TrackLine } from "./TrackLine";
import type { SaveNotice, SheetTrack, Toast, TrackEntry, Viewer } from "./types";
import { useTrackScores } from "./useTrackScores";

const wide = () => window.matchMedia("(min-width: 640px) and (hover: hover) and (pointer: fine)").matches;

/** Letters get narrower for long titles, and for titles with one very long word. */
function titleLength(title: string) {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  if (title.length > 44 || longest > 18) return "long";
  return title.length > 17 || longest > 11 ? "medium" : "short";
}

function BigScore({ score, who, detail, quiet = false, late = false, area }: { score: number; who: string; detail: string | null; quiet?: boolean; late?: boolean; area: string }) {
  return (
    <p className={cn("score-land text-center", late && "score-land-late")} style={{ gridArea: area }}>
      <span className={cn("block font-serif text-6xl leading-none font-extrabold tracking-tight tabular-nums min-[900px]:text-[7.5rem] min-[900px]:leading-[0.85]", quiet ? "text-muted" : "text-ink")}>
        {score.toFixed(1)}
      </span>
      <span className="mt-1.5 block font-semibold text-ink min-[900px]:mt-4 min-[900px]:text-lg">
        {who}
        {detail ? <span className="font-normal text-muted">, {detail}</span> : null}
      </span>
    </p>
  );
}

/** The top of an album page and its track list: they share your scores, so both update as you tap. */
export function AlbumSheet({
  album,
  tracks,
  friends,
  viewer,
  menu,
  queue,
}: {
  album: { id: string; title: string; artist: string; cover: string | null; facts: string };
  tracks: SheetTrack[];
  friends: AlbumFriend[];
  viewer: Viewer;
  menu: ReactNode;
  /** Want to listen / Listening buttons, shown until you score something. */
  queue: ReactNode;
}) {
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((notice: SaveNotice) => setToast({ ...notice, id: ++toastId.current }), []);
  const { entries, save, saving } = useTrackScores(album.id, tracks, notify);

  const scores = tracks.map((t) => entries[t.id].rating);
  const scored = scores.filter((s) => s != null).length;
  const complete = tracks.length > 0 && scored === tracks.length;
  // The layout is chosen once per visit, so nothing jumps while you are scoring.
  const [startedComplete] = useState(complete);

  const [openId, setOpenId] = useState<string | null>(null);
  const [focusPad, setFocusPad] = useState(false);
  /** Scored to a whole number but not finished: friends' scores wait until you are. */
  const [settling, setSettling] = useState<string | null>(null);
  const [showAnyway, setShowAnyway] = useState(false);
  const move = useRef<{ id: string; from: number | null } | null>(null);
  const finish = useRef<HTMLElement>(null);
  const justFinished = complete && !startedComplete && openId === null;

  /** Open a track (or none), in the place on screen where track `at` is now. */
  function open(id: string | null, at?: string | null) {
    const current = at ? document.getElementById(`track-${at}`) : null;
    const anchor = id ?? at;
    move.current = anchor ? { id: anchor, from: current ? current.getBoundingClientRect().top : null } : null;
    setSettling(null);
    setFocusPad(id != null && wide());
    setOpenId(id);
  }

  // The next track opens exactly where the last one was, so your thumb can stay put.
  useLayoutEffect(() => {
    const how = move.current;
    move.current = null;
    if (!how) return;
    const row = document.getElementById(`track-${how.id}`);
    if (!row) return;
    if (how.from != null) {
      window.scrollBy({ top: row.getBoundingClientRect().top - how.from, behavior: "instant" });
      if (openId && !wide()) row.querySelector("button")?.focus({ preventScroll: true });
    } else {
      row.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [openId]);

  useEffect(() => {
    if (!justFinished) return;
    finish.current?.focus({ preventScroll: true });
    finish.current?.scrollIntoView({ block: "center" });
  }, [justFinished]);

  // Home's "Continue" links straight to a track.
  useEffect(() => {
    const id = window.location.hash.replace("#track-", "");
    if (!tracks.some((t) => t.id === id)) return;
    const frame = requestAnimationFrame(() => {
      move.current = { id, from: null };
      setFocusPad(wide());
      setOpenId(id);
    });
    return () => cancelAnimationFrame(frame);
    // Only on arrival: later saves refresh `tracks` and must not reopen the row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  /** The next track without a score after this one, going round to the start; null when none are left. */
  function nextUnscored(after: number, skip?: string) {
    const order = [...tracks.slice(after + 1), ...tracks.slice(0, after + 1)];
    return order.find((t) => t.id !== skip && entries[t.id].rating == null)?.id ?? null;
  }

  function score(index: number, value: number, done: boolean) {
    const track = tracks[index];
    const first = entries[track.id].rating == null || settling === track.id;
    save(track, { rating: value });
    if (done) open(first ? nextUnscored(index, track.id) : null, track.id);
    else if (first) setSettling(track.id);
  }

  function next(index: number) {
    const wasFinished = complete && settling == null;
    open(wasFinished ? (tracks[index + 1]?.id ?? null) : nextUnscored(index, tracks[index].id), tracks[index].id);
  }

  function clear(track: SheetTrack) {
    const before: TrackEntry = entries[track.id];
    save(track, { rating: null, replay: null, notes: "" });
    notify({ kind: "cleared", trackName: track.name, undo: () => save(track, before) });
  }

  const overall = averageScore(scores);
  const weighted = weightedAverage(tracks.map((t, i) => ({ rating: scores[i], durationMs: t.durationMs })));
  const changes = albumChanges(tracks.map((t, i) => ({ id: t.id, name: t.name, score: scores[i], earlier: t.earlier })));
  const finishedFriends = friends.filter((f) => f.finished);
  const counted = finishedFriends.length ? finishedFriends : friends;
  const friendAverage = averageScore(counted.map((f) => f.overall));
  const friendsLabel = counted.length === 1 ? counted[0].name : `${counted.length} friends`;
  const story = complete ? albumStory(tracks.map((t, i) => ({ id: t.id, name: t.name, score: scores[i] })), friends) : "";
  const top = complete && tracks.length > 1 ? Math.max(...scores.map((s) => s ?? 0)) : null;
  const resume = tracks[nextIndex(scores)];
  const showFriends = complete || showAnyway;

  const everyScore = [...scores, ...friends.flatMap((f) => Object.values(f.scores))].filter((s): s is number => s != null);
  const scaleFrom = Math.min(7, Math.floor(Math.min(...everyScore, 10)));
  const friendColumns = friends.length <= MAX_COLUMNS;
  const average = friends.length > 1;
  const columns = [
    "2.5rem minmax(0, 1fr)",
    friendColumns ? "" : "14rem",
    "4.5rem",
    friendColumns && friends.length ? `repeat(${friends.length}, 5.25rem)` : "",
    average ? "4.75rem" : "",
  ].join(" ");

  const title = (
    <div className="w-full min-w-0 text-center" style={{ gridArea: "title" }}>
      <h1
        data-length={titleLength(album.title)}
        className="sleeve-title mt-4 font-serif leading-none font-extrabold tracking-[-0.02em] text-balance break-words text-ink"
        style={startedComplete ? undefined : ({ "--scale": 0.78 } as React.CSSProperties)}
      >
        {album.title}
      </h1>
      <p className="mx-auto mt-2 max-w-prose text-muted min-[900px]:mt-4 min-[900px]:text-lg">
        <span className="font-semibold text-ink">{album.artist}</span>
        {album.facts ? <>. {album.facts}</> : null}
      </p>
    </div>
  );

  return (
    <>
      <div className="relative">
        <div className="absolute top-0 right-0 z-10">{menu}</div>
        <div className="sleeve-top" data-pair={(startedComplete && friendAverage != null) || undefined}>
          <div className={cn("min-w-0", startedComplete ? "w-52 min-[900px]:w-96" : "w-32 sm:w-52")} style={{ gridArea: "cover" }}>
            <CoverImage
              url={album.cover}
              alt={`Cover of ${album.title}`}
              sizes={startedComplete ? COVER_SIZES.hero : COVER_SIZES.compact}
              priority
              className="aspect-square w-full outline outline-1 -outline-offset-1 outline-ink/10"
            />
          </div>
          {title}
          {startedComplete && overall != null ? (
            <div className="contents [&>p]:mt-5 min-[900px]:[&>p]:mt-0">
              <BigScore area="mine" score={overall} who="You" detail={scoreTier(overall)?.toLowerCase() ?? null} />
              {friendAverage != null ? (
                <BigScore area="theirs" score={friendAverage} who={friendsLabel} detail={scoreTier(friendAverage)?.toLowerCase() ?? null} quiet late />
              ) : null}
            </div>
          ) : null}
        </div>

        {!startedComplete && tracks.length > 0 ? (
          <p aria-live="polite" className="mt-3 text-center text-lg font-bold text-ink tabular-nums">
            {overall == null ? "Not scored yet" : complete ? `${overall.toFixed(1)}, all ${tracks.length} scored` : `${overall.toFixed(1)} so far, ${scored} of ${tracks.length}`}
          </p>
        ) : null}

        {tracks.length > 0 ? <ScoreShape
          tracks={tracks.map((t, i) => {
            const revealed = showAnyway || (scores[i] != null && settling !== t.id);
            return { id: t.id, name: t.name, score: scores[i], friends: revealed ? averageScore(friends.map((f) => f.scores[t.id] ?? null)) : null };
          })}
          current={openId ? tracks.findIndex((t) => t.id === openId) : null}
          onPick={(t) => open(t.id)}
          className={cn("mt-4 min-[900px]:mt-8", startedComplete ? "h-14 min-[900px]:h-28" : "h-12 sm:h-20")} /> : null}

        {startedComplete && story ? <p className="mx-auto mt-4 max-w-[44ch] text-center text-[17px] text-balance text-ink min-[900px]:text-lg">{story}</p> : null}

        {startedComplete ? (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <a href="#listens" className="btn btn-primary min-h-11 px-5">Log a listen</a>
            <a href="#notes" className="btn btn-outline min-h-11 px-5">Notes and comments</a>
          </div>
        ) : null}

        {!startedComplete && !complete && resume && openId === null ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <button type="button" onClick={() => open(resume.id)} className="btn btn-primary min-h-12 px-7 text-base">
              {scored === 0 ? "Start scoring" : `Resume at track ${resume.order}`}
            </button>
            {scored === 0 ? queue : null}
          </div>
        ) : null}
      </div>

      {tracks.length === 0 ? (
        <p className="text-center text-muted">This album has no tracks yet.</p>
      ) : (
        <section aria-label="Tracks">
          {friends.length > 0 && (!complete || (openId !== null && !startedComplete)) ? (
            <p className="mb-1 flex flex-wrap items-center justify-center gap-x-3 text-center text-sm text-body">
              <span>
                {showAnyway
                  ? "Showing friends’ scores."
                  : `${friends.length === 1 ? `${friends[0].name} has` : `${friends.length} friends have`} scored this. You see a track’s scores once you score it.`}
              </span>
              <button type="button" onClick={() => setShowAnyway((v) => !v)} className="min-h-11 font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current sm:min-h-9">
                {showAnyway ? "Hide again" : "Show anyway"}
              </button>
            </p>
          ) : friends.length > 0 ? (
            <p aria-hidden="true" className={cn("mb-1 flex justify-end gap-4 text-[13px] text-muted", friendColumns && "md:hidden")}>
              <span className="flex items-center gap-1.5"><span className="h-3.5 w-1 bg-accent-ink" />You</span>
              <span className="flex items-center gap-1.5"><span className="size-[9px] rounded-full border-[1.5px] border-muted" />Friends</span>
            </p>
          ) : null}

          <div data-friends={friends.length} style={{ "--columns": columns } as React.CSSProperties}>
            <div aria-hidden="true" className="album-row hidden border-b border-line-strong pb-2 text-[13px] text-muted md:grid">
              <span>No.</span>
              <span>Track</span>
              {friendColumns ? null : <span />}
              <span className="pr-3 text-right font-semibold text-ink">You</span>
              {friendColumns ? friends.map((f) => <span key={f.id} className="truncate pr-3 text-right">{f.name}</span>) : null}
              {average ? <span className="pr-3 text-right">Friends</span> : null}
            </div>
            <ol>
              {tracks.map((track, i) => {
                const entry = entries[track.id];
                return (
                  <TrackLine
                    key={track.id}
                    track={track}
                    entry={entry}
                    friends={friends}
                    average={average}
                    scaleFrom={scaleFrom}
                    revealed={showAnyway || (entry.rating != null && settling !== track.id)}
                    best={top != null && entry.rating === top}
                    open={openId === track.id}
                    byKeyboard={focusPad}
                    onToggle={() => open(openId === track.id ? null : track.id, track.id)}
                    onScore={(value, done) => score(i, value, done)}
                    onNext={() => next(i)}
                    onClear={() => clear(track)}
                    onDetails={(change) => save(track, change)}
                    viewer={viewer}
                    revalidate={`/album/${album.id}`}
                  />
                );
              })}
            </ol>
          </div>

          {justFinished && overall != null ? (
            <section ref={finish} tabIndex={-1} aria-label="Finished" className="mt-6 bg-ivory px-4 py-8 text-center outline-none">
              <div className="mx-auto flex max-w-md justify-center gap-4 [&>p]:flex-1">
                <BigScore area="auto" score={overall} who="You" detail={scoreTier(overall)?.toLowerCase() ?? null} />
                {friendAverage != null ? <BigScore area="auto" score={friendAverage} who={friendsLabel} detail={scoreTier(friendAverage)?.toLowerCase() ?? null} quiet late /> : null}
              </div>
              {story ? <p className="mx-auto mt-5 max-w-[44ch] text-[17px] text-balance text-ink">{story}</p> : null}
            </section>
          ) : null}

          {overall != null ? (
            <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-sm text-muted">
              <details>
                <summary className="min-h-11 cursor-pointer content-center">How your score is worked out</summary>
                <p className="max-w-prose pb-2 text-body">
                  {formatScore(overall)} is the average of your {scored} track score{scored === 1 ? "" : "s"}.
                  {weighted != null ? ` Counting longer tracks for more, it is ${formatScore(weighted)}.` : ""}
                </p>
              </details>
              {changes.changed.length > 0 && changes.first != null ? (
                <details className="max-sm:w-full">
                  <summary className="min-h-11 cursor-pointer content-center">
                    You’ve changed {changes.changed.length} score{changes.changed.length === 1 ? "" : "s"}
                  </summary>
                  <p className="max-w-prose text-body">
                    Your first scores averaged {formatScore(changes.first)}. Now it’s {formatScore(overall)}.
                  </p>
                  <ul className="max-w-md py-2">
                    {changes.changed.map((c) => (
                      <li key={c.id} className="flex min-h-8 items-baseline gap-3 text-body">
                        <span className="min-w-0 flex-1 truncate font-medium text-ink">{c.name}</span>
                        <span className="tabular-nums">{trackScore(c.from)} to {trackScore(c.to)}</span>
                        <span className="w-16 text-right font-semibold text-ink tabular-nums">{c.to > c.from ? "up" : "down"} {trackScore(Math.abs(c.to - c.from))}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <span aria-live="polite">{saving ? "Saving" : ""}</span>
            </div>
          ) : null}
        </section>
      )}

      {friends.length > 0 ? (
        <section aria-labelledby="friends-title">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="friends-title">Friends</h2>
            {friends.length > 1 ? (
              <Link href={`/album/${album.id}/group`} className="content-center text-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current max-sm:min-h-11">
                Compare everyone
              </Link>
            ) : null}
          </div>
          <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-10">
            {friends.map((f) => (
              <li key={f.id}>
                <Link href={`/album/${album.id}/compare/${f.id}`} className="flex min-h-12 items-center gap-3 hover:bg-ivory">
                  <Avatar url={f.avatar} name={f.name} size={28} />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">
                    {f.name}
                    {f.finished ? null : <span className="ml-2 text-sm font-normal text-muted">still scoring</span>}
                  </span>
                  <span className="font-serif text-lg font-bold text-ink tabular-nums">{showFriends && f.overall != null ? trackScore(Math.round(f.overall * 10) / 10) : ""}</span>
                  <span className="text-sm text-muted">Compare</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {toast ? <SaveToast key={toast.id} toast={toast} onDismiss={() => setToast(null)} /> : null}
    </>
  );
}

/** Where to pick up: the first gap after the furthest track scored, else the first gap. */
function nextIndex(scores: (number | null)[]): number {
  const last = scores.findLastIndex((s) => s != null);
  const after = scores.findIndex((s, i) => i > last && s == null);
  return after >= 0 ? after : scores.findIndex((s) => s == null);
}
