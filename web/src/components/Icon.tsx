// Line icons drawn for Swapenta on a 24 by 24 grid. They are decoration: the name always stands beside them.
const paths = {
  swap: "M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4",
  final: "M12 3l8.6 6.2-3.3 10.1H6.7L3.4 9.2ZM8.5 12l2.5 2.5 4.5-4.5",
  drop: "M12 3.5c3.5 4 6 7 6 10.2a6 6 0 0 1-12 0c0-3.200 2.500-6.200 6-10.200ZM9 14a3 3 0 0 0 3 3",
  launch: "M4 20c8 0 13-5 15-15M14 6l5-1 1 5M4 20h16",
  chart: "M6 4v3m0 7v4M4 7h4v7H4zM12 3v4m0 6v4M10 7h4v6h-4zM18 7v3m0 6v4M16 10h4v6h-4z",
  wallet: "M4 7.500A2.500 2.500 0 0 1 6.500 5H17v3M4 7.500V17a2 2 0 0 0 2 2h14V8H4.500M16 13.500h.01",
  bars: "M5 20v-7M10 20V5M15 20v-10M20 20v-5",
  practice: "M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M16.500 4v3.500H20",
  limit: "M4 12h16M12 3v5m-2.500-2.500L12 8l2.500-2.500M12 21v-5m-2.500 2.500L12 16l2.500 2.500",
  repeat: "M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5",
  route: "M6 18a2 2 0 1 0 0-.01M18 6a2 2 0 1 0 0-.01M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  phone: "M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3ZM10.500 18h3",
  gift: "M4 9h16v4H4zM5.500 13v7h13v-7M12 9v11M12 9c-5 0-5-5-2.500-5S12 9 12 9s0-5 2.500-5S17 9 12 9",
  stable: "M5 9h14M5 15h14",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2",
  calendar: "M4 6h16v14H4zM4 10.500h16M8 3.500V7M16 3.500V7M8 15h2m4 0h2",
  lend: "M8 9a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM4 15c4 0 4 3 8 3h8M4 20c5 0 6 1 10 1",
  perps: "M3 17l5-5 4 3 8-9M15 6h5v5",
  bridge: "M3 17h18M6 17V7M18 17V7M3 11c2 0 3-4 3-4 1.500 5 10.500 5 12 0 0 0 1 4 3 4M12 11v6",
  shield: "M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500V6ZM12 9v4m0 3h.01",
  flag: "M6 21V4M6 5h12l-3 4 3 4H6",
  key: "M8 15a4 4 0 1 0 0-.01M11 12.500 19.500 4M16 7.500l3 3",
  eye: "M2.500 12C6 6 18 6 21.500 12 18 18 6 18 2.500 12ZM9.500 12a2.500 2.500 0 1 0 5 0 2.500 2.500 0 0 0-5 0Z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14",
  tag: "M4 4h8l8 8-8 8-8-8ZM8 8h.01",
};
export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return <span className="icon" aria-hidden><svg viewBox="0 0 24 24" width="24" height="24"><path d={paths[name]} /></svg></span>;
}
