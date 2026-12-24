"use client";

import { signout } from "@/app/actions/auth";
import { forgetKept } from "@/lib/keptScores";

/** Signs out, and leaves none of your unsaved scores behind on this device. */
export function SignOutForm({ className, children }: { className?: string; children: React.ReactNode }) {
  return <form action={signout} onSubmit={forgetKept} className={className}>{children}</form>;
}
