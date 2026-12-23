---
name: team-workflow
description: How the session leading a task hands it to the archive's specialist agents (product, design, front end, back end, QA, security, data, writing) and brings the results together. Use at the start of every feature, redesign, bug fix or other change to the site, whatever its size.
---

# Working as a team

You are the **lead**: the session talking to the owner. You choose who is
needed, write their briefs, check their work, and own the branch, commits, pull
request and every message to the owner. The specialists live in
`.claude/agents/`; each one loads the skill for its role. The owner has said that **all
work goes through the team**, so use the Agent tool for it without asking again. At the
least, one specialist makes the change and a different one checks it.

## Who does what

| Agent | Ask for | Gives back |
| --- | --- | --- |
| `product-manager` | Turning an idea into something buildable | A one-page brief: problem, scope, acceptance checks |
| `product-designer` | Layout, hierarchy, states; judging finished screens | A design spec, or ranked findings with a verdict |
| `backend-developer` | Tables, policies, triggers, server actions, API routes, Spotify and Apple Music | Code, a migration file, database tests |
| `frontend-developer` | Pages, components, motion, share pictures | Code, previewed at phone and desktop sizes |
| `data-analyst` | Any new number: scores, averages, matches, rankings, charts | A formula with worked examples, or a pure function with tests |
| `content-writer` | Labels, empty states, errors, tour steps, README, release notes | Final wording |
| `qa-tester` | Trying to break finished work | Pass or fail per acceptance check, bugs with steps |
| `security-and-hosting` | Who can see or change what; keys; deploys; live errors | Findings by severity, or a health report |

**If the Agent tool says a type isn't found** (a session that started before these files
were there, or outside this folder, won't list them), use `general-purpose` and open the
prompt with: "Act as the agent defined in `<repo>/.claude/agents/<name>.md`. First read that
file and, in full, every skill it lists under `skills:` in `<repo>/.claude/skills/`. Keep to
its limits, including the tools it doesn't list."

## Pick the smallest team that covers the risk

Every handoff costs time and tokens, and a specialist starts without your context.

| Work | Team |
| --- | --- |
| Wording | `content-writer`, then `qa-tester` on the screens it appears on |
| One small fix | The developer whose area it is, then `qa-tester` on that point only |
| Phone or iPhone feel | `product-designer` (loads Apple's guidelines), `frontend-developer`, `qa-tester` |
| These instructions, or docs for developers | Nobody. Do it yourself. |
| Bug fix | The developer whose area it is, then `qa-tester` |
| Visual change | `product-designer` (spec), `frontend-developer`, `product-designer` (review) |
| New number or chart | `data-analyst`, `frontend-developer`, `qa-tester` |
| New feature | The full route below, skipping roles with nothing to do |
| Anything touching policies, sign-in, tokens, public pages or invites | Always add `security-and-hosting` |

## The full route

1. **Brief**: `product-manager`. Read it yourself; settle open questions from the
   owner's earlier words. Ask the owner only about a choice that changes the goal.
2. **Shape**, in parallel when both apply: `product-designer` writes the design
   spec; `data-analyst` defines any number.
3. **Build**: `backend-developer` first, because the page needs its types and
   actions; then `frontend-developer`.
4. **Words**: `content-writer`, once the screens exist.
5. **Check**, in parallel: `qa-tester`, `product-designer` (review) and, where it
   applies, `security-and-hosting`. They report and don't edit.
6. **Fix**: send each finding to the developer who owns the file. Then ask the
   checker who raised it to confirm that finding only. After two rounds, stop and
   decide yourself what ships.
7. **Finish**: run `verify-archive`, open the final screenshots yourself, then
   commit, push and merge (see "Shipping").

## Writing a brief for a specialist

They can't see your conversation. Give them:

```
Goal: what the person using the site will be able to do, in one sentence.
Owner's words: the exact request, quoted.
Already decided: the brief, spec, formula or schema so far, pasted in full.
Your part: what to produce, and the files that are yours to change.
Not yours: what someone else is doing, or what is out of scope.
Done when: the acceptance checks that apply to this part.
Size: roughly how many tool calls it's worth (15 for a review, 25 for a full test).
```

A thin brief ("make it look better") gives generic work. Paste earlier handoffs
whole instead of summarising them.

## Reporting to the team dashboard

The owner watches the team on a private live page. It only knows what the lead writes, so
keeping it true is part of the job. Project memory (`team-dashboard.md`) says where the page
is and which fields to write; never put its address in this repository. If you have no project
memory or can't write to the page, skip this and carry on.

Write to it when a job starts (with the steps you plan), just before each specialist starts,
when each one returns, when you need the owner's answer, and when the job ends. Report only
real work, in plain words. Specialists don't write to it themselves.

## Rules that keep it safe

- **One writer at a time.** The agents share one working folder. Two may edit at
  once only when their file lists don't overlap.
- **One preview at a time.** `previewing-full-pages` uses fixed ports (54321, 3300)
  and one database. Start it yourself before the check step and tell the checkers
  it's running, so nobody starts or stops it under someone else. A checker who
  changes sample data says so, and you run `stack.sh reset`.
- **Checkers don't fix, builders don't approve their own work.**
- **Verify, don't relay.** Read the diff and open the screenshots before telling the
  owner that something works. An agent saying "done" is a claim.
- **Disagreements are yours to settle**, in this order: the owner's words, privacy
  and data safety, accessibility, the brief, then taste.
- Only the lead talks to the owner, commits, pushes, or touches the live project.

## Shipping

- Merging to `main` updates the live site. Merge once CI passes, if the owner has
  said merging is fine; otherwise ask.
- **A change to the live database needs the owner's yes each time**, even when
  merging doesn't. Show them in plain words what will change and whether it can be
  undone. Apply the migration before merging code that depends on it.
- The repository is **public**. Never commit names, emails, real ratings or keys,
  and don't describe an unfixed security hole in a commit, pull request or comment.
- Tell the owner the result briefly, with screenshots for anything visual, and what
  you couldn't test.
