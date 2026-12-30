"use client";

import { Ban } from "lucide-react";
import {
  CALENDAR_COLOR_PRESETS,
  getCalendarColorVars,
  type CalendarColorId,
} from "@/lib/domain/calendar-colors";

export function CalendarColorSwatches({
  selected,
  onSelect,
  columnsClass = "grid-cols-4 gap-1.5",
  swatchHeightClass = "h-7",
  disabled = false,
  ringOffsetClass = "dark:ring-offset-[#202124]",
  titlePrefix,
  includeNone = false,
}: {
  selected?: CalendarColorId | null;
  onSelect: (id: CalendarColorId) => void;
  columnsClass?: string;
  swatchHeightClass?: string;
  disabled?: boolean;
  ringOffsetClass?: string;
  titlePrefix?: string;
  includeNone?: boolean;
}) {
  return (
    <div className={`grid ${columnsClass}`}>
      {CALENDAR_COLOR_PRESETS.map((preset) => {
        const active = selected === preset.id;
        const label = titlePrefix
          ? `${titlePrefix} ${preset.label}`
          : preset.label;
        return (
          <button
            key={preset.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(preset.id)}
            title={label}
            aria-label={preset.label}
            aria-pressed={active}
            className={`cal-event-tinted flex ${swatchHeightClass} items-center justify-center rounded-lg border transition hover:opacity-90 disabled:opacity-35 ${
              active ? `ring-2 ring-offset-1 ring-[#007aff] ${ringOffsetClass}` : ""
            }`}
            style={getCalendarColorVars(preset) as React.CSSProperties}
          >
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: preset.swatch }}
            />
          </button>
        );
      })}
      {includeNone && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelect("none")}
          title={titlePrefix ? `${titlePrefix} Không màu` : "Không màu"}
          aria-label="Không màu"
          aria-pressed={selected === "none"}
          className={`flex ${swatchHeightClass} items-center justify-center rounded-lg border border-black/[0.14] dark:border-white/[0.18] bg-transparent text-[#6e6e73] dark:text-[#9aa0a6] transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-35 ${
            selected === "none"
              ? `ring-2 ring-offset-1 ring-[#007aff] ${ringOffsetClass}`
              : ""
          }`}
        >
          <Ban className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
