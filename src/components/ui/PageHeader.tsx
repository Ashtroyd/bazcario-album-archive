import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { BackButton } from "@/components/album/BackButton";
import { IconChevronLeft } from "@/components/icons";
import { PageBar } from "@/components/ui/PageBar";

/**
 * The top of every page: a large title, with the way back, the page's buttons and
 * (on phones) the account button around it. On phones that row of buttons stays at the
 * top as you scroll, and the title joins it, small. Must be a direct child of the page.
 *
 *   <PageHeader title="Library" actions={<button className="btn-round" aria-label="Search">…</button>} />
 *   <PageHeader title="Group Compare" back={{ href: "/album/1", label: "Glass Harbour" }} />
 *
 * - title: the page's h1. Leave it out when the page draws its own, and give `barTitle`.
 * - subtitle: one quiet line under the title.
 * - back: deeper pages only. A round button, top left; `label` names where it goes.
 *   With `previous`, it goes to the page you came from, and to `href` only if there wasn't one.
 * - phoneBack: for pages the sidebar has but the tab bar doesn't. Goes to the page you
 *   came from, or to this address; below 1024px only.
 * - actions: one `btn-round` beside the title; with a `back`, two, or one `btn`.
 * - account: the account button, phones only. On unless there's a `back`.
 */
export function PageHeader({ title, barTitle = title, subtitle, back, phoneBack, actions, account = !back }: {
  title?: ReactNode;
  barTitle?: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string; previous?: boolean };
  phoneBack?: string;
  actions?: ReactNode;
  account?: boolean;
}) {
  const buttons = Number(Boolean(actions)) + Number(account);
  return (
    <>
      <PageBar
        title={barTitle}
        ownRow={back ? "always" : phoneBack ? "phone" : undefined}
        back={back?.previous ? <BackButton href={back.href} /> : back ? (
          <Link href={back.href} aria-label={`Back to ${back.label}`} title={`Back to ${back.label}`} className="btn-round">
            <IconChevronLeft size={22} />
          </Link>
        ) : phoneBack ? <span className="flex lg:hidden"><BackButton href={phoneBack} /></span> : null}
        buttons={buttons ? <>{actions}{account ? <AccountMenu className="lg:hidden" /> : null}</> : null}
      />
      {title ? (
        <header data-page-header className="min-w-0">
          <h1 className="page-title" style={{ "--buttons": buttons } as CSSProperties}>{title}</h1>
          {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
        </header>
      ) : <span data-page-header hidden />}
    </>
  );
}
