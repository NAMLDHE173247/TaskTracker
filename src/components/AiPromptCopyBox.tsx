"use client";

import { useRef, useState } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { ActionTip } from "./HelpTip";

export function AiPromptCopyBox({
  accentColor,
  primaryLabel,
  primaryCopiedLabel,
  primaryTooltip,
  secondaryLabel,
  secondaryPreviewLabel,
  secondaryCopiedLabel,
  secondaryTooltip,
  primaryDescription,
  secondaryDescription,
  promptText,
  secondaryText,
  loading,
}: {
  accentColor: "blue" | "purple";
  primaryLabel: string;
  primaryCopiedLabel: string;
  primaryTooltip: string;
  secondaryLabel: string;
  secondaryPreviewLabel?: string;
  secondaryCopiedLabel: string;
  secondaryTooltip: string;
  primaryDescription: string;
  secondaryDescription: string;
  promptText: string;
  secondaryText: string;
  loading: boolean;
}) {
  const [copiedPrimary, setCopiedPrimary] = useState(false);
  const [copiedSecondary, setCopiedSecondary] = useState(false);
  const [showPrimary, setShowPrimary] = useState(false);
  const [showSecondary, setShowSecondary] = useState(false);
  const [copyNotice, setCopyNotice] = useState("");
  const primaryRef = useRef<HTMLTextAreaElement | null>(null);
  const secondaryRef = useRef<HTMLTextAreaElement | null>(null);

  const primaryBtnCls =
    accentColor === "blue"
      ? "bg-[#007aff] hover:bg-[#0066d6]"
      : "bg-[#5856d6] hover:bg-[#4745b8]";
  const accentTextCls =
    accentColor === "blue" ? "text-[#007aff]" : "text-[#5856d6]";

  async function copyPrimary() {
    if (!promptText) return;
    setCopyNotice("");
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      setCopiedPrimary(true);
      setTimeout(() => setCopiedPrimary(false), 2000);
    } else {
      setShowPrimary(true);
      setCopyNotice(
        "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (Cmd+C) từ khung bên dưới."
      );
      setTimeout(() => {
        primaryRef.current?.focus();
        primaryRef.current?.select();
      }, 50);
    }
  }

  async function copySecondary() {
    if (!secondaryText) return;
    setCopyNotice("");
    const ok = await copyTextToClipboard(secondaryText);
    if (ok) {
      setCopiedSecondary(true);
      setTimeout(() => setCopiedSecondary(false), 2000);
    } else {
      setShowSecondary(true);
      setCopyNotice(
        "Trình duyệt đang chặn copy tự động. Hãy bấm Ctrl+C (Cmd+C) từ khung bên dưới."
      );
      setTimeout(() => {
        secondaryRef.current?.focus();
        secondaryRef.current?.select();
      }, 50);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        <ActionTip label={primaryLabel} description={primaryTooltip}>
          <button
            type="button"
            disabled={!promptText || loading}
            onClick={copyPrimary}
            className={`ios-press flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${primaryBtnCls}`}
          >
            {copiedPrimary ? (
              <>
                <Check className="h-3.5 w-3.5" /> {primaryCopiedLabel}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> {primaryLabel}
              </>
            )}
          </button>
        </ActionTip>

        <ActionTip label={secondaryLabel} description={secondaryTooltip}>
          <button
            type="button"
            disabled={!secondaryText || loading}
            onClick={copySecondary}
            className="ios-press flex items-center gap-1.5 rounded-xl bg-white border border-black/10 px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
          >
            {copiedSecondary ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#34c759]" />{" "}
                {secondaryCopiedLabel}
              </>
            ) : (
              <>
                <Code2 className={`h-3.5 w-3.5 ${accentTextCls}`} />{" "}
                {secondaryLabel}
              </>
            )}
          </button>
        </ActionTip>
      </div>

      <div className="rounded-xl bg-white/80 border border-black/[0.06] px-3 py-2 text-[11px] leading-relaxed text-[#48484a] space-y-0.5">
        <p>
          <strong className={accentTextCls}>• {primaryLabel}:</strong>{" "}
          {primaryDescription}
        </p>
        <p>
          <strong className="text-[#1d1d1f]">• {secondaryLabel}:</strong>{" "}
          {secondaryDescription}
        </p>
      </div>

      {copyNotice && (
        <p className="rounded-lg bg-[#ff9500]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#9a5700]">
          {copyNotice}
        </p>
      )}

      <div className="flex flex-wrap gap-3 text-xs font-medium">
        <button
          type="button"
          onClick={() => setShowPrimary((v) => !v)}
          className={`${accentTextCls} hover:underline`}
        >
          {showPrimary ? "Ẩn nội dung Prompt" : "Xem nội dung Prompt"}
        </button>
        <button
          type="button"
          onClick={() => setShowSecondary((v) => !v)}
          className="text-[#48484a] hover:underline"
        >
          {showSecondary
            ? `Ẩn ${secondaryPreviewLabel ?? secondaryLabel}`
            : `Xem ${secondaryPreviewLabel ?? secondaryLabel}`}
        </button>
      </div>

      {showPrimary && (
        <textarea
          ref={primaryRef}
          readOnly
          rows={9}
          value={promptText}
          onClick={(e) => e.currentTarget.select()}
          className="w-full rounded-xl border border-black/10 bg-white p-3 font-mono text-[11px] text-[#1d1d1f] focus:border-[#007aff] focus:outline-none"
        />
      )}

      {showSecondary && (
        <textarea
          ref={secondaryRef}
          readOnly
          rows={9}
          value={secondaryText}
          onClick={(e) => e.currentTarget.select()}
          className="w-full rounded-xl border border-black/10 bg-white p-3 font-mono text-[11px] text-[#1d1d1f] focus:border-[#007aff] focus:outline-none"
        />
      )}
    </div>
  );
}
