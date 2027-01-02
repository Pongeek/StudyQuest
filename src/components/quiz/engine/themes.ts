/** Each mode's accent colour. Full class names, because Tailwind only finds literal ones. */
export const THEMES = {
  indigo: {
    card: "",
    bar: "bg-indigo-500",
    text: "text-indigo-400",
    ring: "focus-visible:ring-indigo-400",
    dot: "bg-indigo-500/20 text-indigo-300 ring-2 ring-indigo-500 shadow-md shadow-indigo-500/25",
    button: "bg-indigo-500 hover:bg-indigo-400 text-white",
    badge: "bg-blue-500/10 border-blue-500/20 text-blue-400",
    difficulty: "bg-amber-400",
    option: "hover:border-indigo-500/50 hover:bg-indigo-500/5 hover:shadow-lg hover:shadow-indigo-500/5",
    selected: "border-indigo-500/60 bg-indigo-600/15 text-white shadow-lg shadow-indigo-500/10",
    selectedTile: "bg-indigo-500/30 text-indigo-300",
    field: "focus-visible:ring-indigo-500/50 focus-visible:border-indigo-500/50",
  },
  cyan: {
    card: "border-cyan-500/15",
    bar: "bg-cyan-500",
    text: "text-cyan-400",
    ring: "focus-visible:ring-cyan-400",
    dot: "bg-cyan-500/20 text-cyan-300 ring-2 ring-cyan-500 shadow-md shadow-cyan-500/25",
    button: "bg-cyan-500 hover:bg-cyan-400 text-slate-950",
    badge: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
    difficulty: "bg-cyan-400/70",
    option: "hover:border-cyan-500/50 hover:bg-cyan-500/5",
    selected: "border-cyan-500/60 bg-cyan-600/15 text-white shadow-lg shadow-cyan-500/10",
    selectedTile: "bg-cyan-500/30 text-cyan-300",
    field: "focus-visible:ring-cyan-500/50 focus-visible:border-cyan-500/50",
  },
} as const;

/** The boss arena shares the question card but has its own navigation. */
export const BOSS_THEME = {
  ...THEMES.indigo,
  difficulty: "bg-red-400",
  button: "bg-amber-500 hover:bg-amber-400 text-slate-950",
  option: "hover:border-red-500/40 hover:bg-red-500/5",
  field: "focus-visible:ring-red-500/50 focus-visible:border-red-500/50",
} as const;

/** The timed exam's bar runs amber, like its clock. */
export const TIMED_THEME = { ...THEMES.indigo, bar: "bg-amber-500" } as const;

export type EngineTheme = { readonly [K in keyof typeof THEMES.indigo]: string };
