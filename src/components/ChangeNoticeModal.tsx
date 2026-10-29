"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { X } from "lucide-react";
import { formatUnknownError } from "@/lib/errorMessage";
import type { ShiftChangeLog } from "@/lib/types";

interface ChangeNoticeModalProps {
  open: boolean;
  date: Date | null;
  logs: ShiftChangeLog[];
  /** 이 날짜 외에 미확인된 변경 건수 (전체 확인 버튼용) */
  unseenTotal: number;
  onClose: () => void;
  onConfirm: () => void;
  onConfirmAll: () => void;
  onUndo: (logs: ShiftChangeLog[]) => Promise<void>;
}

export function ChangeNoticeModal({
  open,
  date,
  logs,
  unseenTotal,
  onClose,
  onConfirm,
  onConfirmAll,
  onUndo,
}: ChangeNoticeModalProps) {
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUndoing(false);
    setUndoError(null);
  }, [open, date, logs]);

  if (!open || !date) return null;

  const handleUndo = async () => {
    const ok = window.confirm(
      "이 변경을 취소하고 이전 근무로 되돌릴까요?",
    );
    if (!ok) return;
    setUndoing(true);
    setUndoError(null);
    try {
      await onUndo(logs);
    } catch (e) {
      setUndoError(formatUnknownError(e) || "변경을 되돌리지 못했습니다.");
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="닫기"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md animate-sheet-up rounded-t-3xl bg-white shadow-2xl dark:bg-[#161B22] dark:shadow-black/40 sm:mx-4 sm:animate-scale-in sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-white/10">
          <div>
            <p className="text-xs font-medium text-rose-500">변경 알림</p>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              {format(date, "M월 d일 (EEE)", { locale: ko })}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition active:scale-95 dark:bg-white/10 dark:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[50vh] space-y-2 overflow-y-auto px-5 py-4">
          {logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              확인할 변경이 없어요.
            </p>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-3 dark:border-rose-500/20 dark:bg-rose-500/10"
              >
                <p className="text-sm font-medium leading-relaxed text-gray-800 dark:text-gray-100">
                  {log.summary}
                </p>
                <p className="mt-1 text-[11px] text-gray-400">
                  {format(new Date(log.created_at), "M월 d일 HH:mm", {
                    locale: ko,
                  })}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-gray-100 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-white/10">
          {undoError ? (
            <p className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
              {undoError}
            </p>
          ) : null}
          <div className="flex gap-2">
            {logs.length > 0 ? (
              <button
                type="button"
                disabled={undoing}
                onClick={() => void handleUndo()}
                className="h-12 min-w-0 flex-[0.72] rounded-2xl bg-rose-100 px-2 text-[13px] font-semibold text-rose-600 transition active:scale-[0.98] disabled:opacity-50 dark:bg-rose-500/20 dark:text-rose-300"
              >
                {undoing ? "취소 중…" : "변경 취소"}
              </button>
            ) : null}
            <button
              type="button"
              disabled={undoing}
              onClick={onConfirm}
              className="h-12 min-w-0 flex-[1.55] rounded-2xl bg-accent text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              확인했어요
            </button>
          </div>
          {unseenTotal > 0 ? (
            <button
              type="button"
              disabled={undoing}
              onClick={onConfirmAll}
              className="mt-2 h-12 w-full rounded-2xl border border-gray-200 bg-gray-50 text-sm font-semibold text-gray-700 transition active:scale-[0.98] disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-gray-200"
            >
              전체 확인
              {unseenTotal > 1 ? (
                <span className="ml-1 font-medium text-gray-400 dark:text-gray-500">
                  · {unseenTotal}건
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
