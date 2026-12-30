"use client";

import { Fragment } from "react";

export function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/png;base64,") ||
    trimmed.startsWith("data:image/jpeg;base64,") ||
    trimmed.startsWith("data:image/webp;base64,") ||
    trimmed.startsWith("data:image/gif;base64,")
  );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const pattern = /(!\[([^\]]*)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      const alt = match[2];
      const src = match[3];
      if (isSafeImageSrc(src)) {
        nodes.push(
          <img
            key={`${keyPrefix}-img-${tokenIdx++}`}
            src={src}
            alt={alt || "Ảnh đính kèm"}
            className="my-2 block max-h-96 max-w-full rounded-xl border border-black/10 dark:border-white/15 object-contain bg-black/[0.02] dark:bg-white/[0.03]"
          />
        );
      } else {
        nodes.push(match[0]);
      }
    } else if (match[4] !== undefined) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${tokenIdx++}`}
          className="font-semibold text-[var(--text-primary)]"
        >
          {match[4]}
        </strong>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function DraftPreview({
  content,
  onToggleCheckbox,
}: {
  content: string;
  onToggleCheckbox: (lineIndex: number) => void;
}) {
  if (!content.trim()) {
    return (
      <div className="grid flex-1 place-items-center text-sm text-[var(--text-secondary)]">
        Chưa có nội dung để xem trước.
      </div>
    );
  }

  const lines = content.split("\n");

  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] dark:bg-[#1c1d1f] p-4 sm:p-5 text-sm sm:text-[15px] leading-7 text-[var(--text-primary)] space-y-1.5">
      {lines.map((line, idx) => {
        if (!line.trim()) {
          return <div key={idx} className="h-2.5" />;
        }

        const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const body = renderInline(headingMatch[2], `h-${idx}`);
          if (level === 1) {
            return (
              <h1 key={idx} className="text-xl font-bold tracking-tight pt-1">
                {body}
              </h1>
            );
          }
          if (level === 2) {
            return (
              <h2 key={idx} className="text-lg font-semibold tracking-tight pt-1">
                {body}
              </h2>
            );
          }
          return (
            <h3 key={idx} className="text-base font-semibold pt-0.5">
              {body}
            </h3>
          );
        }

        const checkMatch = line.match(/^[-*]\s+\[([ xX])\]\s?(.*)$/);
        if (checkMatch) {
          const checked = checkMatch[1].toLowerCase() === "x";
          return (
            <label
              key={idx}
              className="flex items-start gap-2.5 cursor-pointer py-0.5"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleCheckbox(idx)}
                className="mt-1.5 h-4 w-4 shrink-0 rounded accent-[#007aff] cursor-pointer"
              />
              <span
                className={`min-w-0 flex-1 ${
                  checked ? "line-through opacity-60" : ""
                }`}
              >
                {renderInline(checkMatch[2], `c-${idx}`)}
              </span>
            </label>
          );
        }

        const listMatch = line.match(/^[-*]\s+(.*)$/);
        if (listMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span
                aria-hidden
                className="mt-[0.72em] h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70"
              />
              <span className="min-w-0 flex-1">
                {renderInline(listMatch[1], `li-${idx}`)}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words">
            <Fragment>{renderInline(line, `p-${idx}`)}</Fragment>
          </p>
        );
      })}
    </div>
  );
}
