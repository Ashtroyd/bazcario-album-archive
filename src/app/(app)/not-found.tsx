import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

export default function NotFound() {
  return (
    <div className="space-y-5">
      <PageHeader title="Not Found" />
      <div className="card max-w-md space-y-4">
        <p className="text-body">That page or album doesn&apos;t exist.</p>
        <Link href="/albums" className="btn btn-lg btn-primary w-full">
          Go to Library
        </Link>
      </div>
    </div>
  );
}
