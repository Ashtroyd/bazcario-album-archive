/** Same outline as the artist page: back, name, your average, then covers. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading artist" data-page-header className="space-y-6">
      <div className="skeleton size-11 rounded-full dense:size-9" />
      <div>
        <div className="skeleton h-10 w-56 max-w-full" />
        <div className="skeleton mt-2 h-5 w-44 rounded-thumb" />
      </div>
      <div className="skeleton h-44 rounded-card sm:h-28" />
      <div className="skeleton h-7 w-28" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-[1.375rem] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] lg:gap-x-[1.375rem] lg:gap-y-[1.875rem]">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <div className="skeleton aspect-square" />
            <div className="skeleton mt-2.5 h-9 w-3/4 rounded-thumb" />
            <div className="skeleton mt-2 h-5 rounded-thumb" />
          </div>
        ))}
      </div>
    </div>
  );
}
