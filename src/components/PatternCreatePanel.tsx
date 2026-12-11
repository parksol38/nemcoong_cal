"use client";

import { useEffect, useMemo, useState } from "react";
import {
  builderPalette,
  cycleDaysForTeams,
  encodeCustomShiftPattern,
} from "@/lib/customShiftPattern";
import type { AgencyTheme } from "@/lib/agencyTheme";
import { SHIFT_LABELS, SHIFT_SHORT_LABELS, type ShiftType } from "@/lib/types";

function builderShort(type: ShiftType, agency: AgencyTheme): string {
  if (agency === "fire") {
    if (type === "overnight") return "당";
    if (type === "duty") return "직";
    if (type === "rest") return "비";
    if (type === "off") return "휴";
  }
  return SHIFT_SHORT_LABELS[type];
}

const DOT_STYLE: Record<ShiftType, { bg: string; fg: string }> = {
  day: { bg: "var(--shift-day)", fg: "#fff" },
  night: { bg: "var(--shift-night)", fg: "#fff" },
  overnight: { bg: "var(--shift-overnight)", fg: "#fff" },
  rest: { bg: "#e5e7eb", fg: "#4b5563" },
  off: { bg: "#f3f4f6", fg: "#6b7280" },
  day_support: { bg: "var(--shift-day)", fg: "#fff" },
  night_support: { bg: "var(--shift-night)", fg: "#fff" },
  duty: { bg: "var(--shift-overnight)", fg: "#fff" },
  evening: { bg: "var(--shift-night)", fg: "#fff" },
  office: { bg: "var(--shift-day)", fg: "#fff" },
  leave: { bg: "#fde68a", fg: "#92400e" },
  training: { bg: "#93c5fd", fg: "#1e3a8a" },
};

interface PatternCreatePanelProps {
  agency: AgencyTheme;
  onChange: (patternId: string | null) => void;
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex-1 rounded-xl bg-gray-50 px-3 py-2 dark:bg-white/5">
      <p className="text-center text-[10px] font-semibold text-gray-400">
        {label}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-lg font-bold text-gray-600 shadow-sm dark:bg-white/10 dark:text-gray-200"
        >
          −
        </button>
        <span className="min-w-[1.5rem] text-center text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-lg font-bold text-gray-600 shadow-sm dark:bg-white/10 dark:text-gray-200"
        >
          +
        </button>
      </div>
    </div>
  );
}

export function PatternCreatePanel({
  agency,
  onChange,
}: PatternCreatePanelProps) {
  const [teams, setTeams] = useState(5);
  const [shiftCount, setShiftCount] = useState(3);
  const days = cycleDaysForTeams(teams);
  const [slots, setSlots] = useState<(ShiftType | null)[]>(() =>
    Array.from({ length: cycleDaysForTeams(5) }, () => null),
  );

  const palette = useMemo(
    () => builderPalette(agency, shiftCount),
    [agency, shiftCount],
  );

  // 조 수가 바뀔 때만 칸 수를 맞추고, 이미 고른 값은 그대로 둡니다
  useEffect(() => {
    setSlots((prev) =>
      Array.from({ length: days }, (_, i) => prev[i] ?? null),
    );
  }, [days]);

  const filled = slots.every((s) => s != null);
  const nextIndex = slots.findIndex((s) => s == null);

  useEffect(() => {
    if (!filled) {
      onChange(null);
      return;
    }
    onChange(
      encodeCustomShiftPattern({
        agency,
        teams,
        shiftCount,
        rotation: slots as ShiftType[],
      }),
    );
  }, [agency, filled, onChange, shiftCount, slots, teams]);

  const pushType = (type: ShiftType) => {
    const i = slots.findIndex((s) => s == null);
    if (i < 0) return;
    setSlots((prev) => {
      const next = [...prev];
      next[i] = type;
      return next;
    });
  };

  const clearFrom = (index: number) => {
    setSlots((prev) => prev.map((s, i) => (i >= index ? null : s)));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-gray-200 p-3 dark:border-white/10">
      <div className="flex gap-2">
        <Stepper
          label="조"
          value={teams}
          min={2}
          max={8}
          onChange={setTeams}
        />
        <Stepper
          label="교대"
          value={shiftCount}
          min={2}
          max={3}
          onChange={setShiftCount}
        />
      </div>
      <p className="text-center text-[12px] font-semibold text-gray-800 dark:text-gray-100">
        {teams}조 {shiftCount}교대
        <span className="ml-1 font-normal text-gray-400">
          · {days}일 주기
        </span>
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        {slots.map((type, i) => {
          const style = type ? DOT_STYLE[type] : null;
          const isNext = i === nextIndex;
          return (
            <button
              key={i}
              type="button"
              onClick={() => type && clearFrom(i)}
              className={`flex h-11 w-11 flex-col items-center justify-center rounded-full text-[11px] font-bold transition ${
                type
                  ? "shadow-sm"
                  : isNext
                    ? "border-2 border-dashed border-accent bg-accent/5"
                    : "border-2 border-dashed border-gray-200 dark:border-white/15"
              }`}
              style={
                style
                  ? { backgroundColor: style.bg, color: style.fg }
                  : undefined
              }
              aria-label={`${i + 1}일차`}
            >
              <span className="text-[9px] font-medium opacity-70">
                {i + 1}
              </span>
              <span>
                {type ? builderShort(type, agency) : ""}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-[10px] leading-relaxed text-gray-400">
        아래 근무를 누르면 빈 칸부터 순서대로 채워져요. 동그라미를 누르면 그날부터
        다시 고를 수 있어요.
      </p>

      <div className="flex flex-wrap justify-center gap-1.5">
        {palette.map((type) => {
          const style = DOT_STYLE[type];
          return (
            <button
              key={type}
              type="button"
              onClick={() => pushType(type)}
              disabled={filled}
              className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm disabled:opacity-40"
              style={{ backgroundColor: style.bg, color: style.fg }}
            >
              {agency === "fire" && type === "overnight"
                ? "당"
                : SHIFT_LABELS[type]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
