import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { requireUser } from "@/lib/auth";
import { parseView, VIEW_COOKIE } from "@/lib/library";
import { loadLibrary } from "@/lib/library-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage() {
  const [user, jar] = await Promise.all([requireUser(), cookies()]);
  const albums = await loadLibrary(await createClient(), user.id);

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <h1 className="font-serif text-5xl leading-[0.9] font-extrabold tracking-[-0.04em] text-ink font-stretch-125% sm:text-7xl lg:text-8xl">
          Library
        </h1>
        <LibraryModeSwitch active="albums" />
      </div>
      <LibraryBrowser albums={albums} initialView={parseView(jar.get(VIEW_COOKIE)?.value)} />
    </div>
  );
}
