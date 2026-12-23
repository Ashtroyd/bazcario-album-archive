type IconProps = { className?: string; size?: number };

function svgProps(size = 24) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}

export function IconHome({ className, size, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(size)} fill={filled ? "currentColor" : "none"} className={className}>
      <path d="M3.5 11 12 4l8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5" />
    </svg>
  );
}

export function IconDisc({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.4" />
    </svg>
  );
}

export function IconPlus({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconCheck({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconUsers({ className, size, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(size)} fill={filled ? "currentColor" : "none"} className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.8 2.9-6 6.5-6s6.5 2.2 6.5 6" />
      <path fill="none" d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6c2.2.8 3.5 2.7 3.5 5.4" />
    </svg>
  );
}

export function IconBell({ className, size, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(size)} fill={filled ? "currentColor" : "none"} className={className}>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 21h4" />
    </svg>
  );
}

export function IconStar({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9L12 3.5Z" />
    </svg>
  );
}

export function IconComment({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.36-4.1-1L3 21l1.5-5.4A8.5 8.5 0 1 1 21 12Z" />
    </svg>
  );
}

export function IconHeart({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 20.5s-7.5-4.7-9.3-9.2C1.5 8.2 3.3 5 6.6 5c2 0 3.6 1.1 4.4 2.7 1.7-2 3.4-2.7 5.4-2.7 2.3 0 4.1 3.2 2.9 6.3C17.5 15.8 12 20.5 12 20.5Z" />
    </svg>
  );
}

export function IconMoon({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
    </svg>
  );
}

export function IconSun({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function IconUserPlus({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M15 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-4A3.5 3.5 0 0 0 4 18.5V20" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M19 8v6M16 11h6" />
    </svg>
  );
}

export function IconEllipsis({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3" />
    </svg>
  );
}

export function IconShare({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 3v12M8 6.5 12 3l4 3.5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}

export function IconSend({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M20.5 3.5 3.5 9.8l7.2 3.5 3.5 7.2zM20.5 3.5l-9.8 9.8" />
    </svg>
  );
}

export function IconImage({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m5 18 5-5 3.5 3.5L16 14l4 4" />
    </svg>
  );
}

export function IconTrash({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 7h16M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" />
      <path d="M6.5 7 7 19a2 2 0 0 0 2 1.9h6A2 2 0 0 0 17 19l.5-12" />
    </svg>
  );
}

export function IconChevronUp({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m6 15 6-6 6 6" />
    </svg>
  );
}

export function IconChevronDown({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function IconHeadphones({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3.5" y="14" width="4" height="6" rx="1.6" />
      <rect x="16.5" y="14" width="4" height="6" rx="1.6" />
    </svg>
  );
}

export function IconMegaphone({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M3 11v2a2 2 0 0 0 2 2h1l1 5h2l-1-5h2l9 4V7l-9 4H6a2 2 0 0 0-2 2Z" />
      <path d="M17 9.5a3.5 3.5 0 0 1 0 5" />
    </svg>
  );
}

export function IconX({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function IconSearch({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </svg>
  );
}

export function IconSliders({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

export function IconGrid({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </svg>
  );
}

export function IconCovers({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className} fill="currentColor" stroke="none">
      <path d="M3 3h5.4v5.4H3zM9.3 3h5.4v5.4H9.3zM15.6 3H21v5.4h-5.4zM3 9.3h5.4v5.4H3zM9.3 9.3h5.4v5.4H9.3zM15.6 9.3H21v5.4h-5.4zM3 15.6h5.4V21H3zM9.3 15.6h5.4V21H9.3zM15.6 15.6H21V21h-5.4z" />
    </svg>
  );
}

export function IconList({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  );
}

export function IconLibrary({ className, size, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg {...svgProps(size)} fill={filled ? "currentColor" : "none"} className={className}>
      <rect x="4" y="8" width="16" height="12" rx="2.5" />
      <path d="M6 5h12M8 2.5h8" />
    </svg>
  );
}

export function IconFilter({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 7h16M7 12h10M10 17h4" />
    </svg>
  );
}

export function IconChevronLeft({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m14.5 5-7 7 7 7" />
    </svg>
  );
}

export function IconChevronRight({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

export function IconMusic({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </svg>
  );
}

export function IconQueue({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 6h16M4 12h10M4 18h10M18 13v6M15 16h6" />
    </svg>
  );
}

export function IconCalendar({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <rect x="4" y="5" width="16" height="15" rx="3" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </svg>
  );
}

export function IconChart({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M5 20v-7M12 20V5M19 20v-11" strokeWidth="3" />
    </svg>
  );
}

export function IconPie({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M20.5 14A8.8 8.8 0 1 1 10 3.5V14z" />
      <path d="M14 3.4A8.8 8.8 0 0 1 20.6 10H14z" />
    </svg>
  );
}

export function IconReplay({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8" />
    </svg>
  );
}

export function IconLock({ className, size }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  );
}
