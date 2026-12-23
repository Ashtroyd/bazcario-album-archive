/** Same outline as the library: title, controls, then covers. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading library" className="space-y-4 lg:space-y-5">
      <div data-page-header className="flex items-center justify-between gap-3">
        <div className="skeleton h-10 w-36" />
        <div className="skeleton h-11 w-38 rounded-full lg:h-9 lg:w-[45rem]" />
      </div>
      <div className="skeleton h-11 rounded-full lg:hidden" />
      <div className="skeleton h-11 max-w-md rounded-full lg:hidden" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-[1.375rem] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] lg:gap-x-[1.375rem] lg:gap-y-[1.875rem]">
        {Array.from({ length: 10 }, (_, i) => (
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
