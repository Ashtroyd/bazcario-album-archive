/** Same outline as most pages: a large title, a section heading, then covers. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" data-page-header className="space-y-6">
      <div className="skeleton h-10 w-44" />
      <div className="skeleton h-7 w-36" />
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i}>
            <div className="skeleton aspect-square w-full" />
            <div className="skeleton mt-2 h-5 w-3/4 rounded-thumb" />
            <div className="skeleton mt-1.5 h-4 w-1/2 rounded-thumb" />
          </div>
        ))}
      </div>
    </div>
  );
}
