import { IconHeadphones } from "@/components/icons";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-6 text-center">
        <h1 className="flex flex-col items-center gap-3 font-serif text-3xl leading-none font-extrabold tracking-[-0.04em] text-balance text-ink font-stretch-125% sm:text-4xl">
          <IconHeadphones size={32} className="text-accent" />
          Bazcario&apos;s Album Archive
        </h1>
        <p className="mt-1 text-sm text-muted">
          Rate albums track-by-track. Compare with friends.
        </p>
      </div>
      {children}
    </div>
  );
}
