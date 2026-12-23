import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { requireUser } from "@/lib/auth";
import { parseView, VIEW_COOKIE } from "@/lib/library";
import { loadLibrary } from "@/lib/library-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage() {
  const [user, jar] = await Promise.all([requireUser(), cookies()]);
  const albums = await loadLibrary(await createClient(), user.id);

  return <LibraryBrowser albums={albums} initialView={parseView(jar.get(VIEW_COOKIE)?.value)} />;
}
