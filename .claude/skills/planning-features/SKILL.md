---
name: planning-features
description: Turns an idea for the album archive into a one-page brief with scope, privacy rules and testable acceptance checks. Use when planning a feature, choosing between approaches, cutting scope or ordering a backlog.
---

# Planning features for the archive

## Who it's for

A small group of friends who rate albums track by track and argue about the
scores. There are no strangers to convert and no revenue. A feature earns its
place by doing at least one of these:

1. Makes scoring an album quicker or more satisfying.
2. Gives friends something to talk about: a disagreement, a discovery, a memory.
3. Makes the growing archive more interesting to look back on.

If it does none, say so and recommend not building it. "Users might want" isn't a
reason; name the moment ("Sam finishes an album at midnight and wants Priya to
hear track 6").

## Look before planning

- README "Features" for what exists. Many ideas extend something: the queue, lists,
  diary, group compare, reactions, notifications, recaps.
- `src/app/(app)/` for the page it would live on, `src/lib/types.ts` and
  `supabase/migrations/` for data already stored.
- `git log --oneline -30` for what was tried or removed recently.

Prefer adding to a page people already open over adding a new one. A new main tab
needs a very strong case.

## Standing decisions

The owner made these. Don't reopen them, and don't propose around them:

- Friends' scores for a track stay hidden until you have scored that track.
- Album scores are the average of track scores. Songs rated alone never affect them.
- Part-rated albums don't rank against finished ones.
- The native Apple look: system font on Apple devices and Inter elsewhere, rounded corners,
  grouped `form-row` rows for forms, slider scoring, tab bar and sidebar, with colour only from covers. No record-spine shelf and no coloured "record shop" blocks.
- No email features (digests, recap emails).
- Privacy settings (Friends, Public, Private, Hide my activity, Share what I'm
  playing) win over every feature.

## Questions every brief answers

- **Privacy**: who sees this? What about a Private profile, someone hiding activity,
  a pending friend, an ex-friend, a signed-out visitor?
- **Empty**: what does someone with no friends, or no finished albums, see?
- **Awkward middle**: one person finishes and the other never does; the album or
  friendship is deleted halfway; both act at once.
- **Notice**: how does the other person find out? In-app only, and one event should
  make at most one notification.
- **Undo**: how do you take it back?
- **Database**: does it need a live database change? The owner must approve those, so
  prefer a version that needs none if it's nearly as good.

## The brief

Keep it to one page.

```
# <Feature>
Problem: the moment this helps with, and what people do today.
Smallest version worth shipping: 3–6 bullets.
Not now: what was cut, and why.
How it goes: the steps, screen by screen.
Who sees what: a line per kind of viewer.
Edge cases: the awkward ones, each with a decision.
Acceptance checks: numbered, each one something a tester can watch happen.
Needs: new data, live database change (yes/no), roles required.
Open questions: only ones that change the goal, each with your recommendation.
```

Write acceptance checks as observable behaviour:

- Bad: "Invites work well."
- Good: "Opening an invite link while signed out shows who invited you, and after
  signing up you land on their profile as accepted friends."
- Good: "With a Private profile, the friend sees 'private' and no score, bar or average."

Include at least one check each for privacy, an empty state and phone width.

## Ordering work

Rank by how often it's felt × how many of the group feel it, against effort and risk.
Fix broken things before adding new ones. Put a live database change on its own, so it
can be checked by itself. Split anything that can't be finished in one pull request.
