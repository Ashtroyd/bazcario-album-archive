import type { Metadata } from "next";
import { AddAlbumForm } from "@/components/AddAlbumForm";

export const metadata: Metadata = { title: "Add album" };

export default async function NewAlbumPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 data-long className="page-title">Add an album</h1>
        <p className="text-sm text-muted">
          We&apos;ll try to fetch the cover automatically — or upload your own.
        </p>
      </div>

      {sp.error && (
        <p className="border border-accent/40 bg-accent-soft px-3 py-2 text-sm text-accent">
          {sp.error}
        </p>
      )}

      <AddAlbumForm />
    </div>
  );
}
