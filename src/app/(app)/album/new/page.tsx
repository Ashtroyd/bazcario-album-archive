import type { Metadata } from "next";
import { AddAlbumForm } from "@/components/AddAlbumForm";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Add Album" };

export default async function NewAlbumPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div className="mx-auto max-w-3xl lg:mx-0 space-y-5">
      <PageHeader phoneBack="/" title="Add Album" subtitle="Search, then check the details. The cover is fetched for you." />
      {sp.error ? <p role="alert" className="notice" data-tone="bad">{sp.error}</p> : null}
      <AddAlbumForm />
    </div>
  );
}
