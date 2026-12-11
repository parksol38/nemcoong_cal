"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { ko } from "date-fns/locale";
import {
  BedDouble,
  Briefcase,
  Coffee,
  GraduationCap,
  HandHelping,
  Minus,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  TreePalm,
  X,
} from "lucide-react";
import { nightHoursFromExtraPlacement } from "@/lib/allowanceRates";
import type { AgencyTheme } from "@/lib/agencyTheme";
import { updateCalendarShiftPattern } from "@/lib/api";
import { formatUnknownError } from "@/lib/errorMessage";
import {
  buildPatternShifts,
  findPatternIndex,
  getRotationDayLabel,
  getShiftPattern,
  getShiftTypeHint,
  getShiftTypeHours,
  getShiftTypeLabel,
  getShiftTypeTimes,
  patternShortLabels,
  patternSupportsFill,
  selectableShiftTypes,
  fillableShiftPatterns,
} from "@/lib/pattern";
import {
  getVisibleShiftTypes,
  storeVisibleShiftTypes,
} from "@/lib/visibleShiftTypes";
import {
  calcWorkHours,
  formatHoursLabel,
  getShiftExtraAfterHours,
  getShiftExtraBeforeHours,
  getShiftVisual,
  isSupportShift,
  type Shift,
  type ShiftColors,
  type ShiftType,
} from "@/lib/types";

/** 자동 채우기가 가능한 교대유형만 — 직군별로 ShiftModal 안에서 필터 */

type ExtraPlaceMode = "before" | "after" | "split";

interface ShiftModalProps {
  open: boolean;
  date: Date | null;
  shift?: Shift;
  saving?: boolean;
  shiftColors: ShiftColors;
  calendarId: string;
  patternId?: string;
  agency?: AgencyTheme | null;
  onClose: () => void;
  onSave: (data: {
    shiftType: ShiftType;
    note: string;
    existingId?: string;
    startTime?: string | null;
    endTime?: string | null;
    extraHours?: number | null;
    extraBeforeHours?: number | null;
    extraAfterHours?: number | null;
  }) => Promise<void>;
  onSavePattern: (data: {
    items: {
      date: string;
      shiftType: ShiftType;
      startTime?: string | null;
      endTime?: string | null;
    }[];
  }) => Promise<void>;
  onDelete: (shiftId: string) => Promise<void>;
  onDeleteRange: (data: {
    fromDate: string;
    dayCount: number;
  }) => Promise<void>;
  onShiftPatternChange?: (patternId: string) => void;
}

const SHIFT_OPTIONS: {
  type: ShiftType;
  icon: typeof Sun;
}[] = [
  { type: "day", icon: Sun },
  { type: "night", icon: Sunset },
  { type: "overnight", icon: Moon },
  { type: "duty", icon: Shield },
  { type: "evening", icon: Sunset },
  { type: "office", icon: Briefcase },
  { type: "day_support", icon: HandHelping },
  { type: "night_support", icon: HandHelping },
  { type: "rest", icon: BedDouble },
  { type: "off", icon: Coffee },
  { type: "leave", icon: TreePalm },
  { type: "training", icon: GraduationCap },
];

const FILL_OPTIONS = [
  { days: 90, label: "3개월" },
  { days: 180, label: "6개월" },
  { days: 365, label: "1년" },
] as const;

function defaultTimesFor(
  type: ShiftType,
  patternId?: string,
): { start: string; end: string } {
  return getShiftTypeTimes(type, patternId) ?? { start: "08:00", end: "18:00" };
}

export function ShiftModal({
  open,
  date,
  shift,
  saving = false,
  shiftColors,
  calendarId,
  patternId = "police_5_3_10",
  agency = null,
  onClose,
  onSave,
  onSavePattern,
  onDelete,
  onDeleteRange,
  onShiftPatternChange,
}: ShiftModalProps) {
  const canFillPattern = patternSupportsFill(patternId);
  const fillablePatterns = useMemo(
    () => fillableShiftPatterns(patternId, agency),
    [patternId, agency],
  );
  const [visibleTypes, setVisibleTypes] = useState<ShiftType[]>(() =>
    selectableShiftTypes(patternId, agency),
  );
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const [shiftType, setShiftType] = useState<ShiftType>("day");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("18:00");
  const [deleting, setDeleting] = useState(false);
  const [fillPattern, setFillPattern] = useState(false);
  /** 채우기에 쓸 교대유형 (경찰 5조3교대 등) */
  const [fillPatternId, setFillPatternId] = useState(patternId);
  const [patternIndex, setPatternIndex] = useState(0);
  const [fillDays, setFillDays] = useState(365);
  const [extraHours, setExtraHours] = useState(0);
  const [extraOpen, setExtraOpen] = useState(false);
  const [extraDraft, setExtraDraft] = useState("0");
  /** 추가시간 위치: 시작 전 / 종료 후 / 나눠서 */
  const [extraPlace, setExtraPlace] = useState<ExtraPlaceMode | null>(null);
  const [extraBeforeHours, setExtraBeforeHours] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);

  const activePatternId = fillPattern ? fillPatternId : patternId;
  const pattern = getShiftPattern(activePatternId);
  const rotation = pattern.rotation;
  const shortLabels = patternShortLabels(activePatternId);

  useEffect(() => {
    if (!open) return;
    const visible = getVisibleShiftTypes(calendarId, patternId, agency);
    setVisibleTypes(visible);
    setTypePickerOpen(false);
    // 이미 저장된 유형은 목록에 없어도 그대로 보여 줍니다. 기존 데이터를 바꾸지 않습니다.
    const raw = shift?.shift_type ?? visible[0] ?? "day";
    const type = raw;
    setShiftType(type);
    setDeleting(false);
    setFillPattern(false);
    setFillPatternId(patternId);
    setPatternIndex(findPatternIndex(type, patternId));
    setFillDays(365);
    const extra = Number(shift?.extra_hours);
    const hasExtra = Number.isFinite(extra) && extra > 0;
    const nextExtra = hasExtra ? Math.round(extra * 10) / 10 : 0;
    setExtraHours(nextExtra);
    setExtraDraft(String(nextExtra));
    setExtraOpen(hasExtra);
    setSaveError(null);

    const before = getShiftExtraBeforeHours(shift ?? {});
    const after = getShiftExtraAfterHours(shift ?? {});
    if (nextExtra <= 0) {
      setExtraPlace(null);
      setExtraBeforeHours(0);
    } else if (before > 0 && after > 0) {
      setExtraPlace("split");
      setExtraBeforeHours(before);
    } else if (before > 0) {
      setExtraPlace("before");
      setExtraBeforeHours(before);
    } else if (after > 0) {
      setExtraPlace("after");
      setExtraBeforeHours(0);
    } else {
      // 추가시간은 있는데 위치가 없으면 사용자에게 묻기
      setExtraPlace(null);
      setExtraBeforeHours(0);
    }

    const defaults = defaultTimesFor(type, patternId);
    if (isSupportShift(type) && shift?.start_time && shift?.end_time) {
      setStartTime(shift.start_time.slice(0, 5));
      setEndTime(shift.end_time.slice(0, 5));
    } else {
      setStartTime(defaults?.start ?? "08:00");
      setEndTime(defaults?.end ?? "18:00");
    }
  }, [open, shift, patternId, calendarId, agency]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const supportSelected = isSupportShift(shiftType);
  const supportHours = useMemo(
    () => calcWorkHours(startTime, endTime),
    [startTime, endTime],
  );
  const resolvedTimes = useMemo(() => {
    if (supportSelected) return { start: startTime, end: endTime };
    return defaultTimesFor(shiftType, activePatternId);
  }, [supportSelected, startTime, endTime, shiftType]);
  const extraAfterHours = useMemo(() => {
    if (extraHours <= 0 || !extraPlace) return 0;
    if (extraPlace === "before") return 0;
    if (extraPlace === "after") return extraHours;
    return Math.max(
      0,
      Math.round((extraHours - extraBeforeHours) * 10) / 10,
    );
  }, [extraHours, extraPlace, extraBeforeHours]);
  const extraNightPreview = useMemo(() => {
    if (extraHours <= 0 || !extraPlace) return 0;
    const before =
      extraPlace === "before"
        ? extraHours
        : extraPlace === "split"
          ? extraBeforeHours
          : 0;
    const after = extraAfterHours;
    return nightHoursFromExtraPlacement({
      id: "",
      calendar_id: "",
      date: "",
      shift_type: shiftType,
      note: "",
      updated_by: "",
      created_at: "",
      updated_at: "",
      start_time: resolvedTimes.start,
      end_time: resolvedTimes.end,
      extra_hours: extraHours,
      extra_before_hours: before,
      extra_after_hours: after,
    });
  }, [
    extraHours,
    extraPlace,
    extraBeforeHours,
    extraAfterHours,
    shiftType,
    resolvedTimes,
  ]);
  const baseHoursPreview = useMemo(() => {
    if (supportSelected) return supportHours;
    return getShiftTypeHours(shiftType, activePatternId);
  }, [supportSelected, supportHours, shiftType, activePatternId]);
  const extraPreviewLabel = useMemo(() => {
    const base = formatHoursLabel(baseHoursPreview);
    const extra = formatHoursLabel(extraHours);
    if (extraHours > 0 && baseHoursPreview > 0) return `${base}+${extra}`;
    if (extraHours > 0) return `+${extra}`;
    return base || "0";
  }, [baseHoursPreview, extraHours]);

  const applyExtraAmount = (next: number) => {
    const clamped = Math.min(24, Math.max(0, Math.round(next * 10) / 10));
    setExtraHours(clamped);
    setExtraDraft(String(clamped));
    if (clamped <= 0) {
      setExtraPlace(null);
      setExtraBeforeHours(0);
      setExtraOpen(false);
      return;
    }
    setExtraBeforeHours((prev) => Math.min(prev, clamped));
  };

  const previewLine = useMemo(() => {
    if (!fillPattern || rotation.length === 0) return "";
    const parts: string[] = [];
    const n = Math.min(10, rotation.length * 2);
    for (let i = 0; i < n; i++) {
      parts.push(shortLabels[(patternIndex + i) % rotation.length] ?? "");
    }
    return parts.join(" → ");
  }, [fillPattern, patternIndex, rotation.length, shortLabels]);

  const persistVisible = (next: ShiftType[]) => {
    setVisibleTypes(next);
    storeVisibleShiftTypes(calendarId, patternId, next, agency);
  };

  const removeVisibleType = (type: ShiftType) => {
    const next = visibleTypes.filter((t) => t !== type);
    if (next.length === 0) return;
    persistVisible(next);
    if (shiftType === type) {
      const fallback = next[0]!;
      setShiftType(fallback);
      if (fillPattern) setPatternIndex(findPatternIndex(fallback, fillPatternId));
    }
  };

  const addVisibleType = (type: ShiftType) => {
    if (!visibleTypes.includes(type)) {
      persistVisible([...visibleTypes, type]);
    }
    setTypePickerOpen(false);
    setShiftType(type);
    if (isSupportShift(type)) {
      setFillPattern(false);
      const defaults = defaultTimesFor(type, patternId);
      if (type === shift?.shift_type && shift.start_time && shift.end_time) {
        setStartTime(shift.start_time.slice(0, 5));
        setEndTime(shift.end_time.slice(0, 5));
      } else {
        setStartTime(defaults.start);
        setEndTime(defaults.end);
      }
      return;
    }
    if (fillPattern) setPatternIndex(findPatternIndex(type, fillPatternId));
  };

  const visibleOptions = SHIFT_OPTIONS.filter(
    (o) => visibleTypes.includes(o.type) || o.type === shiftType,
  );
  const hiddenOptions = SHIFT_OPTIONS.filter(
    (o) => !visibleTypes.includes(o.type),
  );

  if (!open || !date) return null;

  const selectFillPatternId = (nextId: string) => {
    setFillPatternId(nextId);
    const rot = getShiftPattern(nextId).rotation;
    if (rot.length === 0) {
      setPatternIndex(0);
      return;
    }
    const idx = findPatternIndex(shiftType, nextId);
    setPatternIndex(idx);
    const nextType = rot[idx];
    if (nextType) setShiftType(nextType);
  };

  const selectShiftType = (type: ShiftType) => {
    setShiftType(type);
    if (isSupportShift(type)) {
      // 자원 근무는 패턴 채우기 대상이 아님
      setFillPattern(false);
      const defaults = defaultTimesFor(type, patternId);
      // 같은 자원 유형을 다시 고르면 저장된 시간 유지, 유형 전환 시 기본 시간
      if (type === shift?.shift_type && shift.start_time && shift.end_time) {
        setStartTime(shift.start_time.slice(0, 5));
        setEndTime(shift.end_time.slice(0, 5));
      } else {
        setStartTime(defaults.start);
        setEndTime(defaults.end);
      }
      return;
    }
    if (fillPattern) setPatternIndex(findPatternIndex(type, fillPatternId));
  };

  const handleSave = async () => {
    setSaveError(null);
    // 입력창 값을 저장 직전에 확정 (버튼만 누르고 저장해도 누락되지 않게)
    const draftExtra = Number(extraDraft);
    const committedExtra = Number.isFinite(draftExtra)
      ? Math.min(24, Math.max(0, Math.round(draftExtra * 10) / 10))
      : 0;
    setExtraHours(committedExtra);
    setExtraDraft(String(committedExtra));

    let before = 0;
    let after = 0;
    if (committedExtra > 0) {
      if (!extraPlace) {
        setSaveError(
          "추가 시간을 근무 시작 전에 붙였는지, 종료 후에 붙였는지 선택해 주세요.",
        );
        setExtraOpen(true);
        return;
      }
      if (extraPlace === "before") {
        before = committedExtra;
        after = 0;
      } else if (extraPlace === "after") {
        before = 0;
        after = committedExtra;
      } else {
        before = Math.min(committedExtra, Math.max(0, extraBeforeHours));
        after = Math.round((committedExtra - before) * 10) / 10;
        if (before <= 0 || after <= 0) {
          setSaveError(
            "나눠서 추가할 때는 시작 전·종료 후 시간을 각각 0보다 크게 입력해 주세요.",
          );
          return;
        }
      }
    }

    try {
      if (fillPattern && !supportSelected && patternSupportsFill(fillPatternId)) {
        const items = buildPatternShifts({
          startDate: date,
          patternIndex,
          dayCount: fillDays,
          patternId: fillPatternId,
        });
        // 교대유형을 바꿨다면 달력 설정에도 반영
        if (fillPatternId !== patternId) {
          const saved = await updateCalendarShiftPattern({
            calendarId,
            shiftPattern: fillPatternId,
          });
          onShiftPatternChange?.(saved);
        }
        await onSavePattern({ items });
        return;
      }

      const times = getShiftTypeTimes(shiftType, patternId);
      await onSave({
        shiftType,
        note: "",
        existingId: shift?.id,
        startTime: supportSelected ? startTime : (times?.start ?? null),
        endTime: supportSelected ? endTime : (times?.end ?? null),
        extraHours: committedExtra,
        extraBeforeHours: before,
        extraAfterHours: after,
      });
    } catch (err) {
      const msg = formatUnknownError(err, "저장에 실패했습니다.");
      if (/extra_before_hours|extra_after_hours/i.test(msg)) {
        setSaveError(
          "추가시간 위치 저장용 DB 컬럼이 없습니다. Supabase에서 migrate-add-extra-placement.sql 을 실행해 주세요.",
        );
      } else if (/extra_hours/i.test(msg)) {
        setSaveError(
          "추가시간 저장용 DB 컬럼이 아직 없습니다. Supabase에서 migrate-add-extra-hours.sql 을 실행해 주세요.",
        );
      } else if (/start_time|end_time/i.test(msg)) {
        setSaveError(
          "자원 근무 시간 컬럼이 없습니다. Supabase에서 migrate-add-support-shifts.sql 을 실행해 주세요.",
        );
      } else if (/shift_pattern/i.test(msg)) {
        setSaveError(
          "교대유형 컬럼이 없습니다. Supabase에서 migrate-add-shift-pattern-owner.sql 을 실행해 주세요.",
        );
      } else {
        setSaveError(msg || "저장에 실패했습니다.");
      }
    }
  };

  const fillDaysLabel =
    FILL_OPTIONS.find((opt) => opt.days === fillDays)?.label ?? `${fillDays}일`;

  const handleDelete = async () => {
    if (!shift?.id) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await onDelete(shift.id);
    } catch (e) {
      setSaveError(formatUnknownError(e) || "삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteRange = async () => {
    if (!date) return;
    const fromDate = format(date, "yyyy-MM-dd");
    const until = format(addDays(date, fillDays - 1), "M월 d일", { locale: ko });
    const ok = window.confirm(
      `${format(date, "M월 d일", { locale: ko })}부터 ${fillDaysLabel}(${fillDays}일, ${until}까지) 근무를 모두 삭제할까요?\n이 작업은 되돌릴 수 없습니다.`,
    );
    if (!ok) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await onDeleteRange({ fromDate, dayCount: fillDays });
    } catch (e) {
      setSaveError(formatUnknownError(e) || "일괄 삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="닫기"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto animate-sheet-up rounded-t-3xl bg-white shadow-2xl dark:bg-[#161B22] dark:shadow-black/40 sm:mx-4 sm:animate-scale-in sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4 dark:border-white/10 dark:bg-[#161B22]">
          <div>
            <p className="text-xs font-medium text-gray-400">근무 등록</p>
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

        <div className="space-y-5 px-5 py-5">
          <div>
            <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
              이 날 근무 형태
            </p>
            <p className="mb-2 text-[11px] text-gray-400">
              설정한 교대유형이 기본으로 보여요. ×로 빼거나, 유형 추가로 다른 근무를 넣을 수 있어요.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {visibleOptions.map(({ type, icon: Icon }) => {
                const selected = shiftType === type;
                const visual = getShiftVisual(type, shiftColors);
                const hint =
                  type === "day_support" || type === "night_support"
                    ? "시간 조정 가능"
                    : getShiftTypeHint(type, activePatternId);
                const canRemove =
                  visibleTypes.includes(type) && visibleTypes.length > 1;
                return (
                  <div key={type} className="relative">
                    <button
                      type="button"
                      onClick={() => selectShiftType(type)}
                      className={[
                        "flex w-full items-center gap-2 rounded-2xl border-2 px-3 py-3 pr-7 text-left transition-all active:scale-[0.98]",
                        selected
                          ? "shadow-sm"
                          : "border-gray-100 bg-gray-50 text-gray-700 hover:border-gray-200 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-white/20",
                      ].join(" ")}
                      style={
                        selected
                          ? {
                              backgroundColor: visual.solidBg,
                              borderColor: visual.solidBorder,
                              color: visual.solidText,
                            }
                          : undefined
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-90" />
                      <div>
                        <p className="text-sm font-bold">{getShiftTypeLabel(type, activePatternId)}</p>
                        <p
                          className="text-[10px]"
                          style={
                            selected
                              ? { color: visual.solidText, opacity: 0.75 }
                              : undefined
                          }
                        >
                          <span className={selected ? "" : "text-gray-400"}>
                            {hint}
                          </span>
                        </p>
                      </div>
                    </button>
                    {canRemove ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeVisibleType(type);
                        }}
                        className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/10 text-current dark:bg-white/15"
                        aria-label={`${getShiftTypeLabel(type, activePatternId)} 목록에서 빼기`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {hiddenOptions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setTypePickerOpen(true)}
                  className="flex items-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 bg-white px-3 py-3 text-left text-gray-600 transition-all active:scale-[0.98] hover:border-accent/40 dark:border-white/15 dark:bg-transparent dark:text-gray-300"
                >
                  <Plus className="h-4 w-4 shrink-0 opacity-90" />
                  <div>
                    <p className="text-sm font-bold">유형 추가</p>
                    <p className="text-[10px] text-gray-400">목록에 없는 근무</p>
                  </div>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setExtraOpen(true);
                  if (extraHours <= 0) {
                    setExtraHours(1);
                    setExtraDraft("1");
                  }
                }}
                className={[
                  "flex items-center gap-2 rounded-2xl border-2 px-3 py-3 text-left transition-all active:scale-[0.98]",
                  extraOpen || extraHours > 0
                    ? "border-accent bg-accent/10 text-accent shadow-sm"
                    : "border-gray-100 bg-gray-50 text-gray-700 hover:border-gray-200 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-white/20",
                ].join(" ")}
              >
                <Plus className="h-4 w-4 shrink-0 opacity-90" />
                <div>
                  <p className="text-sm font-bold">시간추가</p>
                  <p
                    className={`text-[10px] ${extraOpen || extraHours > 0 ? "text-accent/70" : "text-gray-400"}`}
                  >
                    교육 등 +α
                  </p>
                </div>
              </button>
            </div>
          </div>

          {(extraOpen || extraHours > 0) && !fillPattern ? (
            <div className="rounded-2xl border border-accent/20 bg-accent/5 p-3.5 dark:bg-accent/10">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                  추가 시간
                </p>
                <button
                  type="button"
                  onClick={() => {
                    applyExtraAmount(0);
                  }}
                  className="text-[11px] font-semibold text-gray-400 transition active:opacity-70"
                >
                  지우기
                </button>
              </div>
              <p className="mb-3 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                근무 형태는 그대로 두고, 교육 등 시간만 더합니다. 달력에는{" "}
                <span className="font-semibold text-gray-700 dark:text-gray-200">
                  {getShiftTypeLabel(shiftType, activePatternId)} {extraPreviewLabel}
                </span>
                처럼 보여요.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label="1시간 감소"
                  onClick={() => applyExtraAmount(extraHours - 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-gray-700 shadow-sm ring-1 ring-gray-200 transition active:scale-95 dark:bg-[#0B0F14] dark:text-gray-200 dark:ring-white/10"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="min-w-[5.5rem] text-center">
                  <label className="inline-flex items-baseline justify-center gap-0.5">
                    <span className="text-2xl font-bold text-accent">+</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={extraDraft}
                      aria-label="추가 시간 입력"
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9.]/g, "");
                        // 소수점 하나만 허용
                        const parts = raw.split(".");
                        const cleaned =
                          parts.length <= 1
                            ? raw
                            : `${parts[0]}.${parts.slice(1).join("")}`;
                        setExtraDraft(cleaned);
                        if (cleaned === "" || cleaned === ".") return;
                        const n = Number(cleaned);
                        if (!Number.isFinite(n)) return;
                        const clamped = Math.min(
                          24,
                          Math.max(0, Math.round(n * 10) / 10),
                        );
                        setExtraHours(clamped);
                        if (clamped <= 0) {
                          setExtraPlace(null);
                          setExtraBeforeHours(0);
                        } else {
                          setExtraBeforeHours((prev) =>
                            Math.min(prev, clamped),
                          );
                        }
                      }}
                      onBlur={() => {
                        const n = Number(extraDraft);
                        applyExtraAmount(Number.isFinite(n) ? n : 0);
                      }}
                      onFocus={(e) => e.target.select()}
                      className="w-[3.25rem] border-b-2 border-accent/40 bg-transparent pb-0.5 text-center text-2xl font-bold tabular-nums text-accent outline-none focus:border-accent"
                    />
                  </label>
                  <p className="mt-0.5 text-[10px] text-gray-400">시간</p>
                </div>
                <button
                  type="button"
                  aria-label="1시간 증가"
                  onClick={() => applyExtraAmount(extraHours + 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-gray-700 shadow-sm ring-1 ring-gray-200 transition active:scale-95 dark:bg-[#0B0F14] dark:text-gray-200 dark:ring-white/10"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {extraHours > 0 ? (
                <div className="mt-3 space-y-2 border-t border-accent/15 pt-3">
                  <p className="text-[12px] font-semibold text-gray-800 dark:text-gray-100">
                    추가 {formatHoursLabel(extraHours)}시간은 어디에 붙였나요?
                  </p>
                  <p className="text-[10px] leading-relaxed text-gray-500">
                    기본 근무 {resolvedTimes.start}~{resolvedTimes.end} 기준 ·
                    22:00~06:00에 겹치면 야간수당에도 반영돼요.
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        {
                          key: "before" as const,
                          label: `근무 시작 전 (${resolvedTimes.start} 이전)`,
                        },
                        {
                          key: "after" as const,
                          label: `근무 종료 후 (${resolvedTimes.end} 이후)`,
                        },
                        {
                          key: "split" as const,
                          label: "시작 전·종료 후에 나눠서",
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = extraPlace === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setExtraPlace(opt.key);
                            if (opt.key === "split") {
                              const half =
                                Math.round((extraHours / 2) * 10) / 10;
                              setExtraBeforeHours(
                                Math.min(
                                  extraHours - 0.1,
                                  Math.max(0.1, half),
                                ),
                              );
                            } else {
                              setExtraBeforeHours(
                                opt.key === "before" ? extraHours : 0,
                              );
                            }
                          }}
                          className={[
                            "rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold transition active:scale-[0.99]",
                            selected
                              ? "border-accent bg-white text-accent shadow-sm dark:bg-[#0B0F14]"
                              : "border-transparent bg-white/70 text-gray-700 dark:bg-black/20 dark:text-gray-200",
                          ].join(" ")}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {extraPlace === "split" ? (
                    <div className="rounded-xl bg-white/80 px-3 py-2.5 dark:bg-black/20">
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-semibold text-gray-500">
                          시작 전 (나머지 {formatHoursLabel(extraAfterHours)}
                          시간은 종료 후)
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={String(extraBeforeHours)}
                          onChange={(e) => {
                            const n = Number(
                              e.target.value.replace(/[^0-9.]/g, ""),
                            );
                            if (!Number.isFinite(n)) return;
                            setExtraBeforeHours(
                              Math.min(
                                extraHours,
                                Math.max(0, Math.round(n * 10) / 10),
                              ),
                            );
                          }}
                          className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-center text-sm tabular-nums outline-none focus:border-accent dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                        />
                      </label>
                    </div>
                  ) : null}

                  {extraPlace ? (
                    <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">
                      시간외 +{formatHoursLabel(extraHours)}시간
                      {extraNightPreview > 0 ? (
                        <>
                          {" "}
                          · 야간수당 추가{" "}
                          <span className="font-semibold text-accent">
                            +{formatHoursLabel(extraNightPreview)}시간
                          </span>
                          (22~06 겹침)
                        </>
                      ) : (
                        <> · 이 배치는 야간(22~06) 겹침 없음</>
                      )}
                    </p>
                  ) : (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      위치를 선택해야 저장할 수 있어요.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          {supportSelected && !fillPattern ? (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3.5 dark:border-white/10 dark:bg-white/5">
              <p className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
                근무 시간
              </p>
              <p className="mb-3 text-[11px] text-gray-500">
                기본값은 {getShiftTypeLabel(shiftType === "day_support" ? "day" : "night", activePatternId)}과
                같고, 아래에서 직접 조정할 수 있어요.
              </p>
              {/* 모바일 WebView의 time 입력은 가로가 넓어 2열이면 잘리므로 세로 배치 */}
              <div className="flex flex-col gap-2.5">
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                    시작
                  </span>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="box-border w-full min-w-0 max-w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2.5 text-[15px] tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100 [&::-webkit-calendar-picker-indicator]:ml-0 [&::-webkit-datetime-edit]:min-w-0 [&::-webkit-datetime-edit]:p-0"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                    종료
                  </span>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="box-border w-full min-w-0 max-w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2.5 text-[15px] tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100 [&::-webkit-calendar-picker-indicator]:ml-0 [&::-webkit-datetime-edit]:min-w-0 [&::-webkit-datetime-edit]:p-0"
                  />
                </label>
              </div>
              <p className="mt-2 text-[11px] text-gray-500">
                근무시간{" "}
                <span className="font-semibold text-gray-700">
                  {formatHoursLabel(supportHours) || "0"}시간
                </span>
                {endTime <= startTime ? (
                  <span className="text-gray-400"> (자정 넘김)</span>
                ) : null}
              </p>
            </div>
          ) : null}

          {!supportSelected && canFillPattern ? (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3.5 dark:border-white/10 dark:bg-white/5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={fillPattern}
                  onChange={(e) => setFillPattern(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-accent"
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    (선택) 이후 일정까지 패턴으로 채우기
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">
                    하루만 바꿀 때는 체크하지 마세요.
                  </p>
                </div>
              </label>

              {fillPattern ? (
                <div className="mt-3 space-y-3 border-t border-accent/10 pt-3">
                  {/* 설정한 교대유형 + 패턴 일차를 한 줄에 */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">
                        교대유형
                      </label>
                      <select
                        value={fillPatternId}
                        onChange={(e) => selectFillPatternId(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                      >
                        {fillablePatterns.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">
                        패턴 며칠째
                      </label>
                      <select
                        value={patternIndex}
                        onChange={(e) => {
                          const idx = Number(e.target.value);
                          setPatternIndex(idx);
                          const nextType = rotation[idx];
                          if (nextType) setShiftType(nextType);
                        }}
                        className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                      >
                        {rotation.map((_, i) => (
                          <option key={i} value={i}>
                            {getRotationDayLabel(i, fillPatternId)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-gray-500">
                    {pattern.hint}
                  </p>

                  {/* 교대유형을 바꿔도 선택일 이전 근무는 그대로 유지 */}
                  <p className="rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2.5 text-[12px] leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                    <span className="font-semibold">
                      {format(date, "M월 d일", { locale: ko })} 이전 데이터는
                      변경되지 않습니다.
                    </span>
                    <span className="mt-0.5 block text-[11px] text-amber-800/80 dark:text-amber-200/80">
                      교대유형을 바꿔도 선택일부터 앞으로만 다시 채워지고, 그 전
                      근무표는 그대로 둡니다.
                    </span>
                  </p>

                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-gray-600">
                      앞으로 몇 일 채울까요?
                    </p>
                    <div className="flex gap-2">
                      {FILL_OPTIONS.map((opt) => (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => setFillDays(opt.days)}
                          className={`flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition active:scale-95 ${
                            fillDays === opt.days
                              ? "bg-accent text-white"
                              : "bg-white text-gray-600 ring-1 ring-gray-200 dark:bg-[#0B0F14] dark:text-gray-300 dark:ring-white/15"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="rounded-xl bg-white/80 px-3 py-2 text-[11px] leading-relaxed text-gray-600 dark:bg-white/5 dark:text-gray-300">
                    미리보기: {previewLine}
                    <span className="mt-1 block text-gray-500">
                      {format(date, "M월 d일", { locale: ko })} ~{" "}
                      {format(addDays(date, fillDays - 1), "M월 d일", {
                        locale: ko,
                      })}{" "}
                      ({fillDays}일)만 갱신
                    </span>
                  </p>

                  <button
                    type="button"
                    disabled={deleting || saving}
                    onClick={() => void handleDeleteRange()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-600 transition active:scale-[0.98] disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {fillDaysLabel} 근무 모두 삭제
                  </button>
                  <p className="text-[11px] leading-relaxed text-gray-500">
                    패턴을 잘못 채웠다면 같은 기간을 한 번에 지울 수 있습니다.
                    선택일 이전 근무는 그대로 둡니다.
                  </p>
                </div>
              ) : null}
            </div>
          ) : !supportSelected ? (
            <p className="text-[11px] leading-relaxed text-gray-400">
              이 달력은 &quot;{pattern.name}&quot; · 하루씩 직접 등록합니다.
            </p>
          ) : (
            <p className="text-[11px] leading-relaxed text-gray-400">
              주간자원·야간자원은 하루씩 등록하며, 패턴 자동 채우기에는 포함되지
              않습니다.
            </p>
          )}
        </div>

        <div className="sticky bottom-0 border-t border-gray-100 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-white/10 dark:bg-[#161B22]">
          {saveError ? (
            <p className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
              {saveError}
            </p>
          ) : null}
          <div className="flex gap-2">
          {shift?.id && !fillPattern ? (
            <button
              type="button"
              disabled={deleting || saving}
              onClick={() => void handleDelete()}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 transition active:scale-95 disabled:opacity-50 dark:bg-rose-500/15"
              aria-label="삭제"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-2xl bg-gray-100 text-sm font-semibold text-gray-700 transition active:scale-[0.98] dark:bg-white/10 dark:text-gray-200"
          >
            취소
          </button>
          <button
            type="button"
            disabled={saving || deleting}
            onClick={() => void handleSave()}
            className="h-12 flex-[1.6] rounded-2xl bg-accent text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-60"
          >
            {saving
              ? "저장 중…"
              : deleting
                ? "삭제 중…"
                : fillPattern
                  ? `${fillDaysLabel} 자동 입력`
                  : "이 날짜 저장"}
          </button>
          </div>
        </div>
      </div>
      {typePickerOpen ? (
        <div className="absolute inset-0 z-20 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            aria-label="유형 추가 닫기"
            className="absolute inset-0 bg-black/40"
            onClick={() => setTypePickerOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#161B22]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  유형 추가
                </p>
                <p className="mt-0.5 text-[11px] text-gray-400">
                  고른 유형은 이 기기 목록에만 추가돼요. 저장된 일정은 그대로입니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTypePickerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {hiddenOptions.map(({ type, icon: Icon }) => {
                const visual = getShiftVisual(type, shiftColors);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addVisibleType(type)}
                    className="flex items-center gap-2 rounded-2xl border-2 border-gray-100 bg-gray-50 px-3 py-3 text-left transition active:scale-[0.98] dark:border-white/10 dark:bg-white/5"
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                      style={{ color: visual.text }}
                    />
                    <div>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
                        {getShiftTypeLabel(type, activePatternId)}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {getShiftTypeHint(type, activePatternId) || "목록에 추가"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
