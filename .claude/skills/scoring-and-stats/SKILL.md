---
name: scoring-and-stats
description: How to define, calculate and present numbers in the album archive - averages, taste match, rankings, recaps and charts - so they are fair with small samples and easy to understand. Use when adding or changing any score, percentage, ranking, statistic or chart.
---

# Scores and stats

Friends will check your maths. A number has to survive "how come it says that?".

## The data

- `track_ratings.rating`: 0–10, two decimals, one per person per track.
- `ratings.overall_rating`: the plain mean of that person's track scores, set by a trigger.
  It exists from the **first** scored track, so it's meaningless until the album is finished.
- `song_ratings`: standalone songs. Never mix them into album numbers.
- `track_rating_history`: earlier scores, visible only to the person who gave them.
- `listens`: dated listens with the album score at the time.
- `tracks.duration_ms`, `release_year` and `genre` can be missing. Say how many albums a
  figure covers when that changes its meaning.
- Row level security means friends' rows are only those the viewer may see, so the same
  statistic can differ between two people. That's correct.

Existing pieces to reuse: `scoreTier.ts` (average, weighted average, tiers), `finished.ts`
(finished or part-rated), `stats.ts`, `yearRecap.ts`, `groupCompare.ts`, `tasteMatch.ts`.

## Fairness rules

1. **Finished albums only** in anything ranked, averaged or called "best". Use
   `splitFinished`, and show part-rated ones separately.
2. **Small samples lie.** Two shared tracks can't make a 97% match. Set a minimum, show
   "not enough yet" with what's missing, and pull small samples toward the middle.
3. **People use the scale differently.** One friend's 7 is another's 9. Decide on purpose
   whether to compare raw scores (did you give the same number?) or each score against that
   person's own average (do you like the same things?), and say which in the interface.
4. **Count what you mean.** Averaging per track lets a 30-track album outweigh three short
   ones. Averaging per album doesn't.
5. **Use the range people really use.** Nearly all scores sit between 5 and 10, so a
   difference divided by 10 makes everyone look alike. Check a formula against
   strangers' tastes: unrelated people shouldn't score 85%.
6. **Ties** need a stated order that doesn't depend on row order.
7. **Round once, at the end**, to what's shown. 8.995 shows as 9 and must read as the 9 tier.
8. **Months and years are UTC** everywhere in recaps.
9. A hidden friend score must not be worked out from an average. If a group average covers
   one friend, it *is* that friend's score.

## Defining a new number

```
Question it answers, in the words a friend would use:
Formula, in plain words and then exactly:
Included / excluded: unfinished, missing values, private people
Minimum sample, and what shows below it:
Range people will really see, with 5 worked examples:
  identical taste, opposite taste, one generous and one harsh rater with the same
  favourites, tiny overlap, no overlap
How it can mislead, and the caption that prevents it:
```

Try it on the sample library (`previewing-full-pages/scripts/data.mjs`, `seed.mjs`) and on
random scores. If you change a formula people already see, show old against new for
several pairs, and say who will notice.

## Building it

Pure function in `src/lib/<thing>.ts`, no Supabase, plain rows in and a plain object out,
with `null` for "can't say" (never 0 or NaN). Convert `numeric` columns with `Number()`,
because they can arrive as strings. Put a `.test.ts` beside it with the worked examples plus:
empty, one item, ties, missing fields and the minimum-sample edge.

## Showing it

- Give the number a sentence: "You agree on soul and split on hyperpop" beats a second chart.
- Track bars, `StatBars` and one big `stat` cover most needs. For anything else, use the
  `dataviz` skill if it's available.
- Start bars at zero. If a chart zooms to 5–10, label it.
- Colour is never the only signal; put the number or tier word beside it.
- Say what it's based on, close by: "from 42 tracks you've both scored".
- Prefer few surprising facts to many expected ones.
