---
name: previewing-ui
description: Renders archive UI in a headless browser and checks it — full-page screenshots at phone and desktop widths, light and dark, plus axe WCAG 2.2 AA scan, sideways-scroll and tap-target checks. Use after changing any component or page, when asked to "show", "screenshot" or "preview" UI, or before calling UI work done.
---

# Previewing archive UI

For components in isolation. To see finished signed-in pages with a sample
library, or to time them, use `previewing-full-pages`.

Pages behind sign-in need a Supabase session, so render the components you
changed on a throwaway public page with sample data, then audit that page.

## 1. Make a scratch page

`src/app/preview-scratch/page.tsx` — a server component that imports the
components you changed and feeds them realistic sample props (long titles,
missing covers, zero and many items). Include:

```tsx
export default function Preview() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-8 p-4">
      <h1 className="sr-only">Preview</h1>
      {/* <MyComponent … /> in each state: empty, typical, long content */}
    </main>
  );
}
```

`w-full min-w-0` on `<main>` matters: without it the page can look fine while
the real layout overflows. Components that call Supabase on render can't be
previewed this way — preview their presentational children instead.

Make it public for this run only:

```bash
sed -i '4a\  "/preview-scratch",' src/lib/supabase/middleware.ts
```

## 2. Start a dev server (background) with dummy env

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_ANON_KEY=preview npx next dev -p 3300
```

Wait until `curl -s -o /dev/null -w '%{http_code}' localhost:3300/preview-scratch` gives 200.
`/login` also works with no scratch page for auth-screen changes.

## 3. Run the audit

```bash
node .claude/skills/previewing-ui/scripts/ui-audit.mjs --routes /preview-scratch --dark
```

Options: `--widths 320,390,1280` (add 320 to stress truncation), `--scale 2`
for screenshots the user will see, `--out <dir>` (default `.ui-audit/`,
git-ignored). It exits 1 on serious/critical axe violations, sideways scroll,
targets under 24 px or a console error on load. Phone targets under 44 px are
warnings: fix them on anything tapped often (score steppers, list rows).

Then **look at every PNG** with the Read tool — the script can't judge
layout, hierarchy or truncation. Review them with the `reviewing-ui-design`
checklist. Fix, re-run, repeat until the report is clean.

## 4. Clean up (always, even if you stop early)

```bash
pkill -f "next dev -p 3300"
rm -rf src/app/preview-scratch .next/dev .ui-audit
git checkout src/lib/supabase/middleware.ts
```

`git status` must show none of these before you commit.

## Gotchas

- Before auditing, make sure port 3300 is free (`curl -s localhost:3300` should
  fail). A server left over from another repo, or the `next-server` child that
  `next start` leaves behind, will answer instead and you'll audit the wrong
  app. Stop leftovers with `pkill -f next-server`.
- Playwright is preinstalled in the cloud container; never run
  `playwright install`. Elsewhere, `npm i -D @playwright/test` once.
- Animations are captured with `reducedMotion: "reduce"`; check motion by
  reading the code (`motion-reduce:` variants), not screenshots.
- After editing tokens in `globals.css`, restart the dev server and
  `rm -rf .next/dev` first: hot reload can keep serving the old values, so
  the audit reports stale contrast.
- The round "N" in the bottom-left of screenshots is the Next dev
  indicator, not part of the app.
- axe can't see contrast inside images or judge focus order — tab through
  interactive parts by reading the markup.
