import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { IconChevronLeft } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * The top of every page: a large title, with the way back, the page's buttons and
 * (on phones) the account button around it.
 *
 *   <PageHeader title="Library" actions={<button className="btn-round" aria-label="Search">…</button>} />
 *   <PageHeader title="Group Compare" back={{ href: "/album/1", label: "Glass Harbour" }} />
 *
 * - title: the page's h1. Leave it out when the page draws its own, as the album page does.
 * - subtitle: one quiet line under the title.
 * - back: deeper pages only. A round button, top left; `label` names where it goes.
 * - actions: up to two `btn-round`, or one `btn`. Wider controls go in their own row below.
 * - account: the account button, phones only. On unless there's a `back`.
 */
export function PageHeader({ title, subtitle, back, actions, account = !back, className }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  account?: boolean;
  className?: string;
}) {
  const buttons = actions || account ? (
    <div className="flex shrink-0 items-center gap-2.5">
      {actions}
      {account ? <AccountMenu className="lg:hidden" /> : null}
    </div>
  ) : null;
  const words = title ? (
    <div className="min-w-0 flex-1">
      <h1 className="page-title">{title}</h1>
      {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
    </div>
  ) : null;

  return (
    // relative z-20: an open account menu sits above the page below.
    <header data-page-header className={cn("relative z-20", className)}>
      {back ? (
        <div className={cn("flex min-h-11 items-center justify-between gap-3", title != null && "mb-3")}>
          <Link href={back.href} aria-label={`Back to ${back.label}`} title={`Back to ${back.label}`} className="btn-round">
            <IconChevronLeft size={22} />
          </Link>
          {buttons}
        </div>
      ) : null}
      {back ? words : <div className="flex min-h-11 items-start justify-between gap-3">{words}{buttons}</div>}
    </header>
  );
}
