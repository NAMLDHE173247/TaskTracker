"use client";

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
}: {
  selected?: CalendarColorId | null;
  onSelect: (id: CalendarColorId) => void;
  columnsClass?: string;
  swatchHeightClass?: string;
  disabled?: boolean;
  ringOffsetClass?: string;
  titlePrefix?: string;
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
    </div>
  );
}
