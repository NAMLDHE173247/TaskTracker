"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bold,
  Check,
  Copy,
  Download,
  ExternalLink,
  Heading2,
  ImagePlus,
  List,
  ListTodo,
  NotebookPen,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";
import { DraftBlockEditor, type DraftBlockEditorHandle } from "./DraftBlockEditor";
import { DraftPreview } from "./DraftPreview";

type Status = "loading" | "loadError" | "saved" | "dirty" | "saving" | "saveError" | "conflict";

const MAX_DRAFT_LENGTH = 100000;
const MAX_HISTORY = 60;

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không đọc được ảnh"));
      el.src = objectUrl;
    });

    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không xử lý được ảnh");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    if (dataUrl.length > 45000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.48);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function DailyDraftPanel({
  date,
  embedded = false,
  onClose: onCloseProp,
}: {
  date: string;
  embedded?: boolean;
  onClose?: () => void;
}) {
  const [status, setStatus] = useState<Status>("loading");
  const [content, setContent] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [canUndo, setCanUndo] = useState(false);

  const [imagePanelOpen, setImagePanelOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageError, setImageError] = useState("");
  const [imageBusy, setImageBusy] = useState(false);

  const latest = useRef("");
  const saved = useRef({ content: "", revision: 0 });
  const saving = useRef<Promise<boolean> | null>(null);
  const editor = useRef<DraftBlockEditorHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const undoStack = useRef<string[]>([]);
  const lastPushAt = useRef<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/daily/draft?date=" + date, { signal: controller.signal });
        if (!res.ok) throw new Error("Draft unavailable");
        const data = await res.json();
        if (controller.signal.aborted) return;
        saved.current = data;
        latest.current = data.content;
        undoStack.current = [];
        setCanUndo(false);
        setContent(data.content);
        setStatus("saved");
      } catch {
        if (!controller.signal.aborted) setStatus("loadError");
      }
    }
    load();
    return () => controller.abort();
  }, [date, attempt]);

  const ready = status !== "loading" && status !== "loadError";
  useEffect(() => {
    if (ready && mode === "edit") editor.current?.focus();
  }, [ready, mode]);

  // Serialize saves so a slower response cannot replace newer typing.
  const save = useCallback(() => {
    if (saving.current) return saving.current;
    async function flush() {
      try {
        while (latest.current !== saved.current.content) {
          const text = latest.current;
          setStatus("saving");
          const res = await fetch("/api/daily/draft", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date, content: text, revision: saved.current.revision }),
          });
          if (res.status === 409) {
            setStatus("conflict");
            return false;
          }
          if (!res.ok) throw new Error("Save failed");
          const { revision } = await res.json();
          saved.current = { content: text, revision };
        }
        setStatus("saved");
        return true;
      } catch {
        setStatus("saveError");
        return false;
      }
    }
    saving.current = flush().finally(() => { saving.current = null; });
    return saving.current;
  }, [date]);

  useEffect(() => {
    if (status !== "dirty") return;
    const timer = setTimeout(save, 650);
    return () => clearTimeout(timer);
  }, [content, status, save]);

  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (saving.current || latest.current !== saved.current.content) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function pushUndo(snapshot: string, force = false) {
    const now = Date.now();
    if (!force && now - lastPushAt.current < 450) return;
    const stack = undoStack.current;
    if (stack[stack.length - 1] === snapshot) return;
    stack.push(snapshot);
    if (stack.length > MAX_HISTORY) stack.shift();
    lastPushAt.current = now;
    setCanUndo(stack.length > 0);
  }

  function applyContentChange(
    next: string,
    opts?: { forceUndo?: boolean }
  ) {
    const clamped = next.slice(0, MAX_DRAFT_LENGTH);
    if (clamped !== latest.current) {
      pushUndo(latest.current, Boolean(opts?.forceUndo));
    }
    latest.current = clamped;
    setContent(clamped);
    setCopied(false);
    if (status !== "conflict" && !saving.current) setStatus("dirty");
  }

  function handleUndo(): boolean {
    const prev = undoStack.current.pop();
    setCanUndo(undoStack.current.length > 0);
    if (prev === undefined) return false;
    latest.current = prev;
    setContent(prev);
    setCopied(false);
    if (status !== "conflict" && !saving.current) setStatus("dirty");
    requestAnimationFrame(() => editor.current?.focus());
    return true;
  }

  function formatBold() {
    if (mode !== "edit") {
      setMode("edit");
      requestAnimationFrame(() => editor.current?.formatBold());
      return;
    }
    editor.current?.formatBold();
  }

  function toggleLinePrefix(prefix: "## " | "- " | "- [ ] ") {
    const target =
      prefix === "## " ? "heading" : prefix === "- [ ] " ? "checkbox" : "bullet";
    if (mode !== "edit") {
      setMode("edit");
      requestAnimationFrame(() => editor.current?.toggleBlockType(target));
      return;
    }
    editor.current?.toggleBlockType(target);
  }

  function insertImageIntoEditor(alt: string, src: string) {
    const estimatedLength = latest.current.length + alt.length + src.length + 8;
    if (estimatedLength > MAX_DRAFT_LENGTH) {
      setImageError("Nội dung nháp đã gần đạt giới hạn 100.000 ký tự — hãy dùng link ảnh thay vì tải ảnh trực tiếp.");
      return false;
    }
    if (mode !== "edit") {
      setMode("edit");
      requestAnimationFrame(() => editor.current?.insertImage(alt, src));
      return true;
    }
    editor.current?.insertImage(alt, src);
    return true;
  }

  function handleInsertImageUrl(e: React.FormEvent) {
    e.preventDefault();
    const url = imageUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      setImageError("Vui lòng nhập URL ảnh hợp lệ (bắt đầu bằng http:// hoặc https://).");
      return;
    }
    const alt = imageAlt.trim() || "ảnh";
    if (insertImageIntoEditor(alt, url)) {
      setImageUrl("");
      setImageAlt("");
      setImageError("");
      setImagePanelOpen(false);
    }
  }

  async function handleInsertImageFile(file: File) {
    setImageError("");
    setImageBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const alt = file.name.replace(/\.[^.]+$/, "") || "ảnh";
      if (insertImageIntoEditor(alt, dataUrl)) {
        setImagePanelOpen(false);
      }
    } catch {
      setImageError("Không thể chèn ảnh này. Thử ảnh khác hoặc dùng URL.");
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleTogglePreviewCheckbox(lineIndex: number) {
    const lines = latest.current.split("\n");
    const line = lines[lineIndex];
    if (line === undefined) return;
    lines[lineIndex] = line.replace(
      /^([-*]\s+\[)([ xX])(\])/,
      (_, a: string, mark: string, b: string) =>
        `${a}${mark.toLowerCase() === "x" ? " " : "x"}${b}`
    );
    applyContentChange(lines.join("\n"), { forceUndo: true });
  }

  function onClose() {
    if (onCloseProp) {
      onCloseProp();
      return;
    }
    if (window.history.length === 1) window.close();
    if (!window.closed) window.location.replace("/daily");
  }

  async function close() {
    if (!ready) {
      if (embedded) onClose();
      return;
    }
    if (status !== "conflict" && (await save())) onClose();
  }

  function handleDownload() {
    if (!content) return;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nhap-${date}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleClear() {
    if (!content) return;
    if (!window.confirm(`Xóa toàn bộ nội dung nháp ngày ${day}/${month}/${year}?`)) {
      return;
    }
    applyContentChange("", { forceUndo: true });
    requestAnimationFrame(() => editor.current?.focus());
  }

  const [year, month, day] = date.split("-");
  const statusText =
    status === "saved"
      ? saved.current.content
        ? "Đã lưu"
        : "Nháp trống"
      : status === "saving"
        ? "Đang lưu…"
        : status === "loading"
          ? "Đang tải…"
          : "Chưa lưu";

  const toolbarBtnClass =
    "inline-flex h-7 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] disabled:opacity-35 transition";

  const formattingBar = (
    <div className="border-b border-black/[0.08] dark:border-white/[0.1] bg-[#f8f9fa]/80 dark:bg-[#18191b]/80 px-3 py-1.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            title="Hoàn tác (Ctrl+Z)"
            aria-label="Hoàn tác"
            className={toolbarBtnClass}
          >
            <Undo2 className="size-3.5" />
            <span className="hidden md:inline">Hoàn tác</span>
          </button>
          <div className="mx-1 h-4 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
          <button
            type="button"
            onClick={formatBold}
            title="In đậm (Ctrl+B)"
            aria-label="In đậm"
            className={toolbarBtnClass}
          >
            <Bold className="size-3.5" />
            <span className="hidden md:inline">In đậm</span>
          </button>
          <button
            type="button"
            onClick={() => toggleLinePrefix("## ")}
            title="Tiêu đề"
            aria-label="Tiêu đề"
            className={toolbarBtnClass}
          >
            <Heading2 className="size-3.5" />
            <span className="hidden md:inline">Tiêu đề</span>
          </button>
          <button
            type="button"
            onClick={() => toggleLinePrefix("- ")}
            title="Danh sách"
            aria-label="Danh sách"
            className={toolbarBtnClass}
          >
            <List className="size-3.5" />
            <span className="hidden md:inline">Danh sách</span>
          </button>
          <button
            type="button"
            onClick={() => toggleLinePrefix("- [ ] ")}
            title="Checklist"
            aria-label="Checklist"
            className={toolbarBtnClass}
          >
            <ListTodo className="size-3.5" />
            <span className="hidden md:inline">Checklist</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImageError("");
              setImagePanelOpen((v) => !v);
            }}
            aria-expanded={imagePanelOpen}
            title="Chèn ảnh"
            aria-label="Chèn ảnh"
            className={`${toolbarBtnClass} ${
              imagePanelOpen
                ? "bg-[#007aff]/12 text-[#007aff] dark:bg-[#8ab4f8]/18 dark:text-[#bfdbfe]"
                : ""
            }`}
          >
            <ImagePlus className="size-3.5" />
            <span className="hidden md:inline">Chèn ảnh</span>
          </button>
        </div>

        <div className="inline-flex rounded-lg bg-black/[0.06] dark:bg-white/[0.08] p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setMode("edit")}
            className={`rounded-md px-2.5 py-0.5 transition ${
              mode === "edit"
                ? "bg-white dark:bg-[#2c2e33] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Soạn
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            className={`rounded-md px-2.5 py-0.5 transition ${
              mode === "preview"
                ? "bg-white dark:bg-[#2c2e33] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Xem trước
          </button>
        </div>
      </div>

      {imagePanelOpen && (
        <form
          onSubmit={handleInsertImageUrl}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#202124] p-2"
        >
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => {
              setImageUrl(e.target.value);
              setImageError("");
            }}
            placeholder="Dán link ảnh https://..."
            className="flex-1 min-w-[180px] rounded-lg border border-black/[0.1] dark:border-white/[0.14] bg-[#f5f5f7] dark:bg-[#17181a] px-2.5 py-1 text-xs text-[var(--text-primary)] outline-none focus:border-[#007aff]"
            autoFocus
          />
          <input
            type="text"
            value={imageAlt}
            onChange={(e) => setImageAlt(e.target.value)}
            placeholder="Mô tả (tùy chọn)"
            className="w-36 rounded-lg border border-black/[0.1] dark:border-white/[0.14] bg-[#f5f5f7] dark:bg-[#17181a] px-2.5 py-1 text-xs text-[var(--text-primary)] outline-none focus:border-[#007aff]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#007aff] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0066d6]"
          >
            Chèn link
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleInsertImageFile(file);
            }}
          />
          <button
            type="button"
            disabled={imageBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] dark:border-white/[0.14] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] disabled:opacity-50"
          >
            <Upload className="size-3.5" />
            {imageBusy ? "Đang nén..." : "Tải ảnh"}
          </button>
          <button
            type="button"
            onClick={() => {
              setImagePanelOpen(false);
              setImageError("");
            }}
            aria-label="Đóng chèn ảnh"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.1]"
          >
            <X className="size-3.5" />
          </button>
          {imageError && (
            <p role="alert" className="w-full text-[11px] text-red-600 dark:text-red-300">
              {imageError}
            </p>
          )}
        </form>
      )}
    </div>
  );

  if (embedded) {
    return (
      <section
        aria-label={`Nháp ngày ${day}/${month}/${year}`}
        className="mac-card rounded-2xl overflow-hidden flex flex-col border border-black/15 dark:border-white/15 h-[calc(100dvh-48px)] min-h-[460px] bg-white dark:bg-[#131314]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 dark:border-white/15 bg-[#f8f9fa] dark:bg-[#18191b] px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={close}
              disabled={status === "conflict" || status === "saving"}
              title="Quay về Daily Tasks"
              aria-label="Quay về Daily Tasks"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] disabled:opacity-45 transition"
            >
              <ArrowLeft className="size-4" />
            </button>
            <NotebookPen aria-hidden="true" className="size-4 shrink-0 text-blue-500" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Nháp ngày {day}/{month}/{year}
            </h2>
            <span
              role="status"
              className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] whitespace-nowrap"
            >
              {statusText}
            </span>
          </div>

          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              disabled={!ready || !content}
              onClick={handleClear}
              title="Xóa toàn bộ nội dung nháp"
              aria-label="Xóa nháp"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30] disabled:opacity-40 transition"
            >
              <Trash2 className="size-4" />
            </button>
            <button
              type="button"
              disabled={!ready || !content}
              onClick={handleDownload}
              title={`Tải xuống nhap-${date}.txt`}
              aria-label="Tải xuống nháp"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] disabled:opacity-40 transition"
            >
              <Download className="size-4" />
            </button>
            <button
              type="button"
              disabled={!ready || !content}
              onClick={async () => setCopied(await copyTextToClipboard(content))}
              title={copied ? "Đã sao chép" : "Sao chép nội dung nháp"}
              aria-label={copied ? "Đã chép" : "Sao chép nháp"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] disabled:opacity-40 transition"
            >
              {copied ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
            </button>
            <div className="mx-1 h-4 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
            <a
              href={`/draft/${date}`}
              target="_blank"
              rel="noopener"
              title="Mở nháp ở tab mới"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="size-3.5" />
              Tab mới
            </a>
            <button
              type="button"
              onClick={close}
              disabled={status === "conflict" || status === "saving"}
              className="rounded-full bg-[#0b57d0] px-3.5 py-1 font-medium text-white hover:bg-[#0842a0] disabled:opacity-50"
            >
              {status === "saveError" ? "Lưu lại" : "Xong"}
            </button>
          </div>
        </div>

        {ready && formattingBar}

        {!ready ? (
          <div role="status" className="grid flex-1 place-items-center text-sm text-[var(--text-secondary)]">
            {status === "loading" ? "Đang mở nháp…" : (
              <span>
                Không tải được nháp.{" "}
                <button
                  type="button"
                  className="text-blue-500 underline"
                  onClick={() => {
                    setStatus("loading");
                    setAttempt((value) => value + 1);
                  }}
                >
                  Thử lại
                </button>
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-1 min-h-0 flex-col p-3 sm:p-4">
            {mode === "preview" ? (
              <DraftPreview
                content={content}
                onToggleCheckbox={handleTogglePreviewCheckbox}
              />
            ) : (
              <DraftBlockEditor
                ref={editor}
                content={content}
                onChange={(next, forceUndo) =>
                  applyContentChange(next, { forceUndo })
                }
                onSaveShortcut={() => {
                  if (status !== "conflict") void save();
                }}
                onUndoShortcut={handleUndo}
              />
            )}
            {(status === "conflict" || status === "saveError") && (
              <div role="alert" className="mt-2.5 text-xs text-red-600 dark:text-red-300">
                {status === "conflict"
                  ? "Nháp đã thay đổi ở nơi khác. Sao chép phần bạn vừa viết trước khi mở lại bản mới."
                  : "Chưa lưu được nháp. Kiểm tra kết nối rồi nhấn Lưu lại."}
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => {
                    if (window.confirm("Đóng và bỏ các thay đổi chưa lưu?")) onClose();
                  }}
                >
                  Bỏ thay đổi
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <main className="flex h-dvh w-full flex-col bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] sm:px-8 sm:py-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <NotebookPen aria-hidden="true" className="size-5 text-blue-500" /> Nháp ngày {day}/{month}/{year}
        </h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!ready || !content}
            onClick={handleClear}
            title="Xóa toàn bộ nội dung nháp"
            aria-label="Xóa nháp"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30] disabled:opacity-40 transition"
          >
            <Trash2 className="size-4" />
          </button>
          <button
            type="button"
            disabled={!ready || !content}
            onClick={handleDownload}
            title={`Tải xuống nhap-${date}.txt`}
            aria-label="Tải xuống nháp"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[var(--text-primary)] disabled:opacity-40 transition"
          >
            <Download className="size-4" />
          </button>
        </div>
      </div>

      {!ready ? (
        <div role="status" className="py-14 text-center text-sm">
          {status === "loading" ? "Đang mở nháp…" : (
            <>Không tải được nháp.{" "}
              <button type="button" className="underline" onClick={() => {
                setStatus("loading");
                setAttempt((value) => value + 1);
              }}>Thử lại</button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mb-3 overflow-hidden rounded-xl border border-[var(--border-hairline)]">
            {formattingBar}
          </div>
          {mode === "preview" ? (
            <DraftPreview
              content={content}
              onToggleCheckbox={handleTogglePreviewCheckbox}
            />
          ) : (
            <DraftBlockEditor
              ref={editor}
              content={content}
              onChange={(next, forceUndo) =>
                applyContentChange(next, { forceUndo })
              }
              onSaveShortcut={() => {
                if (status !== "conflict") void save();
              }}
              onUndoShortcut={handleUndo}
            />
          )}
          {(status === "conflict" || status === "saveError") && (
            <div role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">
              {status === "conflict"
                ? "Nháp đã thay đổi ở nơi khác. Sao chép phần bạn vừa viết trước khi mở lại bản mới."
                : "Chưa lưu được nháp. Kiểm tra kết nối rồi nhấn Lưu lại."}
              <button type="button" className="ml-2 underline" onClick={() => {
                if (window.confirm("Đóng và bỏ các thay đổi chưa lưu?")) onClose();
              }}>Bỏ thay đổi</button>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
            <span role="status" className="mr-auto text-[var(--text-secondary)]">
              {statusText}
            </span>
            <button type="button" disabled={!content}
              onClick={async () => setCopied(await copyTextToClipboard(content))}
              className="flex items-center gap-1.5 rounded-full px-2 py-2 hover:bg-blue-500/10 disabled:opacity-50">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Đã chép" : "Sao chép"}
            </button>
            <button type="button" onClick={close} disabled={status === "conflict" || status === "saving"}
              className="rounded-full bg-[#0b57d0] px-4 py-2 font-medium text-white hover:bg-[#0842a0] disabled:opacity-50">
              {status === "saveError" ? "Lưu lại" : "Xong"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
