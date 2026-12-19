"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ArrowRight } from "lucide-react";

function getSafeNextFromWindow(): string {
  if (typeof window === "undefined") return "/daily";
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next === "/login") {
    return "/daily";
  }
  return next;
}

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.authenticated) {
          router.replace(getSafeNextFromWindow());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
        return;
      }
      router.replace(getSafeNextFromWindow());
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm mac-card rounded-3xl p-8">
        <div className="mb-4 flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>

        <div className="mb-6 flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#007aff] text-white shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
              TaskTracker
            </h1>
            <p className="text-xs text-[#86868b]">
              Personal Learning &amp; Task Space
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="username"
            autoComplete="username"
            value="owner"
            readOnly
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[#6e6e73] mb-1.5"
            >
              Mật khẩu truy cập cá nhân
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu..."
              className="w-full rounded-xl border border-black/10 bg-[#f5f5f7] px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#007aff] focus:bg-white focus:outline-none transition"
              autoFocus
              required
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#6e6e73] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded accent-[#007aff]"
            />
            Ghi nhớ đăng nhập (30 ngày)
          </label>

          {error && (
            <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-xs font-medium text-[#ff3b30]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="ios-press flex w-full items-center justify-center gap-2 rounded-xl bg-[#007aff] px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[#0066d6] disabled:opacity-50"
          >
            {loading ? "Đang mở khóa..." : "Mở không gian học tập"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
