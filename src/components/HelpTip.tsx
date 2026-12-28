"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CircleHelp } from "lucide-react";

export function HelpTip({ label, children }: { label: string; children: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [mode, setMode] = useState<"preview" | "pinned" | null>(null);

  function close() {
    clearTimeout(timer.current);
    setMode(null);
  }

  function leave() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setMode((value) => value === "preview" ? null : value);
    }, 160);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!mode) return;
    const button = trigger.current!;
    const tip = panel.current!;
    function position() {
      const rect = button.getBoundingClientRect();
      const left = rect.left + (rect.width - tip.offsetWidth) / 2;
      const below = rect.bottom + 8;
      const top = below + tip.offsetHeight <= window.innerHeight - 12
        ? below
        : rect.top - tip.offsetHeight - 8;
      tip.style.left = Math.max(12, Math.min(left, window.innerWidth - tip.offsetWidth - 12)) + "px";
      tip.style.top = Math.max(12, top) + "px";
    }
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!button.contains(target) && !tip.contains(target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [mode]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full align-middle text-[#6e6e73] hover:bg-blue-500/10 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-[#9aa0a6] dark:hover:text-blue-300"
        aria-label={`Hướng dẫn về ${label}`}
        aria-describedby={mode ? id : undefined}
        aria-expanded={!!mode}
        onPointerEnter={(e) => {
          clearTimeout(timer.current);
          if (e.pointerType === "mouse") setMode((value) => value ?? "preview");
        }}
        onPointerLeave={leave}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setMode("preview");
        }}
        onBlur={close}
        onClick={() => {
          clearTimeout(timer.current);
          setMode((value) => value === "pinned" ? null : "pinned");
        }}
      >
        <CircleHelp className="size-4" aria-hidden />
      </button>
      {mode && createPortal(
        <span
          ref={panel}
          role="tooltip"
          id={id}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={leave}
          className="fixed z-[150] max-h-[calc(100dvh-24px)] w-72 max-w-[calc(100vw-24px)] overflow-auto rounded-2xl border border-white/10 bg-[#22252b] p-3.5 text-left text-[13px] font-normal leading-5 text-zinc-100 shadow-xl dark:bg-[#303238]"
        >
          <strong className="mb-1 block text-sm text-white">{label}</strong>
          {children}
        </span>,
        document.body
      )}
    </>
  );
}

export function ActionTip({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = trigger.current;
    const tip = panel.current;
    if (!anchor || !tip) return;

    function position() {
      if (!anchor || !tip) return;
      const rect = anchor.getBoundingClientRect();
      const left = rect.left + (rect.width - tip.offsetWidth) / 2;
      const below = rect.bottom + 8;
      const top =
        below + tip.offsetHeight <= window.innerHeight - 12
          ? below
          : rect.top - tip.offsetHeight - 8;
      tip.style.left =
        Math.max(12, Math.min(left, window.innerWidth - tip.offsetWidth - 12)) +
        "px";
      tip.style.top = Math.max(12, top) + "px";
    }

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <span
      ref={trigger}
      className="inline-flex items-center"
      aria-describedby={open ? id : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setOpen(true), 160);
      }}
      onPointerLeave={() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setOpen(false), 120);
      }}
      onPointerDown={() => {
        clearTimeout(timer.current);
        setOpen(false);
      }}
      onFocus={(e) => {
        if ((e.target as HTMLElement).matches?.(":focus-visible")) {
          setOpen(true);
        }
      }}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open &&
        createPortal(
          <span
            ref={panel}
            role="tooltip"
            id={id}
            onPointerEnter={() => clearTimeout(timer.current)}
            onPointerLeave={() => {
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setOpen(false), 120);
            }}
            className="pointer-events-none fixed z-[150] w-64 max-w-[calc(100vw-24px)] rounded-2xl border border-white/10 bg-[#22252b] p-3 text-left text-xs font-normal leading-relaxed text-zinc-100 shadow-xl dark:bg-[#303238]"
          >
            <strong className="mb-0.5 block text-[13px] text-white">
              {label}
            </strong>
            {description}
          </span>,
          document.body
        )}
    </span>
  );
}
