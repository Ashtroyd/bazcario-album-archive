import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AlbumFriend } from "@/lib/album-page-data";
import type { Pairing } from "@/lib/rate-together";

const CHECK_MS = 60_000;

/**
 * Friends whose scores opened up during this visit. Only what the server sent counts: a pairing
 * it called unfinished earlier in the visit and calls revealed now, with the friend's scores there.
 * Also asks the server again on returning to the page, and now and then while you wait for a
 * friend, because what they do doesn't reach an open page by itself.
 */
export function useReveal(pairings: Pairing[], friends: AlbumFriend[]): AlbumFriend[] {
  const router = useRouter();
  const [started, setStarted] = useState<string[]>([]);
  const fresh = pairings.filter((p) => p.status === "scoring" && !started.includes(p.id));
  if (fresh.length > 0) setStarted([...started, ...fresh.map((p) => p.id)]);

  const opened = pairings.filter((p) => p.status === "revealed" && started.includes(p.id));
  const revealed = friends.filter((f) => f.overall != null && opened.some((p) => p.friend.id === f.id));

  // The scores and the pairing are read side by side, so one can be a moment behind.
  const behind = opened.length > revealed.length;
  const open = behind || pairings.some((p) => p.status === "pending" || p.status === "scoring");
  const waiting = behind || pairings.some((p) => p.status === "scoring" && p.iFinished);

  useEffect(() => {
    if (!open) return;
    const check = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", check);
    const timer = waiting ? window.setInterval(check, CHECK_MS) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [open, waiting, router]);

  return revealed;
}
