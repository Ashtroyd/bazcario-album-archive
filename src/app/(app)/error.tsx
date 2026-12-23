"use client";

import { PageHeader } from "@/components/ui/PageHeader";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-5">
      <PageHeader title="Something Went Wrong" />
      <div className="card max-w-md space-y-4">
        <p className="text-body">
          {error.message || "An unexpected error occurred."}
        </p>
        <button type="button" onClick={reset} className="btn btn-lg btn-primary w-full">
          Try Again
        </button>
      </div>
    </div>
  );
}
