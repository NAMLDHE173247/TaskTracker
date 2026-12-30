export type CalendarColorId =
  | "none"
  | "sky"
  | "mint"
  | "lavender"
  | "peach"
  | "rose"
  | "amber"
  | "teal"
  | "indigo";

export type CalendarColorMode = "auto" | CalendarColorId;

export interface CalendarColorPreset {
  id: CalendarColorId;
  label: string;
  swatch: string;
  lightBg: string;
  lightBgPlanned: string;
  lightBorder: string;
  lightText: string;
  darkBg: string;
  darkBgPlanned: string;
  darkBorder: string;
  darkText: string;
}

export const CALENDAR_COLOR_PRESETS: CalendarColorPreset[] = [
  {
    id: "sky",
    label: "Xanh dương nhạt",
    swatch: "#60a5fa",
    lightBg: "rgba(59, 130, 246, 0.14)",
    lightBgPlanned: "rgba(59, 130, 246, 0.08)",
    lightBorder: "rgba(59, 130, 246, 0.42)",
    lightText: "#1e40af",
    darkBg: "rgba(96, 165, 250, 0.16)",
    darkBgPlanned: "rgba(96, 165, 250, 0.09)",
    darkBorder: "rgba(96, 165, 250, 0.45)",
    darkText: "#bfdbfe",
  },
  {
    id: "mint",
    label: "Xanh bạc hà",
    swatch: "#34d399",
    lightBg: "rgba(16, 185, 129, 0.13)",
    lightBgPlanned: "rgba(16, 185, 129, 0.07)",
    lightBorder: "rgba(16, 185, 129, 0.42)",
    lightText: "#065f46",
    darkBg: "rgba(52, 211, 153, 0.15)",
    darkBgPlanned: "rgba(52, 211, 153, 0.08)",
    darkBorder: "rgba(52, 211, 153, 0.42)",
    darkText: "#a7f3d0",
  },
  {
    id: "lavender",
    label: "Tím oải hương",
    swatch: "#a78bfa",
    lightBg: "rgba(139, 92, 246, 0.13)",
    lightBgPlanned: "rgba(139, 92, 246, 0.07)",
    lightBorder: "rgba(139, 92, 246, 0.42)",
    lightText: "#5b21b6",
    darkBg: "rgba(167, 139, 250, 0.16)",
    darkBgPlanned: "rgba(167, 139, 250, 0.09)",
    darkBorder: "rgba(167, 139, 250, 0.42)",
    darkText: "#ddd6fe",
  },
  {
    id: "peach",
    label: "Cam đào",
    swatch: "#fb923c",
    lightBg: "rgba(249, 115, 22, 0.13)",
    lightBgPlanned: "rgba(249, 115, 22, 0.07)",
    lightBorder: "rgba(249, 115, 22, 0.42)",
    lightText: "#9a3412",
    darkBg: "rgba(251, 146, 60, 0.15)",
    darkBgPlanned: "rgba(251, 146, 60, 0.08)",
    darkBorder: "rgba(251, 146, 60, 0.42)",
    darkText: "#fed7aa",
  },
  {
    id: "rose",
    label: "Hồng phấn",
    swatch: "#f472b6",
    lightBg: "rgba(236, 72, 153, 0.12)",
    lightBgPlanned: "rgba(236, 72, 153, 0.07)",
    lightBorder: "rgba(236, 72, 153, 0.4)",
    lightText: "#9d174d",
    darkBg: "rgba(244, 114, 182, 0.15)",
    darkBgPlanned: "rgba(244, 114, 182, 0.08)",
    darkBorder: "rgba(244, 114, 182, 0.42)",
    darkText: "#fbcfe8",
  },
  {
    id: "amber",
    label: "Vàng nhạt",
    swatch: "#facc15",
    lightBg: "rgba(234, 179, 8, 0.14)",
    lightBgPlanned: "rgba(234, 179, 8, 0.08)",
    lightBorder: "rgba(202, 138, 4, 0.42)",
    lightText: "#854d0e",
    darkBg: "rgba(250, 204, 21, 0.14)",
    darkBgPlanned: "rgba(250, 204, 21, 0.08)",
    darkBorder: "rgba(250, 204, 21, 0.42)",
    darkText: "#fef08a",
  },
  {
    id: "teal",
    label: "Xanh ngọc",
    swatch: "#2dd4bf",
    lightBg: "rgba(20, 184, 166, 0.13)",
    lightBgPlanned: "rgba(20, 184, 166, 0.07)",
    lightBorder: "rgba(20, 184, 166, 0.42)",
    lightText: "#115e59",
    darkBg: "rgba(45, 212, 191, 0.15)",
    darkBgPlanned: "rgba(45, 212, 191, 0.08)",
    darkBorder: "rgba(45, 212, 191, 0.42)",
    darkText: "#99f6e4",
  },
  {
    id: "indigo",
    label: "Chàm nhạt",
    swatch: "#818cf8",
    lightBg: "rgba(99, 102, 241, 0.13)",
    lightBgPlanned: "rgba(99, 102, 241, 0.07)",
    lightBorder: "rgba(99, 102, 241, 0.42)",
    lightText: "#3730a3",
    darkBg: "rgba(129, 140, 248, 0.16)",
    darkBgPlanned: "rgba(129, 140, 248, 0.09)",
    darkBorder: "rgba(129, 140, 248, 0.42)",
    darkText: "#c7d2fe",
  },
];

export const NONE_COLOR_PRESET: CalendarColorPreset = {
  id: "none",
  label: "Không màu",
  swatch: "transparent",
  lightBg: "transparent",
  lightBgPlanned: "transparent",
  lightBorder: "rgba(0, 0, 0, 0.14)",
  lightText: "#1d1d1f",
  darkBg: "transparent",
  darkBgPlanned: "transparent",
  darkBorder: "rgba(255, 255, 255, 0.18)",
  darkText: "#e3e3e3",
};

const PRESET_MAP = new Map<CalendarColorId, CalendarColorPreset>([
  ["none", NONE_COLOR_PRESET],
  ...CALENDAR_COLOR_PRESETS.map((p) => [p.id, p] as const),
]);

export function isValidCalendarColorId(value: string): value is CalendarColorId {
  return PRESET_MAP.has(value as CalendarColorId);
}

export function hashTaskColor(taskId: string): CalendarColorPreset {
  let hash = 0;
  for (let i = 0; i < taskId.length; i++) {
    hash = (hash * 31 + taskId.charCodeAt(i)) >>> 0;
  }
  return CALENDAR_COLOR_PRESETS[hash % CALENDAR_COLOR_PRESETS.length];
}

export type CalendarBorderStyle = "full" | "none" | "minimal";

export const CALENDAR_BORDER_OPTIONS: ReadonlyArray<{
  key: CalendarBorderStyle;
  label: string;
}> = [
  { key: "full", label: "Có viền" },
  { key: "none", label: "Không viền" },
  { key: "minimal", label: "Tối giản" },
];

export const CALENDAR_STORAGE_KEYS = {
  colorMode: "tasktracker-calendar-color-mode",
  taskColors: "tasktracker-calendar-task-colors",
  showBorder: "tasktracker-calendar-show-border",
  borderStyle: "tasktracker-calendar-border-style",
  fontSize: "tasktracker-calendar-fontsize",
  hourHeight: "tasktracker-calendar-hourheight",
} as const;

export function readCalendarBorderStyle(): CalendarBorderStyle {
  if (typeof window === "undefined") return "full";
  try {
    const saved = localStorage.getItem(CALENDAR_STORAGE_KEYS.borderStyle);
    if (saved === "full" || saved === "none" || saved === "minimal") {
      return saved;
    }
    if (localStorage.getItem(CALENDAR_STORAGE_KEYS.showBorder) === "false") {
      return "none";
    }
  } catch {
    // ignore
  }
  return "full";
}

export function getCalendarColorVars(
  preset: CalendarColorPreset,
  planned = false
): Record<string, string> {
  return {
    "--ev-bg": planned ? preset.lightBgPlanned : preset.lightBg,
    "--ev-bg-dark": planned ? preset.darkBgPlanned : preset.darkBg,
    "--ev-border": preset.lightBorder,
    "--ev-border-dark": preset.darkBorder,
    "--ev-text": preset.lightText,
    "--ev-text-dark": preset.darkText,
  };
}

export function readCalendarColorMode(): CalendarColorMode {
  if (typeof window === "undefined") return "auto";
  try {
    const saved = localStorage.getItem(CALENDAR_STORAGE_KEYS.colorMode);
    if (saved === "auto" || (saved && isValidCalendarColorId(saved))) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return "auto";
}

export function readCalendarTaskColors(): Record<string, CalendarColorId> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEYS.taskColors);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const clean: Record<string, CalendarColorId> = {};
    for (const [tid, cid] of Object.entries(parsed)) {
      if (isValidCalendarColorId(cid)) clean[tid] = cid;
    }
    return clean;
  } catch {
    return {};
  }
}

export function writeCalendarTaskColors(
  next: Record<string, CalendarColorId>
): void {
  if (typeof window === "undefined") return;
  try {
    if (Object.keys(next).length === 0) {
      localStorage.removeItem(CALENDAR_STORAGE_KEYS.taskColors);
    } else {
      localStorage.setItem(CALENDAR_STORAGE_KEYS.taskColors, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveEventColor(
  taskId: string,
  colorMode: CalendarColorMode,
  taskColors: Record<string, CalendarColorId>
): CalendarColorPreset {
  const override = taskColors[taskId];
  if (override && PRESET_MAP.has(override)) {
    return PRESET_MAP.get(override)!;
  }
  if (colorMode !== "auto" && PRESET_MAP.has(colorMode)) {
    return PRESET_MAP.get(colorMode)!;
  }
  return hashTaskColor(taskId);
}
