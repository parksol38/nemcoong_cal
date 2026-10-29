"use client";

import { useEffect, useState } from "react";
import type { CalendarMessage } from "@/lib/types";

interface MessageDeliveryOverlayProps {
  open: boolean;
  message: CalendarMessage;
  onDismiss: () => void;
}

/** 상대 메시지 수신 — 말풍선 위 · 확인 아래 */
export function MessageDeliveryOverlay({
  open,
  message,
  onDismiss,
}: MessageDeliveryOverlayProps) {
  const [visibleFrame, setVisibleFrame] = useState({ top: 0, height: 0 });

  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    const syncVisibleFrame = () => {
      const vv = window.visualViewport;
      if (!vv) {
        setVisibleFrame({ top: 0, height: window.innerHeight });
        return;
      }
      setVisibleFrame({ top: vv.offsetTop, height: vv.height });
    };

    syncVisibleFrame();
    window.visualViewport?.addEventListener("resize", syncVisibleFrame);
    window.visualViewport?.addEventListener("scroll", syncVisibleFrame);
    window.addEventListener("resize", syncVisibleFrame);

    return () => {
      window.visualViewport?.removeEventListener("resize", syncVisibleFrame);
      window.visualViewport?.removeEventListener("scroll", syncVisibleFrame);
      window.removeEventListener("resize", syncVisibleFrame);
    };
  }, [open]);

  if (!open) return null;

  const sender = message.updated_by || "상대";

  return (
    <div
      className="fixed inset-x-0 z-[90] bg-black/45 backdrop-blur-sm animate-fade-in"
      style={{
        top: visibleFrame.top,
        height: visibleFrame.height > 0 ? visibleFrame.height : "100dvh",
      }}
    >
      <div className="mx-auto flex h-full w-full max-w-sm flex-col px-4 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {/* 말풍선 (위) */}
        <div className="relative shrink-0 rounded-3xl bg-white px-4 py-4 shadow-2xl dark:bg-[#161B22]">
          <p className="mb-1 text-[11px] font-semibold text-accent">
            {sender}님의 메시지
          </p>
          {message.body ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800 dark:text-gray-100">
              {message.body}
            </p>
          ) : null}
          {message.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={message.photo}
              alt={`${sender}님이 보낸 사진`}
              className={`${message.body ? "mt-3" : ""} max-h-56 w-full rounded-2xl object-cover`}
            />
          ) : null}
          {/* 아래쪽 말풍선 꼬리 */}
          <div className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-white dark:bg-[#161B22]" />
        </div>

        {/* 확인 (아래쪽) */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-end gap-4 pt-6">
          <button
            type="button"
            onClick={onDismiss}
            className="h-11 w-full shrink-0 rounded-2xl bg-white text-sm font-semibold text-gray-900 shadow-lg transition active:scale-[0.98] dark:bg-[#161B22] dark:text-gray-100"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
