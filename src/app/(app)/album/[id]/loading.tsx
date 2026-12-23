/** Same outline as the album page: centred cover, title, bars, then the tracks. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-[48rem]" data-page-header role="status" aria-label="Loading album">
      <div className="skeleton mx-auto aspect-square sleeve-cover rounded-[0.75rem]" />
      <div className="skeleton mx-auto mt-5 h-8 w-56 max-w-full rounded-full md:h-11 md:w-80" />
      <div className="skeleton mx-auto mt-2.5 h-5 w-40 rounded-full" />
      <div className="skeleton mx-auto mt-24 h-[3.125rem] max-w-[33rem] md:mt-16 md:h-16" />
      <div className="skeleton mt-24 h-[32rem] rounded-card md:mt-14" />
    </div>
  );
}
