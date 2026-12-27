"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, NotebookPen } from "lucide-react";
import { copyTextToClipboard } from "@/lib/clipboard";

type Status = "loading" | "loadError" | "saved" | "dirty" | "saving" | "saveError" | "conflict";

export function DailyDraftPanel({ date }: { date: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [content, setContent] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  const latest = useRef("");
  const saved = useRef({ content: "", revision: 0 });
  const saving = useRef<Promise<boolean> | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);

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
    if (ready) editor.current?.focus();
  }, [ready]);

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

  function onClose() {
    if (window.history.length === 1) window.close();
    if (!window.closed) window.location.replace("/daily");
  }

  async function close() {
    if (!ready || (status !== "conflict" && await save())) onClose();
  }

  const [year, month, day] = date.split("-");
  return (
    <main className="flex h-dvh w-full flex-col bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] sm:px-8 sm:py-5">
      <h1 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <NotebookPen aria-hidden="true" className="size-5 text-blue-500" /> Nháp ngày {day}/{month}/{year}
      </h1>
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
          <textarea
            ref={editor}
            aria-label="Nội dung nháp"
            maxLength={100000}
            placeholder="Viết nháp tại đây…"
            className="min-h-0 w-full flex-1 resize-none rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-4 text-base leading-7 outline-none focus:border-blue-500/60 sm:p-6"
            value={content}
            onChange={(event) => {
              latest.current = event.target.value;
              setContent(event.target.value);
              setCopied(false);
              if (status !== "conflict" && !saving.current) setStatus("dirty");
            }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
                event.preventDefault();
                if (status !== "conflict") void save();
              }
            }}
          />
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
              {status === "saved" ? (saved.current.revision ? "Đã lưu" : "Nháp trống")
                : status === "saving" ? "Đang lưu…" : "Chưa lưu"}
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
