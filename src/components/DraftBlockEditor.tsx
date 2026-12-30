"use client";

import { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import { Trash2 } from "lucide-react";
import { isSafeImageSrc } from "./DraftPreview";

export type DraftBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "bullet"; text: string }
  | { type: "checkbox"; checked: boolean; text: string }
  | { type: "image"; alt: string; src: string };

export function parseDraftBlocks(content: string): DraftBlock[] {
  if (content === "") return [{ type: "paragraph", text: "" }];
  return content.split("\n").map((line) => {
    const checkMatch = line.match(/^[-*]\s+\[([ xX])\]\s?(.*)$/);
    if (checkMatch) {
      return {
        type: "checkbox",
        checked: checkMatch[1].toLowerCase() === "x",
        text: checkMatch[2],
      };
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      return { type: "bullet", text: bulletMatch[1] };
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      return {
        type: "heading",
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2],
      };
    }

    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch && isSafeImageSrc(imgMatch[2])) {
      return { type: "image", alt: imgMatch[1], src: imgMatch[2] };
    }

    return { type: "paragraph", text: line };
  });
}

export function serializeDraftBlocks(blocks: DraftBlock[]): string {
  if (
    blocks.length === 0 ||
    (blocks.length === 1 && blocks[0].type === "paragraph" && blocks[0].text === "")
  ) {
    return "";
  }
  return blocks
    .map((b) => {
      if (b.type === "checkbox") return `- [${b.checked ? "x" : " "}] ${b.text}`;
      if (b.type === "bullet") return `- ${b.text}`;
      if (b.type === "heading") return `${"#".repeat(b.level)} ${b.text}`;
      if (b.type === "image") return `![${b.alt}](${b.src})`;
      return b.text;
    })
    .join("\n");
}

export interface DraftBlockEditorHandle {
  focus: () => void;
  toggleBlockType: (target: "heading" | "bullet" | "checkbox") => void;
  formatBold: () => void;
  insertImage: (alt: string, src: string) => void;
}

function autoResize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export const DraftBlockEditor = forwardRef<
  DraftBlockEditorHandle,
  {
    content: string;
    onChange: (nextContent: string, forceUndo?: boolean) => void;
    onSaveShortcut: () => void;
    onUndoShortcut: () => boolean;
  }
>(function DraftBlockEditor(
  { content, onChange, onSaveShortcut, onUndoShortcut },
  ref
) {
  const blocks = parseDraftBlocks(content);
  const blockRefs = useRef<Map<number, HTMLTextAreaElement>>(new Map());
  const activeIdxRef = useRef<number>(Math.max(0, blocks.length - 1));
  const pendingFocusRef = useRef<{ idx: number; caret?: number | "end" } | null>(
    null
  );

  useEffect(() => {
    for (const el of blockRefs.current.values()) {
      autoResize(el);
    }
    const pending = pendingFocusRef.current;
    if (pending) {
      pendingFocusRef.current = null;
      const target = blockRefs.current.get(pending.idx);
      if (target) {
        target.focus();
        const pos =
          pending.caret === "end" || pending.caret === undefined
            ? target.value.length
            : Math.min(pending.caret, target.value.length);
        target.setSelectionRange(pos, pos);
        activeIdxRef.current = pending.idx;
      }
    }
  });

  function commit(
    nextBlocks: DraftBlock[],
    opts?: { forceUndo?: boolean; focusIdx?: number; caret?: number | "end" }
  ) {
    if (opts?.focusIdx !== undefined) {
      pendingFocusRef.current = { idx: opts.focusIdx, caret: opts.caret };
    }
    onChange(serializeDraftBlocks(nextBlocks), opts?.forceUndo);
  }

  function focusBestBlock(idx?: number) {
    const targetIdx =
      idx !== undefined
        ? Math.min(Math.max(0, idx), blocks.length - 1)
        : Math.min(Math.max(0, activeIdxRef.current), blocks.length - 1);
    const el = blockRefs.current.get(targetIdx);
    if (el) {
      el.focus();
      return;
    }
    // Find nearest text block
    for (let i = blocks.length - 1; i >= 0; i--) {
      const candidate = blockRefs.current.get(i);
      if (candidate) {
        candidate.focus();
        return;
      }
    }
  }

  useImperativeHandle(ref, () => ({
    focus() {
      focusBestBlock();
    },
    toggleBlockType(target) {
      const idx = Math.min(
        Math.max(0, activeIdxRef.current),
        blocks.length - 1
      );
      const curr = blocks[idx];
      if (!curr || curr.type === "image") {
        const nextBlock: DraftBlock =
          target === "checkbox"
            ? { type: "checkbox", checked: false, text: "" }
            : target === "bullet"
              ? { type: "bullet", text: "" }
              : { type: "heading", level: 2, text: "" };
        const next = [...blocks];
        next.splice(idx + 1, 0, nextBlock);
        commit(next, { forceUndo: true, focusIdx: idx + 1, caret: 0 });
        return;
      }

      const next = [...blocks];
      if (curr.type === target) {
        next[idx] = { type: "paragraph", text: curr.text };
      } else if (target === "checkbox") {
        next[idx] = { type: "checkbox", checked: false, text: curr.text };
      } else if (target === "bullet") {
        next[idx] = { type: "bullet", text: curr.text };
      } else {
        next[idx] = { type: "heading", level: 2, text: curr.text };
      }
      commit(next, { forceUndo: true, focusIdx: idx, caret: "end" });
    },
    formatBold() {
      const idx = Math.min(
        Math.max(0, activeIdxRef.current),
        blocks.length - 1
      );
      const curr = blocks[idx];
      const el = blockRefs.current.get(idx);
      if (!curr || curr.type === "image") return;
      const text = curr.text;
      const start = el ? el.selectionStart : text.length;
      const end = el ? el.selectionEnd : text.length;
      const selected = text.slice(start, end);

      let nextText: string;
      let caretPos: number;
      if (
        selected.startsWith("**") &&
        selected.endsWith("**") &&
        selected.length >= 4
      ) {
        const unwrapped = selected.slice(2, -2);
        nextText = text.slice(0, start) + unwrapped + text.slice(end);
        caretPos = start + unwrapped.length;
      } else {
        const placeholder = selected || "chữ in đậm";
        nextText = text.slice(0, start) + `**${placeholder}**` + text.slice(end);
        caretPos = start + 2 + placeholder.length;
      }

      const next = [...blocks];
      next[idx] = { ...curr, text: nextText };
      commit(next, { forceUndo: true, focusIdx: idx, caret: caretPos });
    },
    insertImage(alt, src) {
      const idx = Math.min(
        Math.max(0, activeIdxRef.current),
        blocks.length - 1
      );
      const next = [...blocks];
      const curr = blocks[idx];
      const imageBlock: DraftBlock = { type: "image", alt, src };
      if (curr && curr.type === "paragraph" && curr.text === "") {
        next.splice(idx, 1, imageBlock, { type: "paragraph", text: "" });
        commit(next, { forceUndo: true, focusIdx: idx + 1, caret: 0 });
      } else {
        next.splice(idx + 1, 0, imageBlock, { type: "paragraph", text: "" });
        commit(next, { forceUndo: true, focusIdx: idx + 2, caret: 0 });
      }
    },
  }));

  function handleTextChange(idx: number, rawValue: string) {
    // Handle multi-line paste cleanly
    if (rawValue.includes("\n")) {
      const curr = blocks[idx];
      if (!curr || curr.type === "image") return;
      const parts = rawValue.replace(/\r\n/g, "\n").split("\n");
      const firstLine = parts[0];
      const rest = parseDraftBlocks(parts.slice(1).join("\n"));
      const next = [...blocks];
      next.splice(idx, 1, { ...curr, text: firstLine }, ...rest);
      commit(next, {
        forceUndo: true,
        focusIdx: idx + rest.length,
        caret: "end",
      });
      return;
    }

    const curr = blocks[idx];
    if (!curr || curr.type === "image") return;

    // Smart Markdown shortcuts at start of paragraph (Notion-style)
    if (curr.type === "paragraph") {
      const checkShortcut = rawValue.match(/^(?:[-*]\s+)?\[([ xX]?)\]\s(.*)$/);
      if (checkShortcut) {
        const next = [...blocks];
        next[idx] = {
          type: "checkbox",
          checked: checkShortcut[1].toLowerCase() === "x",
          text: checkShortcut[2],
        };
        commit(next, { forceUndo: true, focusIdx: idx, caret: checkShortcut[2].length });
        return;
      }

      const bulletShortcut = rawValue.match(/^[-*]\s(.*)$/);
      if (bulletShortcut) {
        const next = [...blocks];
        next[idx] = { type: "bullet", text: bulletShortcut[1] };
        commit(next, { forceUndo: true, focusIdx: idx, caret: bulletShortcut[1].length });
        return;
      }

      const headingShortcut = rawValue.match(/^(#{1,3})\s(.*)$/);
      if (headingShortcut) {
        const next = [...blocks];
        next[idx] = {
          type: "heading",
          level: headingShortcut[1].length as 1 | 2 | 3,
          text: headingShortcut[2],
        };
        commit(next, { forceUndo: true, focusIdx: idx, caret: headingShortcut[2].length });
        return;
      }
    }

    const next = [...blocks];
    next[idx] = { ...curr, text: rawValue };
    commit(next);
  }

  function handleKeyDown(
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    idx: number
  ) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      onSaveShortcut();
      return;
    }
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      const curr = blocks[idx];
      if (curr && curr.type !== "image") {
        activeIdxRef.current = idx;
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const selected = curr.text.slice(start, end);
        const placeholder = selected || "chữ in đậm";
        const nextText =
          curr.text.slice(0, start) +
          `**${placeholder}**` +
          curr.text.slice(end);
        const next = [...blocks];
        next[idx] = { ...curr, text: nextText };
        commit(next, {
          forceUndo: true,
          focusIdx: idx,
          caret: start + 2 + placeholder.length,
        });
      }
      return;
    }
    if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
      if (onUndoShortcut()) {
        e.preventDefault();
      }
      return;
    }

    const curr = blocks[idx];
    if (!curr || curr.type === "image") return;

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      const cursor = el.selectionStart;
      const before = curr.text.slice(0, cursor);
      const after = curr.text.slice(el.selectionEnd);

      // Pressing Enter on an empty checklist/bullet/heading exits back to normal paragraph
      if (curr.type !== "paragraph" && curr.text.trim() === "") {
        const next = [...blocks];
        next[idx] = { type: "paragraph", text: "" };
        commit(next, { forceUndo: true, focusIdx: idx, caret: 0 });
        return;
      }

      const next = [...blocks];
      next[idx] = { ...curr, text: before };
      const created: DraftBlock =
        curr.type === "checkbox"
          ? { type: "checkbox", checked: false, text: after }
          : curr.type === "bullet"
            ? { type: "bullet", text: after }
            : { type: "paragraph", text: after };
      next.splice(idx + 1, 0, created);
      commit(next, { forceUndo: true, focusIdx: idx + 1, caret: 0 });
      return;
    }

    if (
      e.key === "Backspace" &&
      e.currentTarget.selectionStart === 0 &&
      e.currentTarget.selectionEnd === 0
    ) {
      if (curr.type !== "paragraph") {
        e.preventDefault();
        const next = [...blocks];
        next[idx] = { type: "paragraph", text: curr.text };
        commit(next, { forceUndo: true, focusIdx: idx, caret: 0 });
        return;
      }

      if (idx > 0) {
        e.preventDefault();
        const prev = blocks[idx - 1];
        const next = [...blocks];
        if (prev.type === "image") {
          next.splice(idx - 1, 1);
          commit(next, { forceUndo: true, focusIdx: idx - 1, caret: 0 });
        } else {
          const prevLen = prev.text.length;
          next[idx - 1] = { ...prev, text: prev.text + curr.text };
          next.splice(idx, 1);
          commit(next, { forceUndo: true, focusIdx: idx - 1, caret: prevLen });
        }
        return;
      }
    }

    if (
      e.key === "ArrowUp" &&
      e.currentTarget.selectionStart === 0 &&
      idx > 0
    ) {
      e.preventDefault();
      for (let i = idx - 1; i >= 0; i--) {
        if (blocks[i].type !== "image") {
          focusBestBlock(i);
          break;
        }
      }
    } else if (
      e.key === "ArrowDown" &&
      e.currentTarget.selectionEnd === curr.text.length &&
      idx < blocks.length - 1
    ) {
      e.preventDefault();
      for (let i = idx + 1; i < blocks.length; i++) {
        if (blocks[i].type !== "image") {
          focusBestBlock(i);
          break;
        }
      }
    }
  }

  function handleContainerClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) {
      const last = blocks[blocks.length - 1];
      if (!last || last.type === "image") {
        const next: DraftBlock[] = [...blocks, { type: "paragraph", text: "" }];
        commit(next, { focusIdx: next.length - 1, caret: 0 });
      } else {
        focusBestBlock(blocks.length - 1);
      }
    }
  }

  return (
    <div
      role="region"
      aria-label="Nội dung nháp"
      onClick={handleContainerClick}
      className="min-h-0 w-full flex-1 overflow-y-auto cursor-text rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] dark:bg-[#1c1d1f] p-4 sm:p-5 space-y-1 focus-within:border-blue-500/60"
    >
      {blocks.map((block, idx) => {
        if (block.type === "image") {
          return (
            <div key={idx} className="group relative my-2 inline-block max-w-full">
              <img
                src={block.src}
                alt={block.alt || "Ảnh đính kèm"}
                className="block max-h-96 max-w-full rounded-xl border border-black/10 dark:border-white/15 object-contain bg-black/[0.02] dark:bg-white/[0.03]"
              />
              <button
                type="button"
                onClick={() => {
                  const next = blocks.filter((_, i) => i !== idx);
                  commit(
                    next.length > 0 ? next : [{ type: "paragraph", text: "" }],
                    { forceUndo: true, focusIdx: Math.max(0, idx - 1) }
                  );
                }}
                title="Xóa ảnh"
                aria-label="Xóa ảnh"
                className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/65 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition hover:bg-[#ff3b30]"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          );
        }

        const isOnlyEmpty =
          blocks.length === 1 &&
          block.type === "paragraph" &&
          block.text === "";

        const textClass =
          block.type === "heading"
            ? block.level === 1
              ? "text-xl font-bold tracking-tight pt-1"
              : block.level === 2
                ? "text-lg font-semibold tracking-tight pt-0.5"
                : "text-base font-semibold"
            : block.type === "checkbox" && block.checked
              ? "text-sm sm:text-[15px] leading-7 line-through opacity-55"
              : "text-sm sm:text-[15px] leading-7";

        const placeholder =
          block.type === "checkbox"
            ? "Mục cần làm…"
            : block.type === "bullet"
              ? "Mục danh sách…"
              : block.type === "heading"
                ? "Tiêu đề…"
                : isOnlyEmpty
                  ? "Viết nháp tại đây…"
                  : "";

        return (
          <div key={idx} className="flex items-start gap-2.5">
            {block.type === "checkbox" && (
              <input
                type="checkbox"
                checked={block.checked}
                aria-label={`Đánh dấu "${block.text || "mục checklist"}"`}
                onChange={() => {
                  const next = [...blocks];
                  next[idx] = { ...block, checked: !block.checked };
                  commit(next, { forceUndo: true });
                }}
                className="mt-[6px] h-4 w-4 shrink-0 rounded accent-[#007aff] cursor-pointer"
              />
            )}
            {block.type === "bullet" && (
              <span
                aria-hidden
                className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70"
              />
            )}
            <textarea
              ref={(el) => {
                if (el) blockRefs.current.set(idx, el);
                else blockRefs.current.delete(idx);
              }}
              rows={1}
              spellCheck={false}
              value={block.text}
              placeholder={placeholder}
              onFocus={() => {
                activeIdxRef.current = idx;
              }}
              onChange={(e) => {
                autoResize(e.currentTarget);
                handleTextChange(idx, e.target.value);
              }}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-[var(--text-primary)] placeholder:text-[#86868b] outline-none ${textClass}`}
            />
          </div>
        );
      })}
    </div>
  );
});
