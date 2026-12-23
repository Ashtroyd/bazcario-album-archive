import { IconHeadphones } from "@/components/icons";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-(--gutter) pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <div className="mb-6 flex max-w-sm flex-col items-center text-center">
        <span className="mb-4 grid size-16 place-items-center rounded-[1.125rem] bg-accent-strong text-on-accent">
          <IconHeadphones size={34} />
        </span>
        <h1 className="text-3xl font-bold tracking-[-0.025em] text-balance text-ink">
          Bazcario&apos;s Album Archive
        </h1>
        <p className="mt-1.5 text-sm text-balance text-muted">
          Rate albums track by track. Compare with friends.
        </p>
      </div>
      {children}
    </main>
  );
}
