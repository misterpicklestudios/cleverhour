const line = { fill: "none", stroke: "currentColor", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round" } as const;

/** All icons are drawn for this app. */
const icons = {
  "on-this-day": <g {...line}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 2v5M16 2v5" /></g>,
  "deep-cut": <path {...line} d="M12 2c4 3 5 7 5 11l-2 4H9l-2-4c0-4 1-8 5-11ZM7 12l-3 3v4l4-2M17 12l3 3v4l-4-2M12 20v2M12 9v0" />,
  five: <g {...line} stroke-width="2"><rect x="1.500" y="7" width="6" height="10" rx="1" /><rect x="9" y="7" width="6" height="10" rx="3" /><rect x="16.500" y="7" width="6" height="10" rx="1" /></g>,
  solitaire: <path fill="currentColor" d="M12 2c5 6 9 8 9 12a4.500 4.500 0 0 1-7.500 3.300L15 22H9l1.500-4.700A4.500 4.500 0 0 1 3 14c0-4 4-6 9-12Z" />,
  back: <path {...line} d="M20 12H5M11 5l-7 7 7 7" />,
  erase: <path {...line} d="M8 5h12a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H8l-6-7 6-7ZM12 9.500l5 5M17 9.500l-5 5" />,
  check: <path {...line} stroke-width="3.500" d="M4 13l5 5L20 6" />,
  empty: <circle {...line} cx="12" cy="12" r="8" />,
  half: <g><circle {...line} cx="12" cy="12" r="8" /><path fill="currentColor" d="M12 4a8 8 0 0 0 0 16Z" /></g>,
  ranking: <path {...line} d="M3 21v-7h6v7M9 21V8h6v13M15 21v-10h6v10M2 21h20M12 5V3" />,
  launch: <path {...line} d="M12 20V4M5 11l7-7 7 7" />,
  undo: <path {...line} d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" transform="translate(0 -3)" />,
  hint: <g {...line}><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.700c.700.600 1 1.300 1 2.300h6c0-1 .300-1.700 1-2.300A7 7 0 0 0 12 2Z" /></g>,
  finish: <path {...line} d="M4 6l7 6-7 6ZM13 6l7 6-7 6Z" />,
  infinite: <path {...line} d="M12 12c-2-3-3.800-4.500-6-4.500a4.500 4.500 0 0 0 0 9c2.200 0 4-1.500 6-4.500s3.800-4.500 6-4.500a4.500 4.500 0 0 1 0 9c-2.200 0-4-1.500-6-4.500Z" />,
  home: <g {...line}><circle cx="12" cy="12" r="9" /><path d="M12 6.500V12l4 2.500" /></g>,
  settings: <g {...line}><path d="M3 7h9M18 7h3M3 17h3M12 17h9" /><circle cx="15" cy="7" r="3" /><circle cx="9" cy="17" r="3" /></g>,
  person: <g {...line}><circle cx="12" cy="8" r="4.500" /><path d="M3.500 21c.500-4.500 4-7 8.500-7s8 2.500 8.500 7" /></g>,
  share: <path {...line} d="M12 15V3M7 7l5-5 5 5M5 12v8h14v-8" />,
  people: <g {...line}><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6.500 7-6.500s7 2.500 7 6.500M16 4.500a4 4 0 0 1 0 7M18.500 15c2.200.900 3.500 3 3.500 6" /></g>,
  flame: <path {...line} d="M12 2c1 4 6 6.500 6 12a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5.200C9 11 10 12 11 12c1-3-1-6 1-10Z" />,
  star: <path fill="currentColor" d="M12 2l3 6.700 7.200.800-5.400 4.900 1.500 7.100L12 17.900l-6.300 3.600 1.500-7.100L1.800 9.500 9 8.700Z" />,
};

export type IconName = keyof typeof icons;

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{icons[name]}</svg>
);
