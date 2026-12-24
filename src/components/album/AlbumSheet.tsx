"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { albumScore } from "@/components/AlbumScore";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { IconChevronRight } from "@/components/icons";
import type { AlbumFriend } from "@/lib/album-page-data";
import { albumStory, trackScore } from "@/lib/albumStory";
import type { Pairing } from "@/lib/rate-together";
import { waitingText } from "@/lib/rate-together-text";
import { albumChanges } from "@/lib/earlierScores";
import { nextUnscored, resumeIndex } from "@/lib/scoreDraft";
import { averageScore, scoreTier, weightedAverage } from "@/lib/scoreTier";
import { cn } from "@/lib/utils";
import { AlbumTitle, BigScore } from "./AlbumTop";
import { FinishedCard } from "./FinishedCard";
import { PairRows } from "./PairRows";
import { SaveToast } from "./SaveToast";
import { ScoreDetails } from "./ScoreDetails";
import { ScoreShape } from "./ScoreShape";
import { ScoreSheet, type ScoreChange } from "./ScoreSheet";
import { MAX_COLUMNS, TrackLine } from "./TrackLine";
import type { SaveNotice, SheetTrack, Toast, Viewer } from "./types";
import { useReveal } from "./useReveal";
import { useTrackScores } from "./useTrackScores";

const word = (score: number) => scoreTier(score)?.toLowerCase() ?? null;

/** The top of an album page and its track list: they share your scores, so both update as you score. */
export function AlbumSheet({
  album,
  tracks,
  readAt,
  friends,
  pairings,
  viewer,
  queue,
}: {
  album: { id: string; title: string; artist: string; cover: string | null; facts: string };
  tracks: SheetTrack[];
  /** When your scores in `tracks` were read, on the server's clock. */
  readAt: number;
  friends: AlbumFriend[];
  /** Rate Together on this album. Someone whose scores are hidden is here and not in `friends`. */
  pairings: Pairing[];
  viewer: Viewer;
  /** Want to listen / Listening buttons, shown until you score something. */
  queue: ReactNode;
}) {
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);
  const notify = useCallback(
    (notice: SaveNotice | null) =>
      setToast((now) => {
        if (!notice) return now?.kind === "error" ? null : now;
        // Something else still isn't saved, and that matters more than an Undo.
        if (notice.kind !== "error" && now?.kind === "error" && now.retry) return now;
        return { ...notice, id: ++toastId.current };
      }),
    [],
  );
  const { entries, save, undo, saving, revealed } = useTrackScores(album, viewer.id, tracks, readAt, notify);

  const scores = tracks.map((t) => entries[t.id].rating);
  const scored = scores.filter((s) => s != null).length;
  const complete = tracks.length > 0 && scored === tracks.length;
  /** Every track has earned friends' scores, so their averages and the story can show too. */
  const allRevealed = tracks.length > 0 && tracks.every((t) => revealed(t.id));
  // The layout is chosen once per visit, so nothing jumps while you are scoring.
  const [startedComplete] = useState(complete);

  /** The scoring sheet. It keeps its track after closing, so it can slide away. */
  const [sheet, setSheet] = useState({ open: false, index: 0, key: 0 });
  /** Every track already had a score when this one opened, so Next goes down the list. */
  const [wasComplete, setWasComplete] = useState(complete);
  /** Friends' scores before you've scored: all of them or none, apart from the tracks switched one by one. */
  const [peek, setPeek] = useState<{ all: boolean; except: string[] }>({ all: false, except: [] });
  const showAnyway = peek.all;
  const shows = (id: string) => revealed(id) || peek.all !== peek.except.includes(id);
  /** The track the sheet was first opened on; closing on another one moves focus to that row. */
  const openedOn = useRef<string | null>(null);
  const celebrated = useRef(false);
  const finish = useRef<HTMLElement>(null);
  const finished = complete && !startedComplete && !sheet.open;
  const unveiled = useReveal(pairings, friends);
  /** Friends may also open up while you look at an album you finished earlier. */
  const showFinish = finished || (complete && unveiled.length > 0 && !sheet.open);

  const open = useCallback(
    (id: string) => {
      const index = tracks.findIndex((t) => t.id === id);
      setWasComplete(tracks.every((t) => entries[t.id].rating != null));
      setSheet((s) => {
        if (!s.open) openedOn.current = id;
        return { open: true, index, key: s.key + 1 };
      });
    },
    [entries, tracks],
  );

  // Focus goes back to whatever opened the sheet (the browser does that), to the last
  // track if you moved on, or to the result when that was the last score.
  useEffect(() => {
    if (sheet.open || sheet.key === 0) return;
    if (finished && !celebrated.current) {
      celebrated.current = true;
      finish.current?.focus({ preventScroll: true });
      finish.current?.scrollIntoView({ block: "center" });
      return;
    }
    const id = tracks[sheet.index]?.id;
    if (id !== openedOn.current || document.activeElement === document.body)
      document.getElementById(`track-${id}`)?.querySelector("button")?.focus();
    // Only as the sheet closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.open]);

  // Home's Resume and the library's bars link straight to a track.
  useEffect(() => {
    const id = window.location.hash.replace("#track-", "");
    if (!tracks.some((t) => t.id === id)) return;
    const frame = requestAnimationFrame(() => {
      open(id);
      // Coming back to this page later shouldn't open it again.
      window.history.replaceState(null, "", window.location.pathname);
    });
    return () => cancelAnimationFrame(frame);
    // Only on arrival: later saves refresh `tracks`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // A score that isn't saved says so until it is.
    if (!toast || toast.kind === "error") return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const track = tracks[sheet.index];
  const nextId = track
    ? wasComplete
      ? (tracks[sheet.index + 1]?.id ?? null)
      : nextUnscored(tracks.map((t) => t.id), (id) => entries[id].rating != null, sheet.index)
    : null;
  const close = () => setSheet((s) => ({ ...s, open: false }));
  const moveTo = (id: string | null) => (id ? open(id) : close());

  /** The message goes away with its button, so focus moves to the open sheet or the track's row. */
  function dismiss() {
    setToast(null);
    (document.querySelector<HTMLElement>(".score-dialog[open] .score-slider") ?? document.querySelector<HTMLElement>(`#track-${CSS.escape(track.id)} button`))?.focus();
  }

  function closeAndSave(change: ScoreChange) {
    const { rating } = change;
    save(track, change).then((action) => {
      if (action && rating != null) notify({ kind: "saved", trackName: track.name, score: trackScore(rating), undo: () => undo(track, action) });
    });
    close();
  }

  function clear() {
    save(track, { rating: null, replay: null, notes: "" }).then((action) => {
      if (action) notify({ kind: "cleared", trackName: track.name, undo: () => undo(track, action) });
    });
  }

  const overall = averageScore(scores);
  const weighted = weightedAverage(tracks.map((t, i) => ({ rating: scores[i], durationMs: t.durationMs })));
  const changes = albumChanges(tracks.map((t, i) => ({ id: t.id, name: t.name, score: scores[i], earlier: t.earlier })));
  const finishedFriends = friends.filter((f) => f.finished);
  const counted = finishedFriends.length ? finishedFriends : friends;
  const friendAverage = averageScore(counted.map((f) => f.overall));
  const friendsLabel = counted.length === 1 ? counted[0].name : `${counted.length} friends`;
  const storyWith = (who: AlbumFriend[]) => (complete && allRevealed ? albumStory(tracks.map((t, i) => ({ id: t.id, name: t.name, score: scores[i] })), who) : "");
  const story = storyWith(friends);
  const top = complete && tracks.length > 1 ? Math.max(...scores.map((s) => s ?? 0)) : null;
  const resume = tracks[resumeIndex(scores)];
  const showFriends = allRevealed || showAnyway;

  const everyScore = [...scores, ...friends.flatMap((f) => Object.values(f.scores))].filter((s): s is number => s != null);
  const scaleFrom = Math.min(7, Math.floor(Math.min(...everyScore, 10)));
  // Until one of your friends' scores shows, their columns would only be empty space.
  const showing = tracks.some((t) => shows(t.id) && friends.some((f) => f.scores[t.id] != null));
  const friendColumns = friends.length <= MAX_COLUMNS;
  const average = showing && friends.length > 1;
  const columns = [
    "1.75rem minmax(0, 1fr)",
    showing && !friendColumns ? "8rem" : "",
    "4rem",
    showing && friendColumns ? `repeat(${friends.length}, 4.5rem)` : "",
    average ? "4.75rem" : "",
  ].join(" ");

  const message = toast ? <SaveToast key={toast.id} toast={toast} onDismiss={dismiss} /> : null;

  return (
    <>
      <div className="mb-5!">
        <div className="sleeve-top" data-pair={(startedComplete && friendAverage != null) || undefined}>
          <div className="sleeve-cover" style={{ gridArea: "cover" }}>
            <CoverImage
              url={album.cover}
              alt={`Cover of ${album.title}`}
              sizes="(max-width: 767px) 214px, 300px"
              priority
              className="aspect-square w-full rounded-[0.75rem] shadow-[0_18px_44px_rgb(0_0_0/0.3)] md:shadow-[0_26px_64px_rgb(0_0_0/0.32)]"
            />
          </div>
          <AlbumTitle album={album} />
          {startedComplete && overall != null ? (
            <>
              <BigScore area="mine" score={overall} who="You" detail={word(overall)} />
              {friendAverage != null ? <BigScore area="theirs" score={friendAverage} who={friendsLabel} detail={word(friendAverage)} quiet late /> : null}
            </>
          ) : null}
        </div>

        {!startedComplete && tracks.length > 0 ? (
          <p aria-live="polite" className="mt-4 text-center text-sm text-muted tabular-nums">
            {overall == null ? "Not scored yet" : (
              <>
                <span className="sleeve-score block leading-none font-bold text-ink">{albumScore(overall)}</span>
                <span className="mt-1 block">{complete ? `All ${tracks.length} scored` : `${scored} of ${tracks.length} scored`}</span>
              </>
            )}
          </p>
        ) : null}

        <div className="flex flex-col">
          {tracks.length > 1 ? (
            <ScoreShape
              tracks={tracks.map((t, i) => ({
                id: t.id,
                name: t.name,
                score: scores[i],
                friends: shows(t.id) ? averageScore(friends.map((f) => f.scores[t.id] ?? null)) : null,
              }))}
              current={sheet.open ? sheet.index : null}
              onPick={(t) => open(t.id)}
              className={cn("mt-4 md:order-1 md:mt-7", scored === 0 && !sheet.open ? "h-3" : "h-[3.125rem] md:h-16")}
            />
          ) : null}

          {startedComplete && story ? <p className="mx-auto mt-3 max-w-[60ch] text-center text-sm text-balance text-ink md:order-2 md:text-base">{story}</p> : null}

          {startedComplete ? (
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <a href="#listens" className="btn btn-primary btn-lg whitespace-nowrap max-md:flex-1 max-md:px-3">Log a Listen</a>
              <a href="#notes" className="btn btn-outline btn-lg whitespace-nowrap max-md:flex-1 max-md:px-3">Notes</a>
            </div>
          ) : null}

          {!startedComplete && !complete && resume ? (
            <div className="mt-4 flex flex-col items-center gap-3">
              <button type="button" onClick={() => open(resume.id)} className="btn btn-primary btn-lg max-md:w-full">
                {scored === 0 ? "Start Scoring" : `Resume at Track ${resume.order}`}
              </button>
              {scored === 0 ? queue : null}
            </div>
          ) : null}
        </div>
      </div>

      {tracks.length === 0 ? (
        <p className="text-center text-muted">This album has no tracks yet.</p>
      ) : (
        <section id="tracks" tabIndex={-1} aria-label="Tracks" className="album-panel space-y-3 outline-none">
          <PairRows pairings={pairings} />
          {friends.length > 0 && !allRevealed ? (
            <p className="flex flex-wrap items-center justify-center gap-x-3 px-4 text-center text-sm text-muted">
              <span>
                {showAnyway
                  ? "Showing friends’ scores."
                  : `${friends.length === 1 ? `${friends[0].name} has` : `${friends.length} friends have`} scored this. You see a track’s scores once you score it.`}
              </span>
              <button type="button" onClick={() => setPeek({ all: !peek.all, except: [] })} className="min-h-11 cursor-pointer text-accent-ink hover:underline dense:min-h-9">
                {showAnyway ? "Hide Again" : "Show Anyway"}
              </button>
            </p>
          ) : null}

          <div className="surface-panel overflow-clip" data-friends={friends.length} style={{ "--columns": columns } as React.CSSProperties}>
            {showing ? (
              <div aria-hidden="true" className="album-heads album-row hidden min-h-9.5 text-xs text-muted md:grid">
                <span />
                <span>Track</span>
                {friendColumns ? null : <span />}
                <span className="text-right">You</span>
                {friendColumns ? friends.map((f) => <span key={f.id} className="truncate pl-2 text-right">{f.name}</span>) : null}
                {average ? <span className="text-right">Average</span> : null}
              </div>
            ) : null}
            <ol className="album-tracks list-group rounded-none bg-transparent">
              {tracks.map((t) => (
                <TrackLine
                  key={t.id}
                  track={t}
                  entry={entries[t.id]}
                  friends={friends}
                  showing={showing}
                  scaleFrom={scaleFrom}
                  revealed={shows(t.id)}
                  best={top != null && entries[t.id].rating === top}
                  onOpen={open}
                />
              ))}
            </ol>
          </div>
          {showing ? (
            <p className={cn("album-strip-key px-4 text-xs text-muted", friendColumns && "md:hidden")}>The bar is you and the circles are your friends.</p>
          ) : null}

          {showFinish && overall != null ? (
            <FinishedCard
              ref={finish}
              albumId={album.id}
              viewer={viewer}
              overall={overall}
              friends={allRevealed ? friendAverage : null}
              friendsLabel={friendsLabel}
              revealed={unveiled}
              waiting={waitingText(pairings)}
              // Under two people's scores, only about those two.
              story={unveiled.length > 0 ? storyWith(unveiled) : story}
            />
          ) : null}
          <p role="status" className="sr-only">
            {showFinish && overall != null && unveiled.length > 0
              ? `Scores revealed. ${[`You ${albumScore(overall)}`, ...unveiled.map((f) => `${f.name} ${albumScore(f.overall!)}`)].join(", ")}.`
              : ""}
          </p>

          {overall != null ? <ScoreDetails overall={overall} scored={scored} weighted={weighted} changes={changes} /> : null}
          <p aria-live="polite" className="sr-only">{saving ? "Saving" : ""}</p>
        </section>
      )}

      {friends.length > 0 ? (
        <section aria-labelledby="friends-title" className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-1">
            <h2 id="friends-title">Friends</h2>
            {friends.length > 1 ? <Link href={`/album/${album.id}/group`} className="see-all">Compare Everyone</Link> : null}
          </div>
          <ul className="list-group" style={{ "--row-inset": "4rem" } as React.CSSProperties}>
            {friends.map((f) => (
              <li key={f.id}>
                <Link href={`/album/${album.id}/compare/${f.id}`} className="list-row">
                  <Avatar url={f.avatar} name={f.name} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium [overflow-wrap:anywhere] text-ink"><span className="sr-only">Compare with </span>{f.name}<span className="sr-only">, </span></span>
                    {f.finished ? null : <span className="block text-xs text-muted">Still scoring<span className="sr-only">, </span></span>}
                  </span>
                  <span className="text-base font-bold text-ink tabular-nums">{showFriends && f.overall != null ? trackScore(Math.round(f.overall * 10) / 10) : ""}</span>
                  <IconChevronRight size={17} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {track ? (
        <ScoreSheet
          open={sheet.open}
          openKey={sheet.key}
          track={track}
          total={tracks.length}
          entry={entries[track.id]}
          friends={friends}
          revealed={shows(track.id)}
          onShowAnyway={() =>
            setPeek(({ all, except }) => ({ all, except: except.includes(track.id) ? except.filter((id) => id !== track.id) : [...except, track.id] }))
          }
          hasNext={nextId != null}
          onSave={(change) => save(track, change).then(Boolean)}
          onSaveAndMove={(change) => {
            // Changing a score you'd already given is a single job, so the sheet closes after it.
            const first = entries[track.id].rating == null;
            save(track, change);
            moveTo(first ? nextId : null);
          }}
          onNext={() => moveTo(nextId)}
          onClose={closeAndSave}
          onClear={clear}
          onDetails={(change) => save(track, change)}
          viewer={viewer}
          revalidate={`/album/${album.id}`}
        >
          {sheet.open ? message : null}
        </ScoreSheet>
      ) : null}
      {sheet.open ? null : message}
    </>
  );
}
