/** Same outline as the album page: centred cover, title, then one line per track. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading album" className="animate-pulse motion-reduce:animate-none">
      <div className="mx-auto aspect-square w-52 bg-ivory min-[900px]:w-96" />
      <div className="mx-auto mt-5 h-11 w-64 max-w-full bg-ivory min-[900px]:h-20 min-[900px]:w-[32rem]" />
      <div className="mx-auto mt-3 h-5 w-48 bg-ivory" />
      <div className="mt-8 space-y-3">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-9 bg-ivory" />
        ))}
      </div>
    </div>
  );
}
