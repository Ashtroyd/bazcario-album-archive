import type { ReactNode } from "react";

// The site's icons (src/components/icons.tsx), which can't be shared: these are drawn with Spotify's React.
function Icon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg className="baa-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const IconMinus = () => <Icon size={20}><path d="M5 12h14" /></Icon>;
export const IconPlus = () => <Icon size={20}><path d="M12 5v14M5 12h14" /></Icon>;
export const IconClose = () => <Icon size={16}><path d="M18 6 6 18M6 6l12 12" /></Icon>;
export const IconChevron = () => <Icon size={16}><path d="m9 5 7 7-7 7" /></Icon>;
export const IconAlert = () => <Icon size={28}><path d="M12 4v10M12 19.5v.01" /></Icon>;
export const IconMusic = () => (
  <Icon size={28}>
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </Icon>
);
