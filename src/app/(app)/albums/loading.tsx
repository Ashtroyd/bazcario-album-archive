/** Same outline as the library: title, controls, then covers. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading library" className="animate-pulse space-y-3 motion-reduce:animate-none sm:space-y-4">
      <div className="h-11 w-52 bg-ivory sm:h-16 sm:w-80 lg:h-[5.4rem] lg:w-[27rem]" />
      <div className="h-9 w-72 bg-ivory sm:hidden" />
      <div className="h-11 w-72 bg-ivory" />
      <div className="h-11 bg-ivory sm:hidden" />
      <div className="h-11 w-52 bg-ivory lg:w-[44rem]" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i}>
            <div className="aspect-square bg-ivory" />
            <div className="mt-2.5 h-11 w-3/4 bg-ivory" />
            <div className="mt-2 h-7 bg-ivory" />
          </div>
        ))}
      </div>
    </div>
  );
}
