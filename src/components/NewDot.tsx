"use client";

import { useState } from "react";

/** The "new" dot on an update. Opening Updates marks it as seen, so it's kept here if the page refreshes mid-visit. */
export function NewDot({ unread }: { unread: boolean }) {
  const [fresh, setFresh] = useState(unread);
  if (unread && !fresh) setFresh(true);
  if (!fresh) return null;
  return <span className="absolute top-1/2 -left-3 size-2 -translate-y-1/2 rounded-full bg-accent"><span className="sr-only">New.</span></span>;
}
