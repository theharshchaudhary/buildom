/** 24px stroke icons, drawn to one weight. */
const ICONS = {
  today: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6',
  verify: 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.500 7-10V6zM9 12l2 2 4-4',
  complaint: 'M4 5h16v11H10l-5 4v-4H4zM12 8v3M12 13.500v.01',
  booking: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500',
  service: 'M14 6a4.500 4.500 0 0 1 6-1l-3 3 .5 2.500L20 11l2-2a4.500 4.500 0 0 1-6 5l-7 7-3-3 7-7a4.500 4.500 0 0 1 1-5M6 4 3 7l4 4',
  rules: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  log: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4',
  dispute: 'M12 4 2.500 20h19zM12 10v4M12 17v.01',
  hourglass: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
  money: 'M3 6h18v12H3zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M6 9.500v.01M18 14.500v.01',
  job: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  project: 'M4 20V9l6-5 6 5v11M16 12h4v8M2 20h20M8 20v-5h4v5M10 9v.01',
  shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5',
  order: 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10M8 5l8 4',
  review: 'm12 4 2.500 5.200 5.700.800-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.800z',
  report: 'M5 20V10M12 20V4M19 20v-7M3 20h18',
  staff: 'M4 5h16v15H4zM9 5V3h6v2M12 12.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4M8 17c.5-2 2-3 4-3s3.500 1 4 3',
  invite: 'M10 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M3 20c.5-4 3-6 7-6 1.500 0 2.800.3 3.900.9M18 14v6M15 17h6',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4M12 5V3',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  password: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2',
  logout: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}
