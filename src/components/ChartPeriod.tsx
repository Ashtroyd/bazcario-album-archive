"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Option = [value: string | number, count: number];

/** All time, one decade or one year: the device's own picker. */
export function ChartPeriod({ current, decades, years }: { current: string; decades: Option[]; years: Option[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState(current);
  const value = pending ? chosen : current;
  // A period in the address with no albums in it still has to show as chosen.
  const [kind, name] = value.split(":");
  const missing = kind !== "all" && !(kind === "decade" ? decades : years).some(([v]) => String(v) === name);

  return (
    <select
      aria-label="Chart period"
      value={value}
      onChange={(e) => {
        const next = e.target.value;
        const [by, period] = next.split(":");
        setChosen(next);
        startTransition(() => router.push(period ? `/charts?by=${by}&value=${period}` : "/charts", { scroll: false }));
      }}
      className="form-value h-11! flex-none! rounded-lg dense:h-9!"
    >
      <option value="all">All Time</option>
      {missing ? <option value={value}>{name}</option> : null}
      <optgroup label="Decades">
        {decades.map(([v, count]) => <option key={v} value={`decade:${v}`}>{v} ({count})</option>)}
      </optgroup>
      <optgroup label="Years">
        {years.map(([v, count]) => <option key={v} value={`year:${v}`}>{v} ({count})</option>)}
      </optgroup>
    </select>
  );
}
