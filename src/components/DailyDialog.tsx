"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function DailyDialog({
  title, icon, onClose, children,
}: {
  title: string;
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="m-auto w-[min(42rem,calc(100vw-1.5rem))] max-h-[90dvh] max-w-none overflow-y-auto rounded-3xl bg-[var(--bg-surface)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/35 backdrop:backdrop-blur-sm"
    >
      <div className="p-4 sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="rounded-xl bg-blue-500/10 p-2 text-blue-600 dark:text-blue-300">{icon}</span>
          <h2 id={headingId} className="flex-1 text-lg font-semibold tracking-tight">{title}</h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="rounded-full bg-black/5 p-2 text-[var(--text-secondary)] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
