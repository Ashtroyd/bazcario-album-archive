/** Says why some albums are missing from an average or a ranking. */
export function UnfinishedNote({ count, className = "" }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <p className={`text-xs text-muted ${className}`}>
      {count === 1 ? "1 album you’re still scoring isn’t counted yet." : `${count} albums you’re still scoring aren’t counted yet.`}
    </p>
  );
}
